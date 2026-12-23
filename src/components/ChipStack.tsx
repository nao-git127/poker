import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { amountToColumns, type ChipColor } from '../game/chips';
import type { Point } from '../game/layout';

/** [面, 側面, 縁の模様] */
const COLORS: Readonly<Record<ChipColor, readonly [string, string, string]>> = {
  white: ['#ece6da', '#b9b1a0', '#3d5a80'],
  red: ['#ab3431', '#74201f', '#f3ece0'],
  blue: ['#2f5a8c', '#1c395c', '#f3ece0'],
  black: ['#2b2c2f', '#131416', '#e9dfcb'],
  gold: ['#c6993f', '#87631f', '#3a2614'],
};

/** 斜め上から見たクレイチップ1枚 */
export function Chip({ color, size }: { color: ChipColor; size: number }) {
  const [top, side, stripe] = COLORS[color];
  return (
    <svg width={size} height={size * 0.66} viewBox="0 0 40 26.4" className="block" aria-hidden>
      <path d="M1 11.500v4.500c0 5.500 8.500 10 19 10s19-4.500 19-10v-4.500Z" fill={side} />
      <path
        d="M6 18.600v4.600M20 21.500v4.500M34 18.600v4.600"
        stroke={stripe}
        strokeWidth="5"
        opacity=".85"
      />
      <ellipse cx="20" cy="11.500" rx="19" ry="10.500" fill={top} />
      <ellipse
        cx="20"
        cy="11.500"
        rx="16.300"
        ry="8.800"
        fill="none"
        stroke={stripe}
        strokeWidth="4.400"
        strokeDasharray="6.500 6.900"
      />
      <ellipse cx="20" cy="11.500" rx="12.500" ry="6.600" fill={top} stroke={side} strokeWidth=".9" />
      <path d="M3 8.500C6 3.800 12.500 1.500 20 1.500" fill="none" stroke="#fff" opacity=".28" />
    </svg>
  );
}

const MAX_PER_COLUMN = 8;

/** 額面ごとに積み上げたチップ */
export function ChipStack({ amount, size }: { amount: number; size: number }) {
  const step = size * 0.13;
  return (
    <div className="flex items-end justify-center" style={{ gap: size * 0.06 }}>
      {amountToColumns(amount).map(({ color, count }) => {
        const shown = Math.min(count, MAX_PER_COLUMN);
        return (
          <div
            key={color}
            className="relative drop-shadow-[0_3px_3px_rgb(0_0_0/0.5)]"
            style={{ width: size, height: size * 0.66 + (shown - 1) * step }}
          >
            {Array.from({ length: shown }, (_, i) => (
              <div
                key={i}
                className="absolute"
                // 手で積んだように、1枚ごとにわずかにずらす
                style={{ bottom: i * step, left: ((i * 7) % 3) - 1 }}
              >
                <Chip color={color} size={size} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function AmountTag({ amount }: { amount: number }) {
  return (
    <span className="rounded-full bg-black/45 px-2 py-0.5 text-xs leading-none font-bold text-ivory tabular-nums">
      {amount}
    </span>
  );
}

const TOSS_SECONDS = 0.5;
/** 続けて投げるチップの間隔。CLAUDE.md の着地音のずれ（25〜60ms）と同じ範囲にそろえる */
const TOSS_STAGGER = 0.045;
const MAX_TOSSED = 7;

interface BetSpotProps {
  readonly amount: number;
  readonly size: number;
  readonly at: Point;
  /** 投げ手の位置 */
  readonly from: Point;
  readonly pot: Point;
}

/** 席の前のベット置き場。増えた分だけチップが放物線を描いて飛んでくる */
export function BetSpot({ amount, size, at, from, pot }: BetSpotProps) {
  const [landed, setLanded] = useState(0);
  const tossed = amount - landed;
  const chips = amountToColumns(Math.max(0, tossed))
    .flatMap(({ color, count }) => Array.from({ length: count }, () => color))
    .slice(0, MAX_TOSSED);

  useEffect(() => {
    if (tossed === 0) return;
    const delay = tossed > 0 ? (TOSS_SECONDS + chips.length * TOSS_STAGGER) * 1000 : 0;
    const timer = setTimeout(() => setLanded(amount), delay);
    return () => clearTimeout(timer);
  }, [amount, tossed, chips.length]);

  const dx = from.x - at.x;
  const dy = from.y - at.y;
  const resting = Math.min(landed, amount);

  return (
    <div className="pointer-events-none absolute z-20" style={{ left: at.x, top: at.y }}>
      <AnimatePresence>
        {resting > 0 && (
          <motion.div
            key="stack"
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
            exit={{ left: pot.x - at.x, top: pot.y - at.y, opacity: 0 }}
            transition={{ duration: 0.42, ease: [0.4, 0, 0.2, 1], opacity: { delay: 0.3, duration: 0.12 } }}
            style={{ left: 0, top: 0 }}
          >
            <ChipStack amount={resting} size={size} />
            <AmountTag amount={resting} />
          </motion.div>
        )}
      </AnimatePresence>
      {chips.map((color, i) => (
        <motion.div
          key={`${amount}-${i}`}
          className="absolute"
          style={{ left: -size / 2 + ((i * 5) % 7) - 3, top: -size / 2 - i * 2 }}
          initial={{ x: dx, y: dy, opacity: 0 }}
          animate={{
            x: [dx, dx / 2, 0],
            y: [dy, Math.min(dy, 0) - size * 1.8, 0],
            rotate: [-140 + i * 25, 0],
            opacity: [1, 1, 1],
          }}
          transition={{
            duration: TOSS_SECONDS,
            delay: i * TOSS_STAGGER,
            x: { duration: TOSS_SECONDS, delay: i * TOSS_STAGGER, ease: 'linear' },
            y: { duration: TOSS_SECONDS, delay: i * TOSS_STAGGER, ease: ['easeOut', 'easeIn'] },
          }}
        >
          <Chip color={color} size={size} />
        </motion.div>
      ))}
    </div>
  );
}
