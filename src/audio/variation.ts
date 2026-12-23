export type Rng = () => number;

/** 音の高さを ±5% 揺らす。同じ音の繰り返しが機械的に聞こえるのを防ぐ */
export const pitchJitter = (rng: Rng): number => 0.95 + rng() * 0.1;

/** 音量をわずかに（±12%）揺らす */
export const gainJitter = (rng: Rng): number => 0.88 + rng() * 0.24;

export interface ShowerHit {
  readonly at: number;
  readonly pan: number;
  readonly gain: number;
}

/** チップが降り注ぐ音の並び。中盤で最も密になり、終わりはまばらになる */
export function chipShower(rng: Rng, count = 46, duration = 2.3): ShowerHit[] {
  return Array.from({ length: count }, () => ({
    at: ((rng() + rng()) / 2) * duration,
    pan: rng() * 1.6 - 0.8,
    gain: 0.25 + rng() * 0.45,
  })).sort((a, b) => a.at - b.at);
}
