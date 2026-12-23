import { describe, expect, it } from 'vitest';
import { seededRng } from '../../engine/__tests__/helpers';
import { createShuffledDeck } from '../../engine/deck';
import { getLegalActions } from '../../engine/gameState';
import type { GameState } from '../../engine/types';
import { describeSave, parseGame, resumeSession, serializeGame } from '../savedGame';
import { createSession, getTableChips, planNextStep, reduceSession, type Session } from '../session';

const start = () => createSession(createShuffledDeck(seededRng(3)));

/** 人間はチェックかコールだけで、1つ先の出来事まで進める */
function advance(s: Session, rng = seededRng(1)): Session {
  const step = planNextStep(s, rng);
  if (step) return reduceSession(s, step.event);
  if (s.game.result) {
    return reduceSession(s, { type: 'next-hand', deck: createShuffledDeck(rng) });
  }
  const type = getLegalActions(s.game)!.canCheck ? 'check' : 'call';
  return reduceSession(s, { type: 'act', seat: 0, action: { type } });
}

describe('途中経過の保存', () => {
  it('どの時点で保存しても、読み込むと同じ状態に戻り、止まらずに続けられる', () => {
    const rng = seededRng(8);
    let s = start();
    const phases = new Set<string>();
    for (let i = 0; i < 400; i++) {
      phases.add(s.game.phase);
      const loaded = parseGame(serializeGame(s.game));
      expect(loaded).toEqual(s.game);
      expect(advance(resumeSession(loaded!))).toBeDefined();
      s = advance(s, rng);
    }
    expect(phases.size).toBe(5);
  });

  it('終わったハンドは精算後から再開し、チップを二重に払わない', () => {
    let s = start();
    while (!s.game.result) s = advance(s);
    const resumed = resumeSession(parseGame(serializeGame(s.game))!);
    expect(planNextStep(resumed)).toBeNull();
    expect(getTableChips(resumed).stacks).toEqual(s.game.players.map((p) => p.stack));
    expect(describeSave(s.game)).toEqual({ hand: 1, chips: s.game.players[0].stack });
  });

  it('壊れたデータや古い形式は読み込まない', () => {
    const { game } = start();
    const broken = (patch: object) => serializeGame({ ...game, ...patch } as GameState);
    const cases = [
      null,
      '',
      '{"version":1',
      'null',
      '{"version":1}',
      JSON.stringify({ version: 0, game }),
      broken({ players: game.players.slice(1) }),
      broken({ deck: game.deck.slice(1) }),
      broken({ deck: [game.deck[1], ...game.deck.slice(1)] }),
      broken({ deck: [{ id: 'Zz' }, ...game.deck.slice(1)] }),
      broken({ phase: 'showdown' }),
      broken({ currentPlayerIndex: 9 }),
      broken({ currentBet: null }),
      broken({ players: game.players.map((p) => ({ ...p, stack: -5 })) }),
    ];
    for (const text of cases) expect(parseGame(text)).toBeNull();
  });
});
