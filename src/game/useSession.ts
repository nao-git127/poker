import { useEffect, useReducer } from 'react';
import type { PlayerAction } from '../engine/types';
import { createSession, newDeck, planNextStep, reduceSession, type Session } from './session';

export interface SessionControls {
  readonly session: Session;
  readonly act: (action: PlayerAction) => void;
  readonly nextHand: () => void;
}

export function useSession(): SessionControls {
  const [session, dispatch] = useReducer(reduceSession, null, () => createSession(newDeck()));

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
