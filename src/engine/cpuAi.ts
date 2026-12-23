import { createDeck } from './deck';
import { detectDraws, evaluateHand } from './evaluator';
import { getLegalActions, getTotalPot } from './gameState';
import type {
  Card,
  CpuStyle,
  GamePhase,
  GameState,
  LegalActions,
  PlayerAction,
  Rng,
} from './types';

export interface CpuDecision {
  readonly action: PlayerAction;
  /** UIが行動を表示するまでに待つ時間の目安（ミリ秒） */
  readonly thinkTimeMs: number;
}

interface StyleProfile {
  /** プリフロップで参加する手の強さ（0〜1） */
  readonly playThreshold: number;
  /** プリフロップでレイズする手の強さ（0〜1） */
  readonly openRaiseThreshold: number;
  /** フロップ以降に自分から攻める勝率 */
  readonly betThreshold: number;
  /**
   * ポットオッズに上乗せして求める勝率。大きいほど降りやすい。
   * 負の値では割に合わないコールもする（強い手を待つ初心者が勝ちやすくなる）
   */
  readonly callMargin: number;
  readonly bluffRate: number;
  /** ポットに対するベット額の割合 */
  readonly betPotRatio: number;
  readonly baseThinkMs: number;
}

/** 初心者が読みやすいよう、性格の差をはっきりつけている */
export const STYLE_PROFILES: Readonly<Record<CpuStyle, StyleProfile>> = {
  // 強い手だけで参加し、押されると降りやすい
  tight: {
    playThreshold: 0.32,
    openRaiseThreshold: 0.52,
    betThreshold: 0.78,
    callMargin: 0.05,
    bluffRate: 0.02,
    betPotRatio: 0.5,
    baseThinkMs: 1100,
  },
  // 広く参加してよく打つ。ブラフも多いので、強い手で待てば勝てる
  aggressive: {
    playThreshold: 0.16,
    openRaiseThreshold: 0.42,
    betThreshold: 0.6,
    callMargin: -0.1,
    bluffRate: 0.18,
    betPotRatio: 0.75,
    baseThinkMs: 700,
  },
  balanced: {
    playThreshold: 0.24,
    openRaiseThreshold: 0.49,
    betThreshold: 0.7,
    callMargin: -0.03,
    bluffRate: 0.08,
    betPotRatio: 0.6,
    baseThinkMs: 900,
  },
};

const MIN_THINK_MS = 500;
const MAX_THINK_MS = 2800;

/**
 * CPUが見てよい情報だけを抜き出したもの。
 * 判断はこれだけを使い、他人の手札や山札を覗けないようにする。
 */
interface CpuView {
  readonly style: CpuStyle;
  readonly holeCards: readonly Card[];
  readonly board: readonly Card[];
  readonly phase: GamePhase;
  readonly pot: number;
  readonly stack: number;
  readonly currentBet: number;
  readonly smallBlind: number;
  readonly bigBlind: number;
  readonly opponentCount: number;
  readonly hasActedThisStreet: boolean;
  readonly legal: LegalActions;
}

function createView(state: GameState): CpuView {
  const legal = getLegalActions(state);
  if (state.currentPlayerIndex === null || !legal) throw new Error('手番のプレイヤーがいません');
  const player = state.players[state.currentPlayerIndex];
  if (player.kind !== 'cpu') throw new Error('CPUの手番ではありません');
  return {
    style: player.style,
    holeCards: player.holeCards,
    board: state.board,
    phase: state.phase,
    pot: getTotalPot(state),
    stack: player.stack,
    currentBet: state.currentBet,
    smallBlind: state.smallBlind,
    bigBlind: state.bigBlind,
    opponentCount: state.players.filter(
      (p) => p !== player && (p.status === 'active' || p.status === 'all-in'),
    ).length,
    hasActedThisStreet: player.actedAtBet !== null,
    legal,
  };
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** プリフロップの手の強さ（0〜1）。チェン・フォーミュラを正規化した目安 */
export function preflopStrength(holeCards: readonly Card[]): number {
  const [high, low] = [...holeCards].sort((a, b) => b.rank - a.rank);
  const highPoints: Partial<Record<number, number>> = { 14: 10, 13: 8, 12: 7, 11: 6 };
  let points = highPoints[high.rank] ?? high.rank / 2;
  if (high.rank === low.rank) {
    points = Math.max(5, points * 2);
  } else {
    if (high.suit === low.suit) points += 2;
    const gap = high.rank - low.rank - 1;
    points -= [0, 1, 2, 4][gap] ?? 5;
    if (gap <= 1 && high.rank < 12) points += 1;
  }
  return clamp(points / 20, 0, 1);
}

/**
 * フロップ以降の勝率の目安（0〜1）。
 * 「ランダムな手札の相手1人に今勝っている割合」を全通り数え、
 * ドローの伸びしろを足し、相手の人数で割り引く。
 */
export function postflopStrength(
  holeCards: readonly Card[],
  board: readonly Card[],
  opponentCount: number,
): number {
  const myScore = evaluateHand([...holeCards, ...board]).score;
  const seen = new Set([...holeCards, ...board].map((card) => card.id));
  const unseen = createDeck().filter((card) => !seen.has(card.id));

  let wins = 0;
  let total = 0;
  for (let i = 0; i < unseen.length; i++) {
    for (let j = i + 1; j < unseen.length; j++) {
      const score = evaluateHand([unseen[i], unseen[j], ...board]).score;
      wins += myScore > score ? 1 : myScore === score ? 0.5 : 0;
      total++;
    }
  }
  const ahead = (wins / total) ** (1 + 0.5 * (Math.max(1, opponentCount) - 1));

  // アウツ1枚につき、残り1回めくるごとに約2%で完成する
  const outs = new Set(detectDraws(holeCards, board).flatMap((draw) => draw.outCardIds)).size;
  const improve = outs * 0.02 * (5 - board.length);
  return ahead + (1 - ahead) * improve;
}

/** 手番のCPUの行動と思考時間を決める。rng を固定すれば結果も固定される */
export function decideCpuAction(state: GameState, rng: Rng = Math.random): CpuDecision {
  const view = createView(state);
  const { action, closeness } =
    view.phase === 'preflop' ? decidePreflop(view, rng) : decidePostflop(view, rng);
  return { action, thinkTimeMs: estimateThinkTime(view, action, closeness, rng) };
}

interface Choice {
  readonly action: PlayerAction;
  /** 判断の際どさ（0=即決, 1=とても迷う） */
  readonly closeness: number;
}

const closenessOf = (value: number, threshold: number): number =>
  clamp(1 - Math.abs(value - threshold) / 0.25, 0, 1);

function decidePreflop(view: CpuView, rng: Rng): Choice {
  const profile = STYLE_PROFILES[view.style];
  const { legal, currentBet, bigBlind, stack } = view;
  const strength = preflopStrength(view.holeCards);

  // 大きなレイズや、残りチップに対して重いコールほど、強い手を要求する
  const raisePressure = 0.07 * Math.log2(Math.max(1, currentBet / bigBlind));
  const stackPressure = 0.25 * (legal.callAmount / stack);
  const required = profile.playThreshold + raisePressure + stackPressure;

  const isFacingRaise = currentBet > bigBlind;
  const raiseThreshold = view.hasActedThisStreet
    ? 0.75
    : profile.openRaiseThreshold + (isFacingRaise ? 0.15 : 0);
  const isBluff = !isFacingRaise && !view.hasActedThisStreet && rng() < profile.bluffRate / 2;

  if (strength >= raiseThreshold || isBluff) {
    const target = isFacingRaise ? currentBet * 3 : bigBlind * (2.5 + rng());
    const raise = tryRaise(view, target, strength >= 0.7);
    if (raise) return { action: raise, closeness: closenessOf(strength, raiseThreshold) };
  }
  return {
    action: strength >= required ? checkOrCall(legal) : checkOrFold(legal),
    closeness: legal.canCheck ? 0 : closenessOf(strength, required),
  };
}

function decidePostflop(view: CpuView, rng: Rng): Choice {
  const profile = STYLE_PROFILES[view.style];
  const { legal, pot, currentBet, stack } = view;
  const strength = postflopStrength(view.holeCards, view.board, view.opponentCount);
  const betSize = pot * profile.betPotRatio * (0.85 + rng() * 0.3);

  if (legal.canCheck) {
    if (strength >= profile.betThreshold || rng() < profile.bluffRate) {
      const bet = tryRaise(view, currentBet + betSize, strength >= 0.9);
      if (bet) return { action: bet, closeness: closenessOf(strength, profile.betThreshold) };
    }
    return { action: { type: 'check' }, closeness: closenessOf(strength, profile.betThreshold) / 2 };
  }

  const raiseThreshold = view.hasActedThisStreet ? 0.95 : profile.betThreshold + 0.17;
  if (strength >= raiseThreshold) {
    const raise = tryRaise(view, currentBet + legal.callAmount + betSize, strength >= 0.93);
    if (raise) return { action: raise, closeness: closenessOf(strength, raiseThreshold) };
  }

  const potOdds = legal.callAmount / (pot + legal.callAmount);
  // 残りチップの多くを失うコールには慎重になる
  const required = potOdds + profile.callMargin + 0.15 * (legal.callAmount / stack);
  return {
    action: strength >= required ? checkOrCall(legal) : { type: 'fold' },
    closeness: closenessOf(strength, required),
  };
}

const checkOrCall = (legal: LegalActions): PlayerAction =>
  legal.canCheck ? { type: 'check' } : { type: 'call' };

const checkOrFold = (legal: LegalActions): PlayerAction =>
  legal.canCheck ? { type: 'check' } : { type: 'fold' };

/**
 * 目標額を合法な範囲に収めたレイズ。できなければ null。
 * 読みやすいよう、額はSBの倍数に丸める。
 * チップの6割以上を使うなら半端に残さずオールインとし、強い手のときだけ許す。
 */
function tryRaise(view: CpuView, target: number, canCommitStack: boolean): PlayerAction | null {
  const { legal, stack, smallBlind } = view;
  const rounded = Math.round(target / smallBlind) * smallBlind;
  const amount = Math.max(rounded, legal.minRaiseTo);
  const alreadyBet = legal.maxRaiseTo - stack;
  if (amount - alreadyBet >= stack * 0.6) {
    return canCommitStack && legal.canAllIn ? { type: 'all-in' } : null;
  }
  return legal.canRaise ? { type: 'raise', amount } : null;
}

/** 際どい判断や大きな勝負ほど長く考える */
function estimateThinkTime(
  view: CpuView,
  action: PlayerAction,
  closeness: number,
  rng: Rng,
): number {
  const { baseThinkMs } = STYLE_PROFILES[view.style];
  const isBigDecision =
    action.type === 'all-in' || (!view.legal.canCheck && view.legal.callAmount >= view.stack * 0.4);
  const time = baseThinkMs + closeness * 700 + (isBigDecision ? 600 : 0) + (rng() - 0.5) * 500;
  return Math.round(clamp(time, MIN_THINK_MS, MAX_THINK_MS));
}
