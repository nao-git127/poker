import { motion } from 'framer-motion';
import { rankLabel } from '../engine/deck';
import type { Card } from '../engine/types';
import { CARD_RATIO, type Point } from '../game/layout';
import { SuitIcon, suitColor, suitName } from './Suit';

/** 文字だけの小さなカード。役一覧などに使う */
export function MiniCard({ card }: { card: Card }) {
  return (
    <span
      className={`card-face inline-flex h-8 w-6 flex-col items-center justify-center rounded-[3px] font-card text-[13px] leading-none font-bold ${suitColor(card.suit)}`}
      aria-label={`${suitName(card.suit)}の${rankLabel(card.rank)}`}
      role="img"
    >
      {rankLabel(card.rank)}
      <SuitIcon suit={card.suit} className="mt-0.5 size-2.5" />
    </span>
  );
}

function CardFace({ card }: { card: Card }) {
  const isCourt = card.rank >= 11 && card.rank <= 13;
  return (
    <div className={`card-face absolute inset-0 rounded-[0.09em] ${suitColor(card.suit)}`}>
      <div className="absolute top-[0.07em] left-[0.08em] flex w-[0.36em] flex-col items-center">
        <span
          className={`font-card font-bold ${card.rank === 10 ? 'tracking-[-0.08em]' : ''}`}
          style={{ fontSize: '0.38em', lineHeight: 0.95 }}
        >
          {rankLabel(card.rank)}
        </span>
        <SuitIcon suit={card.suit} className="mt-[0.02em] size-[0.22em]" />
      </div>
      {isCourt ? (
        <div className="absolute right-[0.09em] bottom-[0.09em] flex h-[0.8em] w-[0.46em] items-center justify-center border border-current/45 outline outline-offset-[-0.05em] outline-current/20">
          <SuitIcon suit={card.suit} className="absolute size-[0.42em] opacity-15" />
          <span className="font-card font-bold" style={{ fontSize: '0.36em', lineHeight: 1 }}>
            {rankLabel(card.rank)}
          </span>
        </div>
      ) : (
        <SuitIcon
          suit={card.suit}
          className="absolute right-[0.1em] bottom-[0.12em] size-[0.5em]"
        />
      )}
    </div>
  );
}

interface PlayingCardProps {
  readonly card: Card;
  readonly width: number;
  readonly faceUp: boolean;
  /** 配られてくる元の位置（置き場所からの相対） */
  readonly from: Point;
  readonly dealDelay?: number;
  readonly flipDelay?: number;
  readonly tilt?: number;
  /** none=通常, in-hand=役を構成, dimmed=役に入っていない */
  readonly emphasis?: 'none' | 'in-hand' | 'dimmed';
}

/** 1枚のカード。滑り込んで置かれ、中心軸で立体的にめくれる */
export function PlayingCard({
  card,
  width,
  faceUp,
  from,
  dealDelay = 0,
  flipDelay = 0,
  tilt = 0,
  emphasis = 'none',
}: PlayingCardProps) {
  const label = faceUp ? `${suitName(card.suit)}の${rankLabel(card.rank)}` : '伏せたカード';
  return (
    <motion.div
      role="img"
      aria-label={emphasis === 'in-hand' && faceUp ? `${label}（役の一部）` : label}
      className="relative shrink-0"
      // 寸法はすべて em。1em = カードの幅
      style={{ width, height: width * CARD_RATIO, fontSize: width, perspective: width * 7 }}
      initial={{ x: from.x, y: from.y, rotate: tilt - 50, opacity: 0 }}
      animate={{ x: 0, y: 0, rotate: tilt, opacity: 1 }}
      transition={{
        type: 'spring',
        stiffness: 210,
        damping: 25,
        delay: dealDelay,
        opacity: { duration: 0.08, delay: dealDelay },
      }}
    >
      <motion.div
        className="size-full"
        animate={{ y: emphasis === 'in-hand' ? -width * 0.1 : 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      >
        <motion.div
          className="card-shadow relative size-full rounded-[0.09em] transform-3d"
          initial={{ rotateY: 180 }}
          animate={{ rotateY: faceUp ? 0 : 180 }}
          transition={{ type: 'spring', stiffness: 130, damping: 16, delay: faceUp ? flipDelay : 0 }}
          whileHover={faceUp ? { rotateX: 10, rotateY: -12, transition: { duration: 0.2 } } : undefined}
        >
          <div className="absolute inset-0 backface-hidden">
            <CardFace card={card} />
            <div
              className={`absolute inset-0 rounded-[0.09em] transition-all duration-300 ${
                emphasis === 'in-hand'
                  ? 'shadow-[0_0_0_0.04em_var(--color-brass)]'
                  : emphasis === 'dimmed'
                    ? 'bg-felt-deep/50'
                    : ''
              }`}
            />
          </div>
          <div className="card-back absolute inset-0 rotate-y-180 rounded-[0.09em] backface-hidden" />
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
