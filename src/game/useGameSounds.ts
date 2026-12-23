import { useEffect, useRef } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import type { Session } from './session';
import { deriveCues } from './soundCues';

export function useGameSounds(session: Session, enabled: boolean): void {
  const previous = useRef<Session | null>(null);

  useEffect(() => soundEngine.attach(window), []);
  useEffect(() => soundEngine.setEnabled(enabled), [enabled]);
  useEffect(() => {
    if (previous.current === session) return;
    soundEngine.play(deriveCues(previous.current, session));
    previous.current = session;
  }, [session]);
}
