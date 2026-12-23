import type { ActionType, GameState, LegalActions, PlayerAction } from '../engine/types';

/** bet は「まだ誰も賭けていないときの raise」を表示上だけ区別したもの */
export type ActionNoteType = ActionType | 'bet';

export interface ActionNote {
  readonly type: ActionNoteType;
  /** そのストリートの合計ベット額 */
  readonly amount: number;
}

/** 適用前の状態とアクションから、席に表示する内容を作る */
export function noteAction(before: GameState, action: PlayerAction): ActionNote {
  const player = before.players[before.currentPlayerIndex!];
  switch (action.type) {
    case 'fold':
    case 'check':
      return { type: action.type, amount: player.streetBet };
    case 'call': {
      const amount = Math.min(before.currentBet, player.streetBet + player.stack);
      return { type: amount - player.streetBet === player.stack ? 'all-in' : 'call', amount };
    }
    case 'raise':
      if (action.amount - player.streetBet === player.stack) {
        return { type: 'all-in', amount: action.amount };
      }
      return { type: before.currentBet === 0 ? 'bet' : 'raise', amount: action.amount };
    case 'all-in':
      return { type: 'all-in', amount: player.streetBet + player.stack };
  }
}

/** [やさしい言い方, ポーカー用語] */
const LABELS: Readonly<Record<ActionNoteType, readonly [string, string]>> = {
  fold: ['降りる', 'フォールド'],
  check: ['様子を見る', 'チェック'],
  call: ['合わせる', 'コール'],
  bet: ['賭ける', 'ベット'],
  raise: ['上乗せする', 'レイズ'],
  'all-in': ['全部賭ける', 'オールイン'],
};

export const plainLabel = (type: ActionNoteType): string => LABELS[type][0];
export const pokerTerm = (type: ActionNoteType): string => LABELS[type][1];

export function noteText(note: ActionNote): string {
  const term = pokerTerm(note.type);
  return note.type === 'fold' || note.type === 'check' ? term : `${term} ${note.amount}`;
}

/** スライダーで選べるレイズ額。SB刻みで、最小額と全額は必ず含める */
export function raiseSteps(legal: LegalActions, unit: number): number[] {
  const { minRaiseTo, maxRaiseTo } = legal;
  const steps = [minRaiseTo];
  for (let v = (Math.floor(minRaiseTo / unit) + 1) * unit; v < maxRaiseTo; v += unit) steps.push(v);
  if (maxRaiseTo > minRaiseTo) steps.push(maxRaiseTo);
  return steps;
}

/** target に最も近い段の添字 */
export function nearestStep(steps: readonly number[], target: number): number {
  return steps.reduce(
    (best, v, i) => (Math.abs(v - target) < Math.abs(steps[best] - target) ? i : best),
    0,
  );
}
