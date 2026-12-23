import { useEffect, useReducer } from 'react';
import type { GameState, PlayerAction } from '../engine/types';
import { resumeSession, saveGame } from './savedGame';
import { createSession, newDeck, planNextStep, reduceSession, type Session } from './session';

export interface SessionControls {
  readonly session: Session;
  readonly act: (action: PlayerAction) => void;
  readonly nextHand: () => void;
}

/** saved を渡すとその続きから、null なら新しいゲームを始める。進行は自動で保存する */
export function useSession(saved: GameState | null): SessionControls {
  const [session, dispatch] = useReducer(reduceSession, saved, (game) =>
    game ? resumeSession(game) : createSession(newDeck()),
  );
  const { game } = session;

  useEffect(() => saveGame(game), [game]);

  useEffect(() => {
    const step = planNextStep(session);
    if (!step) return;
    const timer = setTimeout(() => dispatch(step.event), step.delayMs);
    return () => clearTimeout(timer);
  }, [session]);

  return {
    session,
    act: (action) => dispatch({ type: 'act', seat: 0, action }),
    nextHand: () => dispatch({ type: 'next-hand', deck: newDeck() }),
  };
}
