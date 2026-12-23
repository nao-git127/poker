import { describe, expect, it } from 'vitest';
import { createDeck, createShuffledDeck } from '../deck';
import { compareHands, detectDraws, evaluateHand, findWinnerIndexes } from '../evaluator';
import { cards, seededRng } from './helpers';

const evaluate = (text: string) => evaluateHand(cards(text));
const draws = (hole: string, board: string) => detectDraws(cards(hole), cards(board));

describe('役判定と Tier 1〜5 マッピング', () => {
  // 弱い順に並べている
  const table = [
    ['Ah Kd 9s 5c 3h', 'high-card', 'ハイカード', 1],
    ['2h 2d 9s 5c 3h', 'one-pair', 'ワンペア', 1],
    ['3h 3d 2s 2c 4h', 'two-pair', 'ツーペア', 2],
    ['2h 2d 2s 5c 3h', 'three-of-a-kind', 'スリーカード', 2],
    ['5h 4d 3s 2c Ah', 'straight', 'ストレート', 3],
    ['7h 5h 4h 3h 2h', 'flush', 'フラッシュ', 3],
    ['2h 2d 2s 3c 3h', 'full-house', 'フルハウス', 4],
    ['2h 2d 2s 2c 3h', 'four-of-a-kind', 'フォーカード', 4],
    ['5h 4h 3h 2h Ah', 'straight-flush', 'ストレートフラッシュ', 5],
    ['Ah Kh Qh Jh Th', 'royal-flush', 'ロイヤルフラッシュ', 5],
  ] as const;

  it.each(table)('%s → %s（%s / Tier %i）', (text, category, name, tier) => {
    expect(evaluate(text)).toMatchObject({ category, name, tier });
  });

  it('各役の最弱が、1つ下の役の最強に勝つ', () => {
    const strongest = [
      'Ah Kd Qs Jc 9h', 'Ah Ad Ks Qc Jh', 'Ah Ad Ks Kc Qh', 'Ah Ad As Kc Qh', 'Ah Kd Qs Jc Th',
      'Ah Kh Qh Jh 9h', 'Ah Ad As Kc Kh', 'Ah Ad As Ac Kh', 'Kh Qh Jh Th 9h',
    ];
    strongest.forEach((text, i) => {
      expect(evaluate(table[i + 1][0]).score).toBeGreaterThan(evaluate(text).score);
    });
  });

  it('2スート26枚の全5枚組65,780通りで、役の出現数が理論値と一致する', () => {
    const deck = createDeck().filter((c) => c.suit === 's' || c.suit === 'h');
    const counts: Record<string, number> = {};
    const pick = (start: number, chosen: typeof deck): void => {
      if (chosen.length === 5) {
        const { category } = evaluateHand(chosen);
        counts[category] = (counts[category] ?? 0) + 1;
        return;
      }
      for (let i = start; i < deck.length; i++) pick(i + 1, [...chosen, deck[i]]);
    };
    pick(0, []);
    expect(counts).toEqual({
      'royal-flush': 2,
      'straight-flush': 9 * 2,
      flush: (1287 - 10) * 2,
      straight: 10 * (2 ** 5 - 2),
      'two-pair': 78 * 11 * 2,
      'one-pair': 13 * 220 * 2 ** 3,
      'high-card': (1287 - 10) * (2 ** 5 - 2),
    });
  });
});

describe('最強の5枚の選択', () => {
  it('7枚から役を構成する5枚のIDを返す', () => {
    const hand = evaluate('Ah Kh 2c Qh Jh 2d Th');
    expect(hand.category).toBe('royal-flush');
    expect(hand.cardIds).toEqual(['Ah', 'Kh', 'Qh', 'Jh', 'Th']);
  });

  it('役の中心のカード → キッカーの順に並ぶ', () => {
    const hand = evaluate('9s 9d Ac Kd 7h 4s 2c');
    expect([...hand.cardIds.slice(0, 2)].sort()).toEqual(['9d', '9s']);
    expect(hand.cardIds.slice(2)).toEqual(['Ac', 'Kd', '7h']);
  });

  it('3ペアでは上位2ペアと最も高いキッカーを選ぶ', () => {
    const hand = evaluate('Ks Kd 8c 8h 4s 4d Qc');
    expect(hand.name).toBe('ツーペア');
    expect(hand.cardIds).toContain('Qc');
    expect(hand.cardIds).not.toContain('4s');
  });

  it('スリーカードが2組あればフルハウスになる', () => {
    const hand = evaluate('Ks Kd Kc 8h 8s 8d Qc');
    expect(hand.name).toBe('フルハウス');
    expect(hand.cardIds.filter((id) => id.startsWith('K'))).toHaveLength(3);
  });

  it('6枚でも判定でき、カードの並び順に影響されない', () => {
    expect(evaluate('Ah 9d 8s 7c 6h 5d').name).toBe('ストレート');
    expect(evaluate('5d 6h 7c 8s 9d Ah').score).toBe(evaluate('Ah 9d 8s 7c 6h 5d').score);
  });

  it('枚数の過不足と重複を拒否する', () => {
    expect(() => evaluate('Ah Kh Qh Jh')).toThrow();
    expect(() => evaluate('Ah Kh Qh Jh Th 9h 8h 7h')).toThrow();
    expect(() => evaluate('Ah Ah Qh Jh Th')).toThrow('重複');
  });
});

describe('ホイールストレート（A-2-3-4-5）', () => {
  it('ストレートと判定し、A を最も低いカードとして並べる', () => {
    const hand = evaluate('Ah 2d 3s 4c 5h Kd Kc');
    expect(hand.name).toBe('ストレート');
    expect(hand.cardIds).toEqual(['5h', '4c', '3s', '2d', 'Ah']);
  });

  it('6ハイストレートに負け、スリーカードに勝つ', () => {
    const wheel = evaluate('Ah 2d 3s 4c 5h');
    expect(compareHands(wheel, evaluate('2d 3s 4c 5h 6d'))).toBeLessThan(0);
    expect(compareHands(wheel, evaluate('Ah Ad As Kc Qh'))).toBeGreaterThan(0);
  });

  it('6があれば A ではなく 6 を使う', () => {
    expect(evaluate('Ah 2d 3s 4c 5h 6d 9c').cardIds).toEqual(['6d', '5h', '4c', '3s', '2d']);
  });

  it('K-A-2 のように A をまたぐ並びはストレートではない', () => {
    expect(evaluate('Qh Kd As 2c 3h').name).toBe('ハイカード');
  });

  it('同じスートならストレートフラッシュ（ロイヤルではない）', () => {
    expect(evaluate('Ah 2h 3h 4h 5h')).toMatchObject({ name: 'ストレートフラッシュ', tier: 5 });
  });
});

describe('キッカー決着とチョップ', () => {
  it.each([
    ['ワンペアの第1キッカー', 'As Ad Kc 7h 5d', 'Ah Ac Qc 7s 5c'],
    ['ワンペアの第3キッカー', 'As Ad Kc 7h 5d', 'Ah Ac Kd 7s 4c'],
    ['ツーペアは下のペアが先に比較される', 'As Ad 8c 8h 2d', 'Ah Ac 7c 7s Kc'],
    ['ツーペアのキッカー', 'As Ad 8c 8h 9d', 'Ah Ac 8d 8s 7c'],
    ['フラッシュの5枚目', 'Ah Kh 9h 5h 3h', 'As Ks 9s 5s 2s'],
    ['フルハウスは3枚組が先に比較される', '9s 9d 9c 2h 2d', '8s 8d 8c Ah Ad'],
    ['フォーカードのキッカー', '9s 9d 9c 9h Kd', '9s 9d 9c 9h Qd'],
  ])('%s', (_label, winner, loser) => {
    expect(compareHands(evaluate(winner), evaluate(loser))).toBeGreaterThan(0);
  });

  it('同じランク構成ならスートが違っても引き分け', () => {
    expect(compareHands(evaluate('As Ad Kc 7h 5d'), evaluate('Ah Ac Kd 7s 5c'))).toBe(0);
  });

  it('6枚目以降のカードは勝敗に影響しない', () => {
    const board = 'As Ad Kc Qh Jd';
    expect(compareHands(evaluate(`${board} 9c 8c`), evaluate(`${board} 3c 2c`))).toBe(0);
  });

  it('findWinnerIndexes は引き分けの全員を返す', () => {
    const hands = ['As Ad Kc 7h 5d', 'Qh Qc Kd 7s 5c', 'Ah Ac Kd 7s 5c'].map(evaluate);
    expect(findWinnerIndexes(hands)).toEqual([0, 2]);
  });
});

describe('ドロー判定', () => {
  it('フラッシュドロー', () => {
    const [draw, ...rest] = draws('Ah 7h', 'Kh 2h 9c');
    expect(rest).toEqual([]);
    expect(draw).toMatchObject({ type: 'flush-draw', label: 'フラッシュまであと1枚（♥）' });
    expect(draw.outCardIds).toHaveLength(9);
    expect(draw.outCardIds).not.toContain('Ah');
  });

  it('両面ストレート待ち', () => {
    const [draw] = draws('8h 7d', '6s 5c Kh');
    expect(draw).toMatchObject({
      type: 'open-ended-straight-draw',
      label: '両面ストレート待ち（4 か 9）',
    });
    expect(draw.outCardIds).toHaveLength(8);
  });

  it('2-3-4-5 は A と 6 の両面待ち', () => {
    const [draw] = draws('2h 3d', '4s 5c Kh');
    expect(draw.type).toBe('open-ended-straight-draw');
    expect(draw.outCardIds).toEqual(expect.arrayContaining(['As', '6s']));
  });

  it.each([
    ['内側が抜けている', '9h 8d', '6s 5c Kh', '7'],
    ['A-2-3-4 は 5 だけ', 'Ah 2d', '3s 4c Kh', '5'],
    ['A-K-Q-J は 10 だけ', 'Ah Kd', 'Qs Jc 2h', '10'],
  ])('1種類待ち: %s', (_label, hole, board, rank) => {
    const [draw] = draws(hole, board);
    expect(draw).toMatchObject({
      type: 'gutshot-straight-draw',
      label: `ストレートまであと1枚（${rank}）`,
    });
    expect(draw.outCardIds).toHaveLength(4);
  });

  it('両側の内側が抜けた形は、両面待ちと区別する', () => {
    const [draw] = draws('9h 7d', 'Js 8c 5h');
    expect(draw.type).toBe('double-gutshot-straight-draw');
    expect(draw.outCardIds).toHaveLength(8);
  });

  it('フラッシュとストレートのドローを同時に検出する', () => {
    const found = draws('9h 8h', '7h 6h 2c');
    expect(found.map((d) => d.type)).toEqual(['flush-draw', 'open-ended-straight-draw']);
    // 重複する 5h と Th を除いて 15 アウツ
    expect(new Set(found.flatMap((d) => d.outCardIds)).size).toBe(15);
  });

  it('ボードだけで成立するドローは表示しない', () => {
    expect(draws('Ac Kd', '2h 5h 9h Jh')).toEqual([]);
    expect(draws('2c 2d', '7h 8s 9c Td')).toEqual([]);
  });

  it('完成済みの役より弱いドローは表示しない', () => {
    expect(draws('9h 8d', '7s 6c 5h')).toEqual([]);
    expect(draws('Ah Kh', 'Qh Jh 2h')).toEqual([]);
    expect(draws('Ah Ad', 'As Kh Kd')).toEqual([]);
  });

  it('プリフロップ・リバーと、ドローなしでは空になる', () => {
    expect(draws('Ah Kh', '')).toEqual([]);
    expect(draws('Ah Kh', 'Qh 7h 2c 3d 9s')).toEqual([]);
    expect(draws('Ah 9d', 'Qs 6c 2h')).toEqual([]);
  });

  it('示したアウツを引くと、必ず役がストレート以上に上がる（ランダム検証）', () => {
    const rng = seededRng(7);
    for (let n = 0; n < 500; n++) {
      const deck = createShuffledDeck(rng);
      const [hole, board] = [deck.slice(0, 2), deck.slice(2, n % 2 ? 5 : 6)];
      const before = evaluateHand([...hole, ...board]);
      for (const draw of detectDraws(hole, board)) {
        for (const id of draw.outCardIds) {
          const after = evaluateHand([...hole, ...board, ...cards(id)]);
          expect(after.tier).toBeGreaterThanOrEqual(3);
          expect(after.score).toBeGreaterThan(before.score);
        }
      }
    }
  });
});
