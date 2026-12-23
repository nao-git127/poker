import { decideCpuAction } from '../engine/cpuAi';
import { createShuffledDeck } from '../engine/deck';
import {
  advanceRunout,
  applyAction,
  createGame,
  isRunout,
  rebuy,
  rebuyBustedCpus,
  startNextHand,
} from '../engine/gameState';
import type { Card, GameState, PlayerAction, Rng, Table } from '../engine/types';
import { noteAction, type ActionNote } from './actionText';

/*
 * エンジンは一瞬で次の状態へ進むため、そのままでは最後のコールのチップが
 * 飛ぶ前にボードが開いてしまう。ここで「画面に見せる順番と間」を管理する。
 */

/**
 * ハンド終了後の見せ方。
 * bets=最後のベットを見せる → reveal=手札を開いて結果を出す → paid=チップが勝者へ動く
 */
export type ResultStage = 'bets' | 'reveal' | 'paid';

export interface Session {
  readonly game: GameState;
  /** ストリートが変わる直前、最後のベットを見せている間だけ入る画面用の状態 */
  readonly held: GameState | null;
  readonly notes: Readonly<Record<string, ActionNote>>;
  readonly resultStage: ResultStage;
}

export type SessionEvent =
  /** seat は二重クリックなどで別の人の手番に適用されるのを防ぐ */
  | { readonly type: 'act'; readonly seat: number; readonly action: PlayerAction }
  | { readonly type: 'release' }
  | { readonly type: 'runout' }
  | { readonly type: 'result-stage'; readonly stage: ResultStage }
  | { readonly type: 'next-hand'; readonly deck: readonly Card[] };

export function createSession(deck: readonly Card[]): Session {
  return { game: createGame(deck), held: null, notes: {}, resultStage: 'bets' };
}

/** 画面に表示する状態 */
export const visibleGame = (session: Session): GameState => session.held ?? session.game;

export function reduceSession(session: Session, event: SessionEvent): Session {
  const { game } = session;
  switch (event.type) {
    case 'act': {
      if (session.held || game.currentPlayerIndex !== event.seat) return session;
      const next = applyAction(game, event.action);
      return {
        ...session,
        game: next,
        held: next.phase !== game.phase && !next.result ? holdStreet(game, next) : null,
        notes: { ...session.notes, [game.players[event.seat].id]: noteAction(game, event.action) },
        resultStage: 'bets',
      };
    }
    case 'release':
      return { ...session, held: null, notes: {} };
    case 'runout':
      return isRunout(game) ? { ...session, game: advanceRunout(game), notes: {} } : session;
    case 'result-stage':
      return { ...session, resultStage: event.stage };
    case 'next-hand': {
      if (!game.result) return session;
      let ready = rebuyBustedCpus(game);
      if (ready.players[0].stack === 0) ready = rebuy(ready, 'human');
      return {
        game: startNextHand(ready, event.deck),
        held: null,
        notes: {},
        resultStage: 'bets',
      };
    }
  }
}

/** 次のストリートへ進む前の見た目（ボードはそのまま、最後のベットだけ場に出た状態） */
function holdStreet(before: GameState, after: GameState): GameState {
  return {
    ...before,
    currentPlayerIndex: null,
    players: after.players.map((p, i) => {
      const old = before.players[i];
      return { ...p, streetBet: p.totalBet - (old.totalBet - old.streetBet) };
    }) as unknown as Table,
  };
}

const DEAL_MS = 1500;
const BOARD_MS = 900;

/** 時間経過で自動的に起きる次の出来事。人間の操作待ちなら null */
export function planNextStep(
  session: Session,
  rng: Rng = Math.random,
): { readonly delayMs: number; readonly event: SessionEvent } | null {
  const { game, held, notes, resultStage } = session;
  if (held) return { delayMs: 1000, event: { type: 'release' } };

  if (game.result) {
    if (resultStage === 'bets') {
      return { delayMs: 1000, event: { type: 'result-stage', stage: 'reveal' } };
    }
    if (resultStage === 'reveal') {
      const delayMs = game.result.endedBy === 'showdown' ? 2000 : 700;
      return { delayMs, event: { type: 'result-stage', stage: 'paid' } };
    }
    return null;
  }

  if (isRunout(game)) return { delayMs: 1700, event: { type: 'runout' } };

  const seat = game.currentPlayerIndex!;
  if (game.players[seat].kind === 'human') return null;
  const { action, thinkTimeMs } = decideCpuAction(game, rng);
  // 自分が降りた後は、待ち時間を短くする
  const pace = game.players[0].status === 'folded' ? 0.45 : 1;
  const isFreshStreet = Object.keys(notes).length === 0;
  const dealing = isFreshStreet ? (game.phase === 'preflop' ? DEAL_MS : BOARD_MS) : 0;
  return { delayMs: thinkTimeMs * pace + dealing, event: { type: 'act', seat, action } };
}

export interface TableChips {
  /** 席ごとの、手元に見せるチップ */
  readonly stacks: readonly number[];
  /** 席ごとの、前に出ているベット */
  readonly bets: readonly number[];
  /** 中央に集まったチップ */
  readonly pot: number;
}

/**
 * エンジンはハンド終了と同時に精算するため、演出が追いつくまでは
 * 獲得分を手元に加えず、ポットに置いたままの見た目にする。
 */
export function getTableChips(session: Session): TableChips {
  const game = visibleGame(session);
  const { result, players } = game;
  const isPaid = result !== null && session.resultStage === 'paid';
  const showBets = !result || session.resultStage === 'bets';
  const bets = players.map((p) => (showBets ? p.streetBet : 0));
  const total = isPaid ? 0 : players.reduce((sum, p) => sum + p.totalBet, 0);
  return {
    stacks: players.map((p) => p.stack - (result && !isPaid ? (result.payouts[p.id] ?? 0) : 0)),
    bets,
    pot: total - bets.reduce((a, b) => a + b, 0),
  };
}

export const newDeck = (): Card[] => createShuffledDeck();
