import { cardFromId } from '../engine/deck';
import type { GameState } from '../engine/types';
import { getTableChips, type Session } from './session';
import { summarizeResult } from './resultText';

const KEY = 'poker.save';
/** GameState の形を変えたら上げる。古い保存データは読み込まずに捨てる */
const VERSION = 1;

const PHASES = ['preflop', 'flop', 'turn', 'river', 'showdown'];
const STATUSES = ['active', 'folded', 'all-in', 'out'];
const BOARD_SIZES = [0, 3, 4, 5];

const isChips = (value: unknown): boolean => Number.isInteger(value) && (value as number) >= 0;
const isSeat = (value: unknown): boolean => isChips(value) && (value as number) < 4;

/**
 * 保存データが壊れていると、開くたびに同じ所で止まってしまう。
 * 続きから遊べる状態かどうかを、読み込む前に確かめる。
 */
function isPlayable(game: GameState): boolean {
  const { players, board, deck, currentPlayerIndex, result } = game;
  const cards = [...board, ...deck, ...players.flatMap((p) => p.holeCards)];
  const isFullDeck =
    cards.length === 52 &&
    new Set(cards.map((c) => c.id)).size === 52 &&
    cards.every((c) => {
      const real = cardFromId(c.id);
      return real.rank === c.rank && real.suit === c.suit;
    });
  return (
    isFullDeck &&
    PHASES.includes(game.phase) &&
    BOARD_SIZES.includes(board.length) &&
    players.map((p) => p.id).join() === 'human,cpu1,cpu2,cpu3' &&
    players.every(
      (p) =>
        typeof p.name === 'string' &&
        STATUSES.includes(p.status) &&
        [p.stack, p.streetBet, p.totalBet, p.rebuyCount].every(isChips) &&
        (p.actedAtBet === null || isChips(p.actedAtBet)) &&
        (p.kind === 'human' || ['tight', 'aggressive', 'balanced'].includes(p.style)),
    ) &&
    [game.dealerIndex, game.smallBlindIndex, game.bigBlindIndex].every(isSeat) &&
    [game.handNumber, game.smallBlind, game.bigBlind, game.startingStack, game.minRaise].every(
      (n) => isChips(n) && n > 0,
    ) &&
    isChips(game.currentBet) &&
    (currentPlayerIndex === null ||
      (isSeat(currentPlayerIndex) && players[currentPlayerIndex].status === 'active')) &&
    // 終わったハンドだけが showdown になり、結果の文章まで作れること
    (game.phase === 'showdown') === (result !== null) &&
    (result === null || summarizeResult(game) !== null)
  );
}

export function serializeGame(game: GameState): string {
  return JSON.stringify({ version: VERSION, game });
}

/** 読み込めない・壊れている・古い形式なら null */
export function parseGame(text: string | null): GameState | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as { version?: unknown; game?: GameState };
    return data.version === VERSION && data.game && isPlayable(data.game) ? data.game : null;
  } catch {
    return null;
  }
}

/** 保存した状態から再開する。終わったハンドは、演出を繰り返さず精算後から始める */
export function resumeSession(game: GameState): Session {
  return { game, held: null, notes: {}, resultStage: game.result ? 'paid' : 'bets' };
}

/** 開始画面に表示する、保存データの概要 */
export function describeSave(game: GameState): { readonly hand: number; readonly chips: number } {
  return { hand: game.handNumber, chips: getTableChips(resumeSession(game)).stacks[0] };
}

export function saveGame(game: GameState): void {
  try {
    localStorage.setItem(KEY, serializeGame(game));
  } catch {
    // 保存できない環境（プライベートブラウズなど）でも、遊ぶこと自体は続けられる
  }
}

export function loadGame(): GameState | null {
  try {
    return parseGame(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
