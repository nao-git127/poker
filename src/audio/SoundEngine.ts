import { ROYAL_PAUSE } from '../game/timing';
import { createMixer, createNoiseBuffer, silence, type Mixer } from './mixer';
import type { FoleyName, SoundCue } from './types';
import { gainJitter, pitchJitter, type Rng } from './variation';
import { FOLEY_VOICES, REVEAL_LEVELS, REVEAL_VOICES } from './voices';

/** 解錠の操作と同時に起きた音は、再開が終わる前でも受け付ける */
const RESUME_GRACE_MS = 600;
/** 予約が描画に間に合わず、音の立ち上がりが欠けるのを防ぐ余裕（秒） */
const LEAD_TIME = 0.01;
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;

/** 渡されたコンテキストに音を書き込む部分。書き出し用のオフライン処理でも使える */
export class CuePlayer {
  readonly mixer: Mixer;
  private readonly noise: AudioBuffer;
  private readonly foley = new Map<FoleyName, AudioBuffer>();

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly rng: Rng = Math.random,
  ) {
    this.mixer = createMixer(ctx, rng);
    this.noise = createNoiseBuffer(ctx, rng);
  }

  setFoley(name: FoleyName, buffer: AudioBuffer): void {
    this.foley.set(name, buffer);
  }

  play(cue: SoundCue): void {
    const { ctx, mixer, rng } = this;
    const at = ctx.currentTime + LEAD_TIME + cue.at;
    const pitch = pitchJitter(rng);

    const level = ctx.createGain();
    const base = cue.sound === 'reveal' ? REVEAL_LEVELS[cue.tier] : 1;
    level.gain.value = base * (cue.gain ?? 1) * gainJitter(rng);
    const panner = ctx.createStereoPanner();
    panner.pan.value = cue.pan ?? 0;
    level.connect(panner).connect(cue.sound === 'reveal' ? mixer.reveal : mixer.foley);
    const voice = { ctx, out: level, noise: this.noise, at, pitch, rng };

    if (cue.sound === 'reveal') {
      if (cue.tier === 5) silence(mixer.foley, at, ROYAL_PAUSE);
      REVEAL_VOICES[cue.tier](voice, ROYAL_PAUSE);
      return;
    }
    const recording = this.foley.get(cue.sound);
    if (recording) {
      const source = ctx.createBufferSource();
      source.buffer = recording;
      source.playbackRate.value = pitch;
      source.connect(level);
      source.start(at);
      return;
    }
    FOLEY_VOICES[cue.sound](voice);
  }
}

/**
 * ゲーム全体で1つだけ使う効果音エンジン。
 * ブラウザの自動再生制限に従い、最初の操作があるまで AudioContext を作らない。
 * それより前の音はためずに捨てる（後からまとめて鳴るのを防ぐ）。
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private player: CuePlayer | null = null;
  private enabled = true;
  private resumeRequestedAt = -Infinity;
  private readonly recordings = new Map<FoleyName, string>();

  /** 操作を待ち受ける。戻り値を呼ぶと解除する */
  attach(target: Window): () => void {
    const unlock = () => this.unlock();
    const onVisibility = () => {
      if (!this.ctx) return;
      if (target.document.hidden) void this.ctx.suspend();
      else this.resume();
    };
    // 画面側のクリック処理より先に解錠し、最初の操作の音から鳴らす
    for (const type of UNLOCK_EVENTS) target.addEventListener(type, unlock, { capture: true });
    target.document.addEventListener('visibilitychange', onVisibility);
    return () => {
      for (const type of UNLOCK_EVENTS) target.removeEventListener(type, unlock, { capture: true });
      target.document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    // 鳴っている途中の余韻も含めて、すぐに消す
    if (this.ctx && this.player) {
      this.player.mixer.master.gain.setTargetAtTime(enabled ? 0.8 : 0, this.ctx.currentTime, 0.02);
    }
  }

  play(cues: readonly SoundCue[]): void {
    if (!this.enabled || !this.ctx || !this.player) return;
    const isResuming = performance.now() - this.resumeRequestedAt < RESUME_GRACE_MS;
    if (this.ctx.state !== 'running' && !isResuming) return;
    for (const cue of cues) this.player.play(cue);
  }

  /** 合成音の代わりに使う録音素材を登録する（任意）。読み込めなければ合成音のまま鳴る */
  useRecordings(urls: Partial<Record<FoleyName, string>>): void {
    for (const [name, url] of Object.entries(urls)) this.recordings.set(name as FoleyName, url);
    this.loadRecordings();
  }

  private unlock(): void {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return;
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.player = new CuePlayer(this.ctx);
      this.setEnabled(this.enabled);
      this.loadRecordings();
    }
    this.resume();
  }

  private resume(): void {
    if (!this.ctx || this.ctx.state === 'running') return;
    this.resumeRequestedAt = performance.now();
    // 操作の種類によっては拒否される。次の操作でもう一度試す
    this.ctx.resume().catch(() => {});
  }

  private loadRecordings(): void {
    const { ctx, player } = this;
    if (!ctx || !player) return;
    for (const [name, url] of this.recordings) {
      this.recordings.delete(name);
      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.arrayBuffer();
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => player.setFoley(name, buffer))
        .catch((error: unknown) => console.warn(`効果音を読み込めませんでした: ${url}`, error));
    }
  }
}

export const soundEngine = new SoundEngine();
