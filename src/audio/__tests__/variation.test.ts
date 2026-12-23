import { describe, expect, it } from 'vitest';
import { seededRng } from '../../engine/__tests__/helpers';
import { chipShower, gainJitter, pitchJitter } from '../variation';

describe('音のゆらぎ', () => {
  it('高さは ±5%、音量は ±12% に収まり、毎回変わる', () => {
    expect([pitchJitter(() => 0), pitchJitter(() => 1)]).toEqual([0.95, expect.closeTo(1.05)]);
    expect([gainJitter(() => 0), gainJitter(() => 1)]).toEqual([0.88, expect.closeTo(1.12)]);
    const rng = seededRng(1);
    expect(new Set(Array.from({ length: 50 }, () => pitchJitter(rng))).size).toBe(50);
  });

  it('チップの雨は時刻順に並び、中盤が最も密になる', () => {
    const hits = chipShower(seededRng(2), 400, 3);
    const times = hits.map((h) => h.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const inThird = (n: number) => times.filter((t) => Math.floor(t) === n).length;
    expect(inThird(1)).toBeGreaterThan(inThird(0));
    expect(inThird(1)).toBeGreaterThan(inThird(2));
    expect(hits.every((h) => Math.abs(h.pan) <= 0.8)).toBe(true);
  });
});
