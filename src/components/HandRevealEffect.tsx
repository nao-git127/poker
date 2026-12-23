import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import type { HandTier } from '../engine/types';
import { DENOMINATIONS } from '../game/chips';
import { Chip } from './ChipStack';

/** 役が強いほど場が暗く沈み、勝負どころに視線が集まる。結果の文字は App 側でこれより手前に置く */
const DIM: Readonly<Record<HandTier, number>> = { 1: 0, 2: 0.15, 3: 0.3, 4: 0.45, 5: 0.65 };
/** Tier 5 は一拍おいてからチップが降る */
const SHOWER_DELAY = 0.15;
const SHOWER_COUNT = 44;

export function HandRevealEffect({ tier }: { tier: HandTier }) {
  const reduceMotion = useReducedMotion();
  const [drops] = useState(() =>
    Array.from({ length: SHOWER_COUNT }, (_, i) => ({
      color: DENOMINATIONS[i % DENOMINATIONS.length].color,
      left: Math.random() * 100,
      delay: SHOWER_DELAY + Math.random() * 1.3,
      duration: 1 + Math.random() * 0.7,
      size: 26 + Math.random() * 20,
      spin: Math.random() * 720 - 360,
    })),
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      <motion.div
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,transparent_22%,#020806_75%)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, DIM[tier], DIM[tier], 0] }}
        transition={{ duration: 2.4, times: [0, 0.12, 0.7, 1] }}
      />
      {tier === 5 &&
        !reduceMotion &&
        drops.map((drop, i) => (
          <motion.div
            key={i}
            className="absolute top-0"
            style={{ left: `${drop.left}%` }}
            initial={{ y: '-15vh', rotate: 0 }}
            animate={{ y: '110vh', rotate: drop.spin }}
            transition={{ duration: drop.duration, delay: drop.delay, ease: 'easeIn' }}
          >
            <Chip color={drop.color} size={drop.size} />
          </motion.div>
        ))}
    </div>
  );
}
