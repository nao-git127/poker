import { cardFromId, createDeck } from '../deck';
import type { Card, GameState, Rng, Table } from '../types';

/** "Ah Kd" のような文字列をカード配列にする */
export const cards = (text: string): Card[] =>
  text.split(' ').filter(Boolean).map(cardFromId);

/** 再現可能な擬似乱数（mulberry32） */
export function seededRng(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 席番号順の手札とボードを指定して山札を組む（全員参加のハンド用）。
 * エンジンはディーラーの左隣から1枚ずつ2周配る。
 */
export function stackedDeck(hands: readonly string[], board = '', dealerIndex = 0): Card[] {
  const holes = hands.map(cards);
  const order = holes.map((_, i) => (dealerIndex + 1 + i) % holes.length);
  const top = [0, 1].flatMap((n) => order.map((seat) => holes[seat][n])).concat(cards(board));
  const used = new Set(top.map((c) => c.id));
  return [...top, ...createDeck().filter((c) => !used.has(c.id))];
}

/** ハンドの合間の状態で、席順にチップ量を差し替える */
export function withStacks(state: GameState, stacks: readonly number[]): GameState {
  return {
    ...state,
    players: state.players.map((p, i) => ({ ...p, stack: stacks[i] })) as unknown as Table,
  };
}

/** 状態を再帰的に凍結し、破壊的変更があれば例外になるようにする */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

export const stacksOf = (state: GameState): number[] => state.players.map((p) => p.stack);

/** 場と手元のチップ総額 */
export const totalChips = (state: GameState): number =>
  state.players.reduce((sum, p) => sum + p.stack + (state.result ? 0 : p.totalBet), 0);
