import { postflopStrength, preflopStrength } from '../engine/cpuAi';
import { getLegalActions, getTotalPot } from '../engine/gameState';
import type { GameState } from '../engine/types';

export interface Advice {
  /** 手の強さの目安 */
  readonly level: 'strong' | 'fair' | 'weak';
  readonly message: string;
}

/**
 * 初心者アシスト用のひとこと。自分の手札と公開情報だけから判断する。
 * 相手の手は読まない目安なので、断定する言い方は避ける。
 */
export function getAdvice(state: GameState): Advice | null {
  const legal = getLegalActions(state);
  if (!legal || state.currentPlayerIndex === null) return null;
  const player = state.players[state.currentPlayerIndex];
  const isPreflop = state.phase === 'preflop';
  const opponents = state.players.filter(
    (p) => p !== player && (p.status === 'active' || p.status === 'all-in'),
  ).length;
  const strength = isPreflop
    ? preflopStrength(player.holeCards)
    : postflopStrength(player.holeCards, state.board, opponents);
  const [strong, fair] = isPreflop ? [0.5, 0.3] : [0.75, 0.4];
  const level = strength >= strong ? 'strong' : strength >= fair ? 'fair' : 'weak';

  if (legal.canCheck) {
    return {
      level,
      message:
        level === 'strong' && legal.canAllIn
          ? '強い手です。賭けてチップを集めるチャンス'
          : '無料で次へ進めます。様子を見るのが無難です',
    };
  }

  const { callAmount } = legal;
  const cost = callAmount / player.stack;
  const required = isPreflop
    ? 0.24 + 0.07 * Math.log2(Math.max(1, state.currentBet / state.bigBlind)) + 0.25 * cost
    : callAmount / (getTotalPot(state) + callAmount) + 0.08 + 0.1 * cost;
  if (strength < required) {
    return { level, message: '心細い手です。降りどきかもしれません' };
  }
  if (level === 'strong' && legal.canAllIn) {
    return { level, message: '強い手です。上乗せも考えられます' };
  }
  return { level, message: 'この金額なら、合わせて続けてよさそうです' };
}
