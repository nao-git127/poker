export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 名札から見て、行動の吹き出しを出す側 */
export type BubbleSide = 'below' | 'left' | 'right';

export interface SeatLayout {
  /** 名札の中心 */
  readonly plate: Point;
  /** ベットしたチップを置く場所 */
  readonly bet: Point;
  /** ディーラーボタンを置く場所 */
  readonly button: Point;
  readonly bubbleSide: BubbleSide;
}

export interface TableLayout {
  readonly boardCardWidth: number;
  readonly humanCardWidth: number;
  readonly cpuCardWidth: number;
  readonly gap: number;
  readonly plateWidth: number;
  readonly board: Point;
  readonly pot: Point;
  /** 席順（人間 → 左 → 上 → 右。画面を上から見て時計回り） */
  readonly seats: readonly SeatLayout[];
}

/** カードの縦横比（ポーカーサイズ 63×88mm） */
export const CARD_RATIO = 88 / 63;

/** テーブルの実寸から、すべての配置を px で決める */
export function computeLayout(width: number, height: number): TableLayout {
  const at = (x: number, y: number): Point => ({ x: width * x, y: height * y });
  if (width < height * 1.15) {
    const card = Math.min(width * 0.142, height * 0.125);
    return {
      boardCardWidth: card,
      humanCardWidth: card * 1.25,
      cpuCardWidth: card * 0.74,
      gap: card * 0.1,
      plateWidth: Math.min(150, Math.max(96, width * 0.28)),
      board: at(0.5, 0.535),
      pot: at(0.5, 0.4),
      seats: [
        { plate: at(0.5, 0.945), bet: at(0.5, 0.665), button: at(0.76, 0.86), bubbleSide: 'right' },
        { plate: at(0.17, 0.255), bet: at(0.2, 0.675), button: at(0.38, 0.29), bubbleSide: 'below' },
        { plate: at(0.5, 0.125), bet: at(0.5, 0.27), button: at(0.7, 0.13), bubbleSide: 'below' },
        { plate: at(0.83, 0.255), bet: at(0.8, 0.675), button: at(0.62, 0.29), bubbleSide: 'below' },
      ],
    };
  }
  const card = Math.min(width * 0.075, height * 0.15);
  return {
    boardCardWidth: card,
    humanCardWidth: card * 1.22,
    cpuCardWidth: card * 0.72,
    gap: card * 0.12,
    plateWidth: Math.min(148, Math.max(84, width * 0.13)),
    board: at(0.5, 0.455),
    pot: at(0.5, 0.285),
    seats: [
      { plate: at(0.5, 0.94), bet: at(0.5, 0.63), button: at(0.64, 0.83), bubbleSide: 'right' },
      { plate: at(0.115, 0.52), bet: at(0.24, 0.45), button: at(0.215, 0.58), bubbleSide: 'below' },
      { plate: at(0.5, 0.175), bet: at(0.665, 0.17), button: at(0.425, 0.09), bubbleSide: 'left' },
      { plate: at(0.885, 0.52), bet: at(0.76, 0.45), button: at(0.785, 0.58), bubbleSide: 'below' },
    ],
  };
}
