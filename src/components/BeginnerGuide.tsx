import { motion } from 'framer-motion';
import { cardFromId } from '../engine/deck';
import type { HandCategory } from '../engine/types';
import { HAND_GUIDE } from '../game/handText';
import { MiniCard } from './Card';

interface BeginnerGuideProps {
  readonly current: HandCategory | null;
  readonly onClose: () => void;
}

/** 折りたためる役の一覧。広い画面では右側、狭い画面では下から出る */
export function BeginnerGuide({ current, onClose }: BeginnerGuideProps) {
  return (
    <motion.aside
      id="hand-guide"
      aria-label="役の一覧"
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 40, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className="plate fixed inset-x-2 bottom-2 z-50 flex max-h-[72dvh] flex-col rounded-2xl p-4 lg:inset-x-auto lg:top-16 lg:right-3 lg:max-h-none lg:w-80"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg">
          役の一覧 <span className="font-sans text-xs text-sage">上ほど強い</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-9 rounded-md px-2 text-sm text-sage hover:text-ivory"
        >
          閉じる
        </button>
      </div>
      <ol className="-mr-2 flex-1 overflow-y-auto pr-2">
        {HAND_GUIDE.map((entry) => {
          const isCurrent = entry.category === current;
          return (
            <li
              key={entry.category}
              aria-current={isCurrent || undefined}
              className={`flex items-center justify-between gap-2 border-t border-ivory/10 px-1.5 py-1.5 ${isCurrent ? 'rounded-md bg-brass/20' : ''}`}
            >
              <div>
                <p className={`text-sm leading-snug font-bold ${isCurrent ? 'text-brass' : ''}`}>
                  {entry.name}
                </p>
                <p className="text-xs leading-snug text-[#c9b8a6]">{entry.description}</p>
              </div>
              <div className="flex shrink-0 gap-0.5">
                {entry.example.map((id) => (
                  <MiniCard key={id} card={cardFromId(id)} />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </motion.aside>
  );
}
