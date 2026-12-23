/*
 * アニメーションと効果音で共有する時間（秒）。
 * 片方だけ変えると音がずれるため、必ずここの値を両方から参照する。
 */

/** 手札を1枚配るごとの間隔 */
export const DEAL_INTERVAL = 0.11;
/** 自分の手札がめくれる時刻 */
export const HUMAN_FLIP = { start: 1.1, interval: 0.16 } as const;
/** ショーダウンで CPU の手札がめくれる時刻 */
export const SHOWDOWN_FLIP = { start: 0.1, interval: 0.12 } as const;
/** ボードのカードを置く間隔と、めくれる時刻 */
export const BOARD_DEAL_INTERVAL = 0.09;
export const BOARD_FLIP = { start: 0.42, interval: 0.14 } as const;

/** 配る順番（SBの席が 0） */
export const dealOrder = (seat: number, dealerIndex: number): number =>
  (seat - dealerIndex + 3) % 4;

/** チップが手元を離れてから着地するまで */
export const TOSS_DURATION = 0.5;
/** 続けて着地するチップの間隔。機械的に聞こえないよう 25〜60ms の間でばらつかせる */
const TOSS_GAPS = [0.034, 0.052, 0.027, 0.046, 0.058, 0.038] as const;

/** n 枚目のチップが投げられる時刻 */
export const tossDelay = (index: number): number => {
  let delay = 0;
  for (let i = 0; i < index; i++) delay += TOSS_GAPS[i % TOSS_GAPS.length];
  return delay;
};

/** ベットが中央のポットへ集まるまで */
export const GATHER_DURATION = 0.42;
/** ポットが勝者の手元に届くまで */
export const PAYOUT_DURATION = 0.75;
/** Tier 5 の演出が始まる前の静寂 */
export const ROYAL_PAUSE = 0.15;
