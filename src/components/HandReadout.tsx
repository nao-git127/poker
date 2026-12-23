import type { Advice } from '../game/advice';
import type { CurrentHand } from '../game/handText';

const LEVELS: Readonly<Record<Advice['level'], { bars: number; label: string }>> = {
  strong: { bars: 3, label: '強い' },
  fair: { bars: 2, label: 'まずまず' },
  weak: { bars: 1, label: '弱め' },
};

interface HandReadoutProps {
  readonly hand: CurrentHand | null;
  readonly isFolded: boolean;
  readonly assist: boolean;
  readonly advice: Advice | null;
}

/** いまの自分の役と、完成しそうな役 */
export function HandReadout({ hand, isFolded, assist, advice }: HandReadoutProps) {
  if (!hand) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center max-sm:gap-x-2">
      <p className={isFolded ? 'opacity-50' : ''}>
        <span className="mr-2 text-xs text-sage">{isFolded ? '降りた手' : 'いまの役'}</span>
        <strong className="font-display text-xl leading-tight">{hand.name}</strong>
        <span className="ml-2 text-sm text-sage">{hand.description}</span>
      </p>
      {!isFolded &&
        hand.draws.map((draw) => (
          <p
            key={draw.type}
            className="rounded-md border border-brass/50 px-2 py-0.5 text-sm text-brass"
          >
            {draw.label}
            {assist && <span className="ml-1.5 text-xs opacity-80">残り{draw.outCardIds.length}枚</span>}
          </p>
        ))}
      {assist && advice && (
        <p className="flex w-full items-center justify-center gap-2 text-[13px] leading-snug sm:text-sm">
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-sage">
            <span className="flex items-end gap-0.5" aria-hidden>
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={`w-1 rounded-sm ${n <= LEVELS[advice.level].bars ? 'bg-brass' : 'bg-ivory/20'}`}
                  style={{ height: 3 + n * 3 }}
                />
              ))}
            </span>
            <span className="sr-only sm:not-sr-only">手の強さ：</span>
            {LEVELS[advice.level].label}
          </span>
          <span className="text-left">{advice.message}</span>
        </p>
      )}
    </div>
  );
}
