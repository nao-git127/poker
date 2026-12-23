import { useEffect, useRef } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import type { Session } from './session';
import { deriveCues } from './soundCues';

/** 最初の操作で音を鳴らせるようにする。画面が変わっても効くよう、一番外側で使う */
export function useSoundUnlock(): void {
  useEffect(() => soundEngine.attach(window), []);
}

export function useGameSounds(session: Session, enabled: boolean): void {
  const previous = useRef<Session | null>(null);

  useEffect(() => soundEngine.setEnabled(enabled), [enabled]);
  useEffect(() => {
    if (previous.current === session) return;
    soundEngine.play(deriveCues(previous.current, session));
    previous.current = session;
  }, [session]);
}
