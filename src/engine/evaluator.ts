import { cardId, rankLabel, RANKS, SUIT_SYMBOLS, SUITS } from './deck';
import type { Card, DrawInfo, EvaluatedHand, HandCategory, HandTier, Rank } from './types';

interface CategoryInfo {
  readonly category: HandCategory;
  readonly name: string;
  readonly tier: HandTier;
}

/** 弱い順。添字がそのまま役の強さになる */
const CATEGORIES: readonly CategoryInfo[] = [
  { category: 'high-card', name: 'ハイカード', tier: 1 },
  { category: 'one-pair', name: 'ワンペア', tier: 1 },
  { category: 'two-pair', name: 'ツーペア', tier: 2 },
  { category: 'three-of-a-kind', name: 'スリーカード', tier: 2 },
  { category: 'straight', name: 'ストレート', tier: 3 },
  { category: 'flush', name: 'フラッシュ', tier: 3 },
  { category: 'full-house', name: 'フルハウス', tier: 4 },
  { category: 'four-of-a-kind', name: 'フォーカード', tier: 4 },
  { category: 'straight-flush', name: 'ストレートフラッシュ', tier: 5 },
  { category: 'royal-flush', name: 'ロイヤルフラッシュ', tier: 5 },
];

const categoryIndex = (category: HandCategory): number =>
  CATEGORIES.findIndex((info) => info.category === category);

const FLUSH = categoryIndex('flush');
const STRAIGHT = categoryIndex('straight');

const SCORE_BASE = 15;
const CATEGORY_UNIT = SCORE_BASE ** 5;

interface FiveCardHand {
  readonly cards: readonly Card[];
  readonly score: number;
}

/** 5枚ちょうどを評価する。score は「役の強さ＋比較順に並べたランク」の15進数 */
function evaluateFive(input: readonly Card[]): FiveCardHand {
  const counts = new Array<number>(15).fill(0);
  for (const card of input) counts[card.rank]++;

  // 枚数の多いランク → 高いランクの順。この並びがキッカー比較の順番になる
  let cards = [...input].sort(
    (a, b) => counts[b.rank] - counts[a.rank] || b.rank - a.rank,
  );
  let ranks: number[] = cards.map((card) => card.rank);

  const isFlush = cards.every((card) => card.suit === cards[0].suit);
  const allDistinct = counts[ranks[0]] === 1;
  const isWheel = allDistinct && ranks[0] === 14 && ranks[1] === 5;
  const isStraight = allDistinct && (isWheel || ranks[0] - ranks[4] === 4);
  if (isWheel) {
    // A-2-3-4-5 の A は「1」として扱い、5ハイのストレートにする
    cards = [...cards.slice(1), cards[0]];
    ranks = [5, 4, 3, 2, 1];
  }

  const first = counts[cards[0].rank];
  const second = first === 4 ? 1 : counts[cards[first].rank];
  let category: HandCategory;
  if (isStraight && isFlush) category = ranks[0] === 14 ? 'royal-flush' : 'straight-flush';
  else if (first === 4) category = 'four-of-a-kind';
  else if (first === 3 && second === 2) category = 'full-house';
  else if (isFlush) category = 'flush';
  else if (isStraight) category = 'straight';
  else if (first === 3) category = 'three-of-a-kind';
  else if (first === 2 && second === 2) category = 'two-pair';
  else if (first === 2) category = 'one-pair';
  else category = 'high-card';

  const score = ranks.reduce((acc, rank) => acc * SCORE_BASE + rank, categoryIndex(category));
  return { cards, score };
}

/** 7枚から2枚を除く全21通り（6枚なら6通り、5枚なら1通り）を試す */
function bestFive(cards: readonly Card[]): FiveCardHand {
  if (cards.length === 5) return evaluateFive(cards);
  let best: FiveCardHand | null = null;
  for (let i = 0; i < cards.length; i++) {
    if (cards.length === 6) {
      const hand = evaluateFive(cards.filter((_, k) => k !== i));
      if (!best || hand.score > best.score) best = hand;
      continue;
    }
    for (let j = i + 1; j < cards.length; j++) {
      const hand = evaluateFive(cards.filter((_, k) => k !== i && k !== j));
      if (!best || hand.score > best.score) best = hand;
    }
  }
  return best!;
}

/** 5〜7枚から最強の5枚を選び、役を判定する */
export function evaluateHand(cards: readonly Card[]): EvaluatedHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`役判定には5〜7枚のカードが必要です（${cards.length}枚）`);
  }
  if (new Set(cards.map((card) => card.id)).size !== cards.length) {
    throw new Error('同じカードが重複しています');
  }
  const best = bestFive(cards);
  const info = CATEGORIES[Math.floor(best.score / CATEGORY_UNIT)];
  return { ...info, cardIds: best.cards.map((card) => card.id), score: best.score };
}

/** 正なら a の勝ち、負なら b の勝ち、0なら引き分け（チョップ） */
export function compareHands(a: EvaluatedHand, b: EvaluatedHand): number {
  return a.score - b.score;
}

/** 最強の手を持つ添字をすべて返す。2つ以上ならチョップ */
export function findWinnerIndexes(hands: readonly EvaluatedHand[]): number[] {
  const best = Math.max(...hands.map((hand) => hand.score));
  return hands.flatMap((hand, index) => (hand.score === best ? [index] : []));
}

/** ランクの集合で作れる最も高いストレートの頂点。なければ 0 */
function straightHigh(ranks: ReadonlySet<number>): number {
  for (let high = 14; high >= 5; high--) {
    if ([0, 1, 2, 3, 4].every((d) => ranks.has(high - d === 1 ? 14 : high - d))) return high;
  }
  return 0;
}

/**
 * あと1枚で完成するフラッシュ・ストレートを検出する（フロップとターンのみ）。
 * 自分の手札が役に絡まないもの（ボードだけで成立するドロー）は、
 * 全員に共通で有利にならないため除外する。
 */
export function detectDraws(holeCards: readonly Card[], board: readonly Card[]): DrawInfo[] {
  if (holeCards.length !== 2 || board.length < 3 || board.length > 4) return [];

  const all = [...holeCards, ...board];
  const made = categoryIndex(evaluateHand(all).category);
  const draws: DrawInfo[] = [];

  if (made < FLUSH) {
    for (const suit of SUITS) {
      const suited = all.filter((card) => card.suit === suit);
      if (suited.length !== 4 || !holeCards.some((card) => card.suit === suit)) continue;
      draws.push({
        type: 'flush-draw',
        label: `フラッシュまであと1枚（${SUIT_SYMBOLS[suit]}）`,
        outCardIds: RANKS.filter((rank) => !suited.some((card) => card.rank === rank)).map(
          (rank) => cardId(rank, suit),
        ),
      });
    }
  }

  if (made < STRAIGHT) {
    const ranks = new Set<number>(all.map((card) => card.rank));
    const boardRanks = board.map((card) => card.rank);
    const needed: Rank[] = RANKS.filter(
      (rank) =>
        !ranks.has(rank) &&
        straightHigh(new Set([...ranks, rank])) > straightHigh(new Set([...boardRanks, rank])),
    );
    if (needed.length > 0) draws.push(describeStraightDraw(needed, ranks));
  }

  return draws;
}

function describeStraightDraw(needed: readonly Rank[], ranks: ReadonlySet<number>): DrawInfo {
  const outCardIds = needed.flatMap((rank) => SUITS.map((suit) => cardId(rank, suit)));
  const neededText = needed.map(rankLabel).join(' か ');
  if (needed.length === 1) {
    return {
      type: 'gutshot-straight-draw',
      label: `ストレートまであと1枚（${neededText}）`,
      outCardIds,
    };
  }
  // 連続する4枚の両端が空いていれば両面待ち。A が1の役をする A-2-3-4-5 側の端も含める
  const isOpenEnded = needed.some((low) => {
    const start = low === 14 ? 1 : low;
    return (
      needed.some((high) => high === start + 5) &&
      [1, 2, 3, 4].every((d) => ranks.has(start + d))
    );
  });
  return isOpenEnded
    ? {
        type: 'open-ended-straight-draw',
        label: `両面ストレート待ち（${neededText}）`,
        outCardIds,
      }
    : {
        type: 'double-gutshot-straight-draw',
        label: `2種類のカードでストレート完成（${neededText}）`,
        outCardIds,
      };
}
