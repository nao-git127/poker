import type { HandTier } from '../engine/types';
import type { FoleyName } from './types';
import { chipShower, gainJitter, pitchJitter, type Rng } from './variation';

/** 1つの音を合成するための材料 */
export interface Voice {
  readonly ctx: BaseAudioContext;
  readonly out: AudioNode;
  /** 使い回すホワイトノイズ */
  readonly noise: AudioBuffer;
  /** 鳴り始め（ctx の時刻） */
  readonly at: number;
  /** 高さの倍率（ゆらぎ込み） */
  readonly pitch: number;
  readonly rng: Rng;
}

const SILENCE = 0.0001;

function envelope(v: Voice, at: number, peak: number, attack: number, decay: number): GainNode {
  const gain = v.ctx.createGain();
  gain.gain.setValueAtTime(SILENCE, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(SILENCE, at + attack + decay);
  gain.connect(v.out);
  return gain;
}

interface ToneOptions {
  readonly from: number;
  readonly to?: number;
  readonly peak: number;
  readonly delay?: number;
  readonly attack?: number;
  readonly decay: number;
}

/** 減衰するサイン波。to を指定すると音程が滑る */
function tone(v: Voice, { from, to, peak, delay = 0, attack = 0.002, decay }: ToneOptions): void {
  const at = v.at + delay;
  const osc = v.ctx.createOscillator();
  osc.frequency.setValueAtTime(from * v.pitch, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to * v.pitch, at + attack + decay * 0.7);
  osc.connect(envelope(v, at, peak, attack, decay));
  osc.start(at);
  osc.stop(at + attack + decay + 0.02);
}

interface NoiseOptions extends ToneOptions {
  readonly type: BiquadFilterType;
  readonly q?: number;
}

/** フィルターを通したノイズ。紙や布の擦れる音の素 */
function noise(
  v: Voice,
  { type, from, to, q = 0.8, peak, delay = 0, attack = 0.002, decay }: NoiseOptions,
): void {
  const at = v.at + delay;
  const source = v.ctx.createBufferSource();
  source.buffer = v.noise;
  source.loop = true;
  const filter = v.ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from * v.pitch, at);
  if (to) filter.frequency.exponentialRampToValueAtTime(to * v.pitch, at + attack + decay);
  source.connect(filter).connect(envelope(v, at, peak, attack, decay));
  // 毎回ノイズの違う場所を使い、同じ波形の繰り返しを避ける
  source.start(at, v.rng() * v.noise.duration);
  source.stop(at + attack + decay + 0.02);
}

/** クレイチップ同士が当たる乾いた音。金属的に響かないよう、すぐに減衰させる */
function chipClick(v: Voice, delay = 0, level = 1): void {
  noise(v, { type: 'highpass', from: 4200, peak: 0.22 * level, delay, attack: 0.001, decay: 0.012 });
  tone(v, { from: 2350, peak: 0.2 * level, delay, attack: 0.001, decay: 0.045 });
  tone(v, { from: 3710, peak: 0.11 * level, delay, attack: 0.001, decay: 0.03 });
  tone(v, { from: 5480, peak: 0.05 * level, delay, attack: 0.001, decay: 0.018 });
  tone(v, { from: 460, to: 330, peak: 0.16 * level, delay, attack: 0.001, decay: 0.05 });
}

/** フェルト越しに指の関節で叩くこもった音 */
function knock(v: Voice, delay = 0, level = 1): void {
  tone(v, { from: 190, to: 95, peak: 0.55 * level, delay, decay: 0.11 });
  noise(v, { type: 'lowpass', from: 900, to: 250, peak: 0.35 * level, delay, decay: 0.05 });
}

export const FOLEY_VOICES: Readonly<Record<FoleyName, (v: Voice) => void>> = {
  // 紙がフェルトを滑り、最後にふわりと止まる
  'card-slide': (v) => {
    noise(v, { type: 'bandpass', from: 2300, to: 4600, peak: 0.2, attack: 0.03, decay: 0.13 });
    noise(v, { type: 'lowpass', from: 520, peak: 0.22, delay: 0.15, attack: 0.004, decay: 0.05 });
  },
  // 角がはじける音に続いて、面がフェルトに落ちる
  'card-flip': (v) => {
    noise(v, { type: 'bandpass', from: 1900, to: 5200, q: 1.1, peak: 0.24, attack: 0.012, decay: 0.05 });
    noise(v, { type: 'highpass', from: 3600, peak: 0.26, delay: 0.07, attack: 0.001, decay: 0.022 });
    tone(v, { from: 240, to: 130, peak: 0.24, delay: 0.09, decay: 0.07 });
    noise(v, { type: 'lowpass', from: 1100, peak: 0.26, delay: 0.09, decay: 0.05 });
  },
  'card-muck': (v) => {
    noise(v, { type: 'bandpass', from: 3400, to: 1300, peak: 0.2, attack: 0.05, decay: 0.28 });
  },
  'chip-land': (v) => {
    chipClick(v);
    // 当たった後の小さな跳ね返り
    chipClick(v, 0.05 + v.rng() * 0.025, 0.28);
  },
  // 複数のチップがフェルトの上を押されていく
  'chips-gather': (v) => {
    noise(v, { type: 'bandpass', from: 1100, to: 2100, peak: 0.13, attack: 0.1, decay: 0.26 });
    for (let i = 0; i < 6; i++) chipClick(v, 0.05 + i * 0.05 + v.rng() * 0.025, 0.22 + v.rng() * 0.25);
  },
  'table-knock': (v) => {
    knock(v, 0, 0.55);
    knock(v, 0.13, 0.4);
  },
};

/** 木琴のような丸い音 */
function mallet(v: Voice, frequency: number, delay: number, level: number): void {
  tone(v, { from: frequency, peak: 0.24 * level, delay, attack: 0.003, decay: 0.5 });
  tone(v, { from: frequency * 3.98, peak: 0.06 * level, delay, attack: 0.001, decay: 0.09 });
}

/** ガラスのように澄んで長く残る音 */
function crystal(v: Voice, frequency: number, delay: number, level: number, decay: number): void {
  const partials = [
    [1, 0.16, 1],
    [2.004, 0.08, 0.75],
    [3.01, 0.045, 0.5],
    [5.43, 0.02, 0.3],
  ] as const;
  for (const [ratio, peak, length] of partials) {
    tone(v, { from: frequency * ratio, peak: peak * level, delay, attack: 0.004, decay: decay * length });
  }
}

const D4 = 293.66;
const G4 = 392;
const A4 = 440;
const D5 = 587.33;
const FS5 = 739.99;
const A5 = 880;
const E6 = 1318.51;

/** Tier ごとの音量。強い役ほど段階的に大きくなるよう、測定してそろえた値 */
export const REVEAL_LEVELS: Readonly<Record<HandTier, number>> = {
  1: 1.9,
  2: 1.3,
  3: 1.4,
  4: 1.7,
  5: 0.55,
};

/**
 * 役が強いほど、音数・余韻・低音が増えていく。
 * pause は Tier 5 で低音が落ちるまでの静寂（秒）。
 */
export const REVEAL_VOICES: Readonly<Record<HandTier, (v: Voice, pause: number) => void>> = {
  1: (v) => knock(v, 0, 0.6),
  2: (v) => {
    knock(v, 0, 0.6);
    mallet(v, D4, 0.1, 0.9);
    mallet(v, A4, 0.2, 0.9);
  },
  3: (v) => {
    knock(v, 0, 0.8);
    [D4, G4, A4, D5].forEach((f, i) => mallet(v, f, 0.1 + i * 0.09, 1));
  },
  4: (v) => {
    knock(v, 0, 1);
    tone(v, { from: 98, to: 55, peak: 0.5, attack: 0.01, decay: 0.6 });
    [D4, A4, D5, FS5, A5].forEach((f, i) => crystal(v, f, 0.1 + i * 0.08, 1, 1.3));
  },
  5: (v, pause) => {
    tone(v, { from: 96, to: 34, peak: 0.85, delay: pause, attack: 0.012, decay: 1.7 });
    noise(v, { type: 'lowpass', from: 260, to: 60, peak: 0.5, delay: pause, attack: 0.004, decay: 0.35 });
    [D4, A4, D5, FS5, A5, E6].forEach((f, i) => crystal(v, f, pause + 0.05 + i * 0.022, 0.85, 2.8));
    for (const hit of chipShower(v.rng)) {
      const panner = v.ctx.createStereoPanner();
      panner.pan.value = hit.pan;
      panner.connect(v.out);
      chipClick(
        { ...v, out: panner, pitch: pitchJitter(v.rng) },
        pause + 0.35 + hit.at,
        hit.gain * gainJitter(v.rng),
      );
    }
  },
};
