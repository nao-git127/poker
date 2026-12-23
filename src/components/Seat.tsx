import { AnimatePresence, motion } from 'framer-motion';
import type { CardId, EvaluatedHand, Player } from '../engine/types';
import { noteText, plainLabel, type ActionNote } from '../game/actionText';
import { CARD_RATIO, type BubbleSide, type Point } from '../game/layout';
import { DEAL_INTERVAL, HUMAN_FLIP, SHOWDOWN_FLIP } from '../game/timing';
import { PlayingCard } from './Card';

interface SeatProps {
  readonly player: Player;
  readonly stack: number;
  readonly at: Point;
  readonly center: Point;
  readonly cardWidth: number;
  readonly plateWidth: number;
  /** 配る順番（SBの席が 0） */
  readonly dealOrder: number;
  readonly handNumber: number;
  readonly isTurn: boolean;
  readonly isWinner: boolean;
  readonly winnings: number;
  readonly note: ActionNote | undefined;
  /** ショーダウンで公開された役 */
  readonly shownHand: EvaluatedHand | undefined;
  readonly highlight: ReadonlySet<CardId>;
  readonly dimOthers: boolean;
  readonly assist: boolean;
  readonly bubbleSide: BubbleSide;
}

const BUBBLE_POSITIONS: Readonly<Record<BubbleSide, string>> = {
  below: 'top-full left-1/2 mt-1 -translate-x-1/2',
  left: 'top-1/2 right-full mr-2 -translate-y-1/2',
  right: 'top-1/2 left-full ml-2 -translate-y-1/2',
};

export function Seat(props: SeatProps) {
  const { player, stack, at, center, cardWidth, dealOrder, isTurn, isWinner, note, shownHand } = props;
  const isHuman = player.kind === 'human';
  const isFolded = player.status === 'folded';
  const faceUp = isHuman || shownHand !== undefined;
  const flip = isHuman ? HUMAN_FLIP : SHOWDOWN_FLIP;
  const cardHeight = cardWidth * CARD_RATIO;
  // 名札がカードの下端に少し重なる
  const cardsBottom = isHuman ? 26 : 16;

  return (
    <section
      className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
      style={{ left: at.x, top: at.y }}
      aria-label={`${player.name}の席`}
    >
      <div
        className="absolute left-1/2 flex -translate-x-1/2"
        style={{ bottom: `calc(100% - ${cardsBottom}px)`, gap: isHuman ? cardWidth * 0.07 : 0 }}
      >
        {player.holeCards.map((card, i) => (
          <motion.div
            key={`${props.handNumber}-${card.id}`}
            style={{ marginLeft: i > 0 && !isHuman && !faceUp ? -cardWidth * 0.45 : 0 }}
            animate={
              isFolded
                ? isHuman
                  ? { y: 14, opacity: 0.45 }
                  : { x: center.x - at.x, y: center.y - at.y + cardHeight, opacity: 0, rotate: 70 }
                : { x: 0, y: 0, opacity: 1, rotate: 0 }
            }
            transition={{ duration: 0.45, ease: [0.3, 0, 0.3, 1] }}
          >
            <PlayingCard
              card={card}
              width={cardWidth}
              faceUp={faceUp}
              from={{ x: center.x - at.x, y: center.y - at.y + cardHeight / 2 }}
              dealDelay={(dealOrder + i * 4) * DEAL_INTERVAL}
              flipDelay={flip.start + i * flip.interval}
              tilt={isHuman ? (i === 0 ? -3 : 3) : i === 0 ? -5 : 5}
              emphasis={
                props.highlight.has(card.id) ? 'in-hand' : props.dimOthers && faceUp ? 'dimmed' : 'none'
              }
            />
          </motion.div>
        ))}
      </div>

      <div
        className={`plate relative rounded-lg px-1 py-1.5 text-center transition-[opacity,outline-color] duration-300 outline-2 ${
          isTurn || isWinner ? 'outline-brass' : 'outline-transparent'
        } ${isFolded || player.status === 'out' ? 'opacity-55' : ''}`}
        style={{ width: props.plateWidth }}
      >
        <div className="flex items-center justify-center gap-1 text-xs leading-tight font-bold whitespace-nowrap">
          {player.name}
          {isTurn && !isHuman && <ThinkingDots />}
        </div>
        <div className="font-card text-base leading-tight font-semibold text-brass tabular-nums">
          {stack}
        </div>
      </div>

      <div
        className={`pointer-events-none absolute z-30 ${BUBBLE_POSITIONS[props.bubbleSide]}`}
      >
        <AnimatePresence mode="popLayout">
          {props.winnings > 0 ? (
            <Bubble key="win" tone="brass">{`+${props.winnings}`}</Bubble>
          ) : shownHand && !isHuman ? (
            <Bubble key="hand" tone="ivory">{shownHand.name}</Bubble>
          ) : isFolded ? (
            <Bubble key="fold" tone="dark">{props.assist ? '降りました' : 'フォールド'}</Bubble>
          ) : player.status === 'all-in' ? (
            <Bubble key="all-in" tone="clay">オールイン</Bubble>
          ) : note ? (
            <Bubble key={noteText(note)} tone="ivory">
              {props.assist && note.type === 'check' ? plainLabel('check') : noteText(note)}
            </Bubble>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}

const TONES = {
  ivory: 'bg-ivory text-suit-black',
  dark: 'bg-black/60 text-sage',
  clay: 'bg-[#a8322f] text-ivory',
  brass: 'bg-brass text-walnut-deep',
} as const;

function Bubble({ tone, children }: { tone: keyof typeof TONES; children: string }) {
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 480, damping: 24 }}
      className={`rounded-md px-2 py-1 text-xs leading-none font-bold whitespace-nowrap tabular-nums shadow-[0_3px_6px_rgb(0_0_0/0.45)] ${TONES[tone]}`}
    >
      {children}
    </motion.div>
  );
}

function ThinkingDots() {
  return (
    <span className="flex gap-0.5" role="img" aria-label="考え中">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-1 rounded-full bg-brass"
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.18 }}
        />
      ))}
    </span>
  );
}
