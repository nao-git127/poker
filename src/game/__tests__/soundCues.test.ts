import { describe, expect, it } from 'vitest';
import type { SoundCue } from '../../audio/types';
import { stackedDeck } from '../../engine/__tests__/helpers';
import type { PlayerAction } from '../../engine/types';
import { createSession, reduceSession, type Session, type SessionEvent } from '../session';
import { deriveCues } from '../soundCues';
import { TOSS_DURATION, tossDelay } from '../timing';

const ROYAL = ['Ah Kh', 'Ks Kd', '9c 9d', '2s 7d'];
const start = () => createSession(stackedDeck(ROYAL, 'Qh Jh 2c Th 3s'));
const step = (s: Session, event: SessionEvent): [Session, SoundCue[]] => {
  const next = reduceSession(s, event);
  return [next, deriveCues(s, next)];
};
const act = (s: Session, action: PlayerAction) =>
  step(s, { type: 'act', seat: s.game.currentPlayerIndex!, action });
const count = (cues: SoundCue[], sound: SoundCue['sound']) =>
  cues.filter((c) => c.sound === sound).length;

describe('場面と効果音の対応', () => {
  it('ハンドの開始: 8枚を配り、自分の2枚をめくり、ブラインドが着地する', () => {
    const cues = deriveCues(null, start());
    expect(count(cues, 'card-slide')).toBe(8);
    expect(count(cues, 'card-flip')).toBe(2);
    expect(count(cues, 'chip-land')).toBe(2 + 4);
  });

  it('チップの音は投げた瞬間ではなく着地で鳴り、間隔は 25〜60ms でばらつく', () => {
    const [, cues] = act(start(), { type: 'raise', amount: 190 });
    const times = cues.filter((c) => c.sound === 'chip-land').map((c) => c.at);
    expect(times.length).toBeGreaterThan(4);
    expect(times[0]).toBe(TOSS_DURATION);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(0.025);
      expect(gap).toBeLessThanOrEqual(0.06);
    }
    expect(new Set(gaps.map((g) => g.toFixed(3))).size).toBeGreaterThan(2);
    expect(tossDelay(0)).toBe(0);
  });

  it('CPU の位置に合わせて左右から聞こえる', () => {
    const [s, right] = act(start(), { type: 'fold' });
    expect(right).toEqual([{ sound: 'card-muck', at: 0, pan: 0.55 }]);
    const [, left] = act(act(s, { type: 'call' })[0], { type: 'fold' });
    expect(left).toEqual([{ sound: 'card-muck', at: 0, pan: -0.55 }]);
  });

  it('ストリートが変わると、チップを集めてからボードをめくる', () => {
    let s = start();
    for (let i = 0; i < 3; i++) [s] = act(s, { type: 'call' });
    let cues: SoundCue[];
    [s, cues] = act(s, { type: 'check' });
    expect(cues.map((c) => c.sound)).toEqual(['table-knock']);
    [s, cues] = step(s, { type: 'release' });
    expect(count(cues, 'chips-gather')).toBe(1);
    expect(count(cues, 'card-flip')).toBe(3);
  });

  it('公開音は勝者の役の Tier に対応し、同じ場面で二重に鳴らない', () => {
    let s = start();
    [s] = act(s, { type: 'fold' });
    [s] = act(s, { type: 'all-in' });
    [s] = act(s, { type: 'all-in' });
    [s] = act(s, { type: 'fold' });
    while (!s.game.result) [s] = step(s, { type: 'runout' });
    let cues: SoundCue[];
    [s, cues] = step(s, { type: 'result-stage', stage: 'reveal' });
    expect(cues).toContainEqual({ sound: 'reveal', at: 0, tier: 5 });
    expect(count(cues, 'card-flip')).toBe(2);
    expect(deriveCues(s, s)).toEqual([]);
    [s, cues] = step(s, { type: 'result-stage', stage: 'paid' });
    expect(count(cues, 'reveal')).toBe(0);
    expect(count(cues, 'chip-land')).toBeGreaterThan(0);
  });
});
