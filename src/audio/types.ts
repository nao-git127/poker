import type { HandTier } from '../engine/types';

/** 単発の効果音。録音素材（Foley）で差し替えられる */
export type FoleyName =
  | 'card-slide'
  | 'card-flip'
  | 'card-muck'
  | 'chip-land'
  | 'chips-gather'
  | 'table-knock';

interface CueBase {
  /** 今から何秒後に鳴らすか */
  readonly at: number;
  /** 左右の位置（-1=左, 1=右） */
  readonly pan?: number;
  /** 音量の倍率 */
  readonly gain?: number;
}

export type SoundCue =
  | (CueBase & { readonly sound: FoleyName })
  | (CueBase & { readonly sound: 'reveal'; readonly tier: HandTier });
