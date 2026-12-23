import { rankLabel } from '../engine/deck';
import { detectDraws, evaluateHand } from '../engine/evaluator';
import type { Card, CardId, DrawInfo, HandCategory, HandTier } from '../engine/types';

export interface HandGuideEntry {
  readonly category: HandCategory;
  readonly name: string;
  readonly description: string;
  readonly example: readonly CardId[];
}

/** 強い順の役一覧 */
export const HAND_GUIDE: readonly HandGuideEntry[] = [
  { category: 'royal-flush', name: 'ロイヤルフラッシュ', description: '同じマークの 10・J・Q・K・A', example: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'] },
  { category: 'straight-flush', name: 'ストレートフラッシュ', description: '同じマークで数字が5つ続く', example: ['9s', '8s', '7s', '6s', '5s'] },
  { category: 'four-of-a-kind', name: 'フォーカード', description: '同じ数字が4枚', example: ['Qs', 'Qh', 'Qd', 'Qc', '7h'] },
  { category: 'full-house', name: 'フルハウス', description: '同じ数字が3枚と2枚', example: ['Ks', 'Kh', 'Kd', '8c', '8h'] },
  { category: 'flush', name: 'フラッシュ', description: '同じマークが5枚', example: ['Ad', 'Jd', '8d', '6d', '3d'] },
  { category: 'straight', name: 'ストレート', description: '数字が5つ続く', example: ['8h', '7s', '6d', '5c', '4h'] },
  { category: 'three-of-a-kind', name: 'スリーカード', description: '同じ数字が3枚', example: ['Js', 'Jh', 'Jd', '9c', '4s'] },
  { category: 'two-pair', name: 'ツーペア', description: '同じ数字の2枚組が2つ', example: ['As', 'Ah', '6d', '6c', 'Th'] },
  { category: 'one-pair', name: 'ワンペア', description: '同じ数字が2枚', example: ['9s', '9h', 'Kd', '7c', '3h'] },
  { category: 'high-card', name: 'ハイカード', description: '役なし。数字の大きさ勝負', example: ['Ah', 'Js', '8d', '5c', '2h'] },
];

export interface CurrentHand {
  readonly category: HandCategory;
  readonly name: string;
  readonly description: string;
  /** 役を構成するカード。プリフロップは手札の2枚 */
  readonly cardIds: readonly CardId[];
  readonly tier: HandTier;
  readonly draws: readonly DrawInfo[];
}

const descriptionOf = (category: HandCategory): string =>
  HAND_GUIDE.find((entry) => entry.category === category)!.description;

/** 今の時点で一番強い役。ボードが出る前も手札2枚だけで答える */
export function describeCurrentHand(
  holeCards: readonly Card[],
  board: readonly Card[],
): CurrentHand | null {
  if (holeCards.length !== 2) return null;
  if (board.length >= 3) {
    const hand = evaluateHand([...holeCards, ...board]);
    return {
      ...hand,
      description: descriptionOf(hand.category),
      draws: detectDraws(holeCards, board),
    };
  }
  const [a, b] = holeCards;
  const isPair = a.rank === b.rank;
  const high = a.rank > b.rank ? a : b;
  return {
    category: isPair ? 'one-pair' : 'high-card',
    name: isPair ? 'ワンペア' : 'ハイカード',
    description: isPair
      ? `最初から${rankLabel(a.rank)}が2枚そろっています`
      : `一番大きい数字は${rankLabel(high.rank)}`,
    cardIds: [a.id, b.id],
    tier: 1,
    draws: [],
  };
}
