import { AnimatePresence, motion } from 'framer-motion';
import { useLayoutEffect, useRef, useState } from 'react';
import type { CardId } from '../engine/types';
import { describeCurrentHand } from '../game/handText';
import { CARD_RATIO, computeLayout } from '../game/layout';
import { getTableChips, visibleGame, type Session } from '../game/session';
import { BOARD_DEAL_INTERVAL, BOARD_FLIP, dealOrder, PAYOUT_DURATION } from '../game/timing';
import { PlayingCard } from './Card';
import { AmountTag, BetSpot, ChipStack } from './ChipStack';
import { Seat } from './Seat';

/** 目立たせる5枚。結果が出たら勝者の役、それまでは自分の役 */
function getHighlight(session: Session): ReadonlySet<CardId> {
  const game = visibleGame(session);
  if (game.result && session.resultStage !== 'bets') {
    const winnerId = game.result.pots[0].winnerIds[0];
    return new Set(game.result.hands[winnerId]?.cardIds);
  }
  const human = game.players[0];
  if (game.board.length < 3 || human.status === 'folded') return new Set();
  return new Set(describeCurrentHand(human.holeCards, game.board)?.cardIds);
}

export function Table({ session, assist }: { session: Session; assist: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="rail relative size-full rounded-[min(22vh,9rem)] p-2.5 sm:p-4">
      <div ref={ref} className="felt relative size-full rounded-[min(20vh,8.2rem)]">
        <div className="felt-line pointer-events-none absolute inset-[5%] rounded-[min(17vh,7rem)]" />
        {size && <TableContents session={session} assist={assist} {...size} />}
      </div>
    </div>
  );
}

function TableContents({
  session,
  assist,
  width,
  height,
}: {
  session: Session;
  assist: boolean;
  width: number;
  height: number;
}) {
  const game = visibleGame(session);
  const layout = computeLayout(width, height);
  const chips = getTableChips(session);
  const { result } = game;
  const isRevealed = result !== null && session.resultStage !== 'bets';
  const isPaid = isRevealed && session.resultStage === 'paid';
  const highlight = getHighlight(session);
  const dimOthers = isRevealed && highlight.size > 0;
  const chipSize = Math.max(22, layout.boardCardWidth * 0.46);
  const winnings = isPaid ? result.payouts : {};
  const cardStep = layout.boardCardWidth + layout.gap;
  const button = layout.seats[game.dealerIndex].button;

  return (
    <>
      <div
        className="absolute"
        style={{
          left: layout.board.x - cardStep * 2.5 + layout.gap / 2,
          top: layout.board.y - (layout.boardCardWidth * CARD_RATIO) / 2,
        }}
        role="group"
        aria-label="共通カード"
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const card = game.board[i];
          return (
            <div key={i} className="absolute" style={{ left: i * cardStep }}>
              <div
                className="absolute rounded-md border border-dashed border-ivory/12"
                style={{ width: layout.boardCardWidth, height: layout.boardCardWidth * CARD_RATIO }}
              />
              {card && (
                <PlayingCard
                  key={`${game.handNumber}-${card.id}`}
                  card={card}
                  width={layout.boardCardWidth}
                  faceUp
                  from={{ x: (2 - i) * cardStep, y: -height * 0.3 }}
                  dealDelay={i < 3 ? i * BOARD_DEAL_INTERVAL : 0}
                  flipDelay={BOARD_FLIP.start + (i < 3 ? i * BOARD_FLIP.interval : 0)}
                  emphasis={highlight.has(card.id) ? 'in-hand' : dimOthers ? 'dimmed' : 'none'}
                />
              )}
            </div>
          );
        })}
      </div>

      <div
        className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2"
        style={{ left: layout.pot.x, top: layout.pot.y }}
      >
        {chips.pot > 0 && (
          <>
            <ChipStack amount={chips.pot} size={chipSize} />
            <span className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap text-sage">
              ポット <AmountTag amount={chips.pot} />
            </span>
          </>
        )}
      </div>

      <AnimatePresence>
        {isPaid &&
          game.players.map((p, i) =>
            result.payouts[p.id] ? (
              <motion.div
                key={`${game.handNumber}-${p.id}`}
                className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
                initial={{ left: layout.pot.x, top: layout.pot.y, opacity: 1 }}
                animate={{ left: layout.seats[i].plate.x, top: layout.seats[i].plate.y, opacity: 0 }}
                transition={{
                  duration: PAYOUT_DURATION,
                  ease: [0.5, 0, 0.2, 1],
                  opacity: { delay: PAYOUT_DURATION * 0.8, duration: 0.2 },
                }}
              >
                <ChipStack amount={result.payouts[p.id]} size={chipSize} />
              </motion.div>
            ) : null,
          )}
      </AnimatePresence>

      <motion.div
        className="absolute z-10 grid size-6 place-items-center rounded-full bg-ivory font-card text-xs font-bold text-suit-black shadow-[inset_0_0_0_1.5px_#b9ad97,0_3px_4px_rgb(0_0_0/0.5)]"
        style={{ marginLeft: -12, marginTop: -12 }}
        initial={false}
        animate={{ left: button.x, top: button.y }}
        transition={{ type: 'spring', stiffness: 120, damping: 18 }}
        role="img"
        aria-label={`ディーラーは${game.players[game.dealerIndex].name}`}
      >
        D
      </motion.div>

      {game.players.map((player, i) => (
        <Seat
          key={player.id}
          player={player}
          stack={chips.stacks[i]}
          at={layout.seats[i].plate}
          center={layout.board}
          cardWidth={i === 0 ? layout.humanCardWidth : layout.cpuCardWidth}
          plateWidth={layout.plateWidth}
          dealOrder={dealOrder(i, game.dealerIndex)}
          handNumber={game.handNumber}
          isTurn={game.currentPlayerIndex === i}
          isWinner={isRevealed && Boolean(result.payouts[player.id])}
          winnings={winnings[player.id] ?? 0}
          note={session.notes[player.id]}
          shownHand={isRevealed ? result.hands[player.id] : undefined}
          highlight={highlight}
          dimOthers={dimOthers}
          assist={assist}
          bubbleSide={layout.seats[i].bubbleSide}
        />
      ))}

      {layout.seats.map((seat, i) => (
        <BetSpot
          key={game.players[i].id}
          amount={chips.bets[i]}
          size={chipSize}
          at={seat.bet}
          from={seat.plate}
          pot={layout.pot}
        />
      ))}
    </>
  );
}
