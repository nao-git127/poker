import type { Rng } from './variation';

export interface Mixer {
  /** カードやチップなどの効果音 */
  readonly foley: GainNode;
  /** 役の公開音。foley を止めている間も鳴らせるよう分けている */
  readonly reveal: GainNode;
  readonly master: GainNode;
}

export function createNoiseBuffer(ctx: BaseAudioContext, rng: Rng): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1;
  return buffer;
}

/** 小さな部屋の響きを、減衰するノイズで作る */
function createRoomImpulse(ctx: BaseAudioContext, rng: Rng): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 0.9);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (rng() * 2 - 1) * (1 - i / length) ** 4;
  }
  return buffer;
}

/** 0.7 までは素通しし、それ以上はなだらかに 0.97 へ近づける。突発的なピークの音割れを防ぐ */
function createSoftClipCurve(): Float32Array<ArrayBuffer> {
  const knee = 0.7;
  const room = 0.27;
  return Float32Array.from({ length: 2049 }, (_, i) => {
    const x = (i / 1024 - 1) * SOFT_CLIP_INPUT;
    const size = Math.abs(x);
    if (size <= knee) return x;
    return Math.sign(x) * (knee + room * Math.tanh((size - knee) / room));
  });
}
/** 波形整形は ±1 までしか扱えないため、先に縮めてから渡す */
const SOFT_CLIP_INPUT = 4;

/** 効果音は1つ1つが短く小さいため、全体を持ち上げる */
const FOLEY_TRIM = 1.9;

export function createMixer(ctx: BaseAudioContext, rng: Rng): Mixer {
  const gain = (value: number): GainNode => {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  };
  const master = gain(0.8);
  // 音が重なったときに割れないよう、最後に抑える
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  const softClip = ctx.createWaveShaper();
  softClip.curve = createSoftClipCurve();
  master
    .connect(limiter)
    .connect(gain(1 / SOFT_CLIP_INPUT))
    .connect(softClip)
    .connect(ctx.destination);

  const room = ctx.createConvolver();
  room.buffer = createRoomImpulse(ctx, rng);
  room.connect(master);

  const foley = gain(1);
  const reveal = gain(1);
  foley.connect(gain(FOLEY_TRIM)).connect(master);
  reveal.connect(master);
  foley.connect(gain(0.15)).connect(room);
  reveal.connect(gain(0.3)).connect(room);
  return { foley, reveal, master };
}

/** 指定した時刻から duration 秒のあいだ、効果音のバスを無音にする */
export function silence(bus: GainNode, at: number, duration: number): void {
  const edge = 0.006;
  bus.gain.cancelScheduledValues(at);
  bus.gain.setValueAtTime(1, at);
  bus.gain.linearRampToValueAtTime(0, at + edge);
  bus.gain.setValueAtTime(0, at + duration - edge);
  bus.gain.linearRampToValueAtTime(1, at + duration);
}
