import type { SoundCue } from '../audio/types';
import { tossedChips } from './chips';
import { summarizeResult } from './resultText';
import { getTableChips, visibleGame, type Session } from './session';
import {
  BOARD_DEAL_INTERVAL,
  BOARD_FLIP,
  DEAL_INTERVAL,
  dealOrder,
  GATHER_DURATION,
  HUMAN_FLIP,
  PAYOUT_DURATION,
  SHOWDOWN_FLIP,
  TOSS_DURATION,
  tossDelay,
} from './timing';

/** 席の位置に合わせた音の左右（自分 → 左 → 上 → 右） */
const SEAT_PAN = [0, -0.55, 0, 0.55] as const;

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

/** 積まれるチップの着地音。画面のチップと同じ枚数・同じ時刻で鳴らす */
function chipLandings(amount: number, start: number, pan: number): SoundCue[] {
  return tossedChips(amount).map((_, i) => ({
    sound: 'chip-land',
    at: start + tossDelay(i),
    pan,
  }));
}

/** 画面の変化から、鳴らす音を決める。previous が null なら最初の表示 */
export function deriveCues(previous: Session | null, next: Session): SoundCue[] {
  const cues: SoundCue[] = [];
  const game = visibleGame(next);
  const before = previous && visibleGame(previous);
  const isNewHand = before?.handNumber !== game.handNumber;

  if (isNewHand) {
    game.players.forEach((player, seat) =>
      player.holeCards.forEach((_, i) => {
        const at = (dealOrder(seat, game.dealerIndex) + i * 4) * DEAL_INTERVAL;
        cues.push({ sound: 'card-slide', at, pan: SEAT_PAN[seat], gain: 0.7 });
        if (seat === 0) {
          cues.push({ sound: 'card-flip', at: HUMAN_FLIP.start + i * HUMAN_FLIP.interval });
        }
      }),
    );
  }

  const boardBefore = isNewHand ? 0 : before!.board.length;
  for (let n = boardBefore; n < game.board.length; n++) {
    const i = n - boardBefore;
    const pan = (n - 2) * 0.12;
    cues.push({ sound: 'card-slide', at: i * BOARD_DEAL_INTERVAL, pan });
    cues.push({ sound: 'card-flip', at: BOARD_FLIP.start + i * BOARD_FLIP.interval, pan });
  }

  const chips = getTableChips(next);
  const chipsBefore = isNewHand ? null : getTableChips(previous!);
  chips.bets.forEach((bet, seat) => {
    const added = bet - (chipsBefore?.bets[seat] ?? 0);
    if (added > 0) cues.push(...chipLandings(added, TOSS_DURATION, SEAT_PAN[seat]));
  });
  if (chipsBefore && chips.pot > chipsBefore.pot && sum(chips.bets) < sum(chipsBefore.bets)) {
    cues.push({ sound: 'chips-gather', at: GATHER_DURATION * 0.3 });
  }

  game.players.forEach((player, seat) => {
    const note = next.notes[player.id];
    if (!note || note === previous?.notes[player.id]) return;
    if (note.type === 'check') cues.push({ sound: 'table-knock', at: 0, pan: SEAT_PAN[seat] });
    if (note.type === 'fold') cues.push({ sound: 'card-muck', at: 0, pan: SEAT_PAN[seat] });
  });

  const { result } = game;
  if (result && !isNewHand && next.resultStage !== previous!.resultStage) {
    if (next.resultStage === 'reveal') {
      game.players.forEach((player, seat) => {
        if (player.kind === 'human' || !result.hands[player.id]) return;
        for (let i = 0; i < 2; i++) {
          const at = SHOWDOWN_FLIP.start + i * SHOWDOWN_FLIP.interval;
          cues.push({ sound: 'card-flip', at, pan: SEAT_PAN[seat] });
        }
      });
      cues.push({ sound: 'reveal', at: 0, tier: summarizeResult(game)!.tier });
    }
    if (next.resultStage === 'paid') {
      cues.push({ sound: 'chips-gather', at: 0 });
      game.players.forEach((player, seat) => {
        const won = result.payouts[player.id] ?? 0;
        if (won > 0) cues.push(...chipLandings(won, PAYOUT_DURATION * 0.8, SEAT_PAN[seat]));
      });
    }
  }
  return cues;
}
