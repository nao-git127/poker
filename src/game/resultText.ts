import type { GameState, HandTier } from '../engine/types';

export interface ResultSummary {
  readonly headline: string;
  readonly lines: readonly string[];
  readonly humanWon: boolean;
  /** 演出の強さ。全員が降りて終わったときは 1 */
  readonly tier: HandTier;
}

/** ハンドの結果を日本語でまとめる */
export function summarizeResult(state: GameState): ResultSummary | null {
  const { result, players } = state;
  if (!result) return null;
  const nameOf = (id: string): string => players.find((p) => p.id === id)!.name;

  const main = result.pots[0].winnerIds;
  const winners = Object.keys(result.payouts);
  const humanWon = winners.includes('human');
  const hand = result.hands[main[0]];

  let headline: string;
  if (main.length > 1) headline = `引き分け（${main.map(nameOf).join('・')}で山分け）`;
  else if (main[0] === 'human') headline = 'あなたの勝ち！';
  else headline = `${nameOf(main[0])}の勝ち`;

  const lines: string[] = [];
  if (result.endedBy === 'fold') {
    lines.push(`ほかの全員が降りました。${result.payouts[main[0]]} を獲得`);
  } else if (result.pots.length === 1) {
    const amounts = main.map((id) => result.payouts[id]);
    lines.push(`${hand.name}で ${main.length > 1 ? `${amounts[0]} ずつ` : amounts[0]} を獲得`);
  } else {
    result.pots.forEach((pot, i) => {
      const label = i === 0 ? 'メインポット' : `サイドポット${result.pots.length > 2 ? i : ''}`;
      const who = pot.winnerIds.map((id) => `${nameOf(id)}（${result.hands[id].name}）`).join('・');
      lines.push(`${label} ${pot.amount}：${who}`);
    });
  }
  return { headline, lines, humanWon, tier: hand?.tier ?? 1 };
}
