export type ChipColor = 'white' | 'red' | 'blue' | 'black' | 'gold';

export interface ChipDenomination {
  readonly value: number;
  readonly color: ChipColor;
}

export const DENOMINATIONS: readonly ChipDenomination[] = [
  { value: 500, color: 'gold' },
  { value: 100, color: 'black' },
  { value: 25, color: 'blue' },
  { value: 5, color: 'red' },
  { value: 1, color: 'white' },
];

export interface ChipColumn {
  readonly color: ChipColor;
  readonly count: number;
}

/** 金額を、できるだけ少ない枚数のチップに換算する（高額な順） */
export function amountToColumns(amount: number): ChipColumn[] {
  let rest = amount;
  return DENOMINATIONS.flatMap(({ value, color }) => {
    const count = Math.floor(rest / value);
    rest -= count * value;
    return count > 0 ? [{ color, count }] : [];
  });
}

const MAX_TOSSED = 7;

/** 一度に投げて見せるチップ（高額な順、多すぎるときは一部だけ） */
export function tossedChips(amount: number): ChipColor[] {
  return amountToColumns(amount)
    .flatMap(({ color, count }) => Array.from({ length: count }, () => color))
    .slice(0, MAX_TOSSED);
}
