import { motion } from 'framer-motion';
import type { ResultSummary } from '../game/resultText';

interface ResultPanelProps {
  readonly summary: ResultSummary;
  readonly canContinue: boolean;
  /** 自分のチップがなくなった場合の補充額 */
  readonly rebuyAmount: number | null;
  readonly onNext: () => void;
}

export function ResultPanel({ summary, canContinue, rebuyAmount, onNext }: ResultPanelProps) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 pb-2.5 text-center">
      <motion.div
        role="status"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      >
        <p className={`font-display text-2xl ${summary.humanWon ? 'text-brass' : ''}`}>
          {summary.headline}
        </p>
        {summary.lines.map((line) => (
          <p key={line} className="text-sm text-sage">
            {line}
          </p>
        ))}
      </motion.div>
      <button
        type="button"
        onClick={onNext}
        disabled={!canContinue}
        className="key key-ivory min-h-12 w-full max-w-xs rounded-xl px-4 font-bold transition-opacity disabled:opacity-40"
      >
        {rebuyAmount === null ? '次のハンドへ' : `${rebuyAmount} を補充して続ける`}
      </button>
    </div>
  );
}
