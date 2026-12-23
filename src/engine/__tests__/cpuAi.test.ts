import { describe, expect, it } from 'vitest';
import { createShuffledDeck } from '../deck';
import { decideCpuAction, postflopStrength, preflopStrength } from '../cpuAi';
import {
  advanceRunout,
  applyAction,
  createGame,
  getLegalActions,
  rebuy,
  rebuyBustedCpus,
  startNextHand,
} from '../gameState';
import type { CpuStyle, GameState, PlayerAction, Table } from '../types';
import { cards, deepFreeze, seededRng, stackedDeck, totalChips } from './helpers';

/** 席3のCPUが最初に行動するハンド */
function utgHand(style: CpuStyle, hole: string): GameState {
  return createGame(stackedDeck(['2c 3d', '2d 3h', '2h 3s', hole]), {
    cpus: [
      { name: 'A', style: 'balanced' },
      { name: 'B', style: 'balanced' },
      { name: 'C', style },
    ],
  });
}

const STYLES: CpuStyle[] = ['tight', 'balanced', 'aggressive'];

describe('ハンド強度', () => {
  it('プリフロップは AA > AK スーテッド > AK オフ > 72 オフ', () => {
    const values = ['As Ah', 'As Ks', 'As Kh', '7s 2h'].map((h) => preflopStrength(cards(h)));
    expect(values).toEqual([...values].sort((a, b) => b - a));
    expect(values[0]).toBe(1);
    expect(values[3]).toBe(0);
  });

  it('ボードだけでできたペアは強い手とみなさない', () => {
    const board = cards('Ks Kd 7h');
    expect(postflopStrength(cards('3c 2d'), board, 1)).toBeLessThan(0.3);
    expect(postflopStrength(cards('Kh 2d'), board, 1)).toBeGreaterThan(0.9);
  });

  it('ドローで上がり、相手が増えると下がる', () => {
    const board = cards('Kh 7h 2c');
    const draw = postflopStrength(cards('9h 5h'), board, 1);
    expect(draw).toBeGreaterThan(postflopStrength(cards('9s 5d'), board, 1));
    expect(postflopStrength(cards('9h 5h'), board, 3)).toBeLessThan(draw);
  });
});

describe('CPU の判断', () => {
  it.each(STYLES)('%s: AA は降りず、72 オフは降りる', (style) => {
    const noBluff = () => 0.99;
    expect(['raise', 'all-in']).toContain(
      decideCpuAction(utgHand(style, 'As Ah'), noBluff).action.type,
    );
    expect(decideCpuAction(utgHand(style, '7s 2s'), noBluff).action.type).toBe('fold');
  });

  it('参加率・攻撃率は 堅実派 < バランス派 < 強気派 になる', () => {
    const stats = STYLES.map((style) => {
      const rng = seededRng(1);
      let played = 0;
      let raised = 0;
      for (let i = 0; i < 1500; i++) {
        const state = createGame(createShuffledDeck(rng), {
          cpus: [{ name: 'A', style }, { name: 'B', style }, { name: 'C', style }],
        });
        const { type } = decideCpuAction(state, rng).action;
        if (type !== 'fold') played++;
        if (type === 'raise') raised++;
      }
      return { played, raised };
    });
    expect(stats[0].played).toBeLessThan(stats[1].played);
    expect(stats[1].played).toBeLessThan(stats[2].played);
    expect(stats[0].raised).toBeLessThan(stats[1].raised);
    expect(stats[1].raised).toBeLessThan(stats[2].raised);
  });

  it('ポットオッズで判断が変わる: 同じ手でも安ければコール、高ければフォールド', () => {
    // ディーラーは席2。席3(SB)のフラッシュドローと席0(BB)の人間だけがフロップへ進む
    const deck = stackedDeck(['As Ad', '2d 3h', '2h 3s', '9h 8h'], 'Kh 4h Jc 2s 5d', 2);
    const line: PlayerAction[] = [
      { type: 'fold' }, { type: 'fold' }, { type: 'call' }, { type: 'check' },
      { type: 'check' },
    ];
    const state = line.reduce(applyAction, createGame(deck, { dealerIndex: 2 }));
    const facing = (amount: number) =>
      decideCpuAction(applyAction(state, { type: 'raise', amount }), () => 0.5).action.type;
    expect(facing(20)).not.toBe('fold');
    expect(facing(900)).toBe('fold');
  });

  it('他人の手札や山札が違っても判断は変わらない（覗き見しない）', () => {
    const state = utgHand('balanced', 'Js Ts');
    const swapped: GameState = {
      ...state,
      deck: [...state.deck].reverse(),
      players: state.players.map((p, i) =>
        i === 3 ? p : { ...p, holeCards: cards('Ac Ad') },
      ) as unknown as Table,
    };
    expect(decideCpuAction(swapped, seededRng(3))).toEqual(decideCpuAction(state, seededRng(3)));
  });

  it('人間の手番や、手番のない状態では使えない', () => {
    const state = applyAction(utgHand('tight', 'As Ah'), { type: 'call' });
    expect(() => decideCpuAction(state)).toThrow('CPUの手番ではありません');
  });
});

describe('通しプレイ', () => {
  it('CPU は常に合法手と自然な思考時間を返し、300ハンド破綻なく進む', () => {
    const rng = seededRng(2026);
    let state = createGame(createShuffledDeck(rng));
    const thinkTimes = new Set<number>();
    for (let hand = 0; hand < 300; hand++) {
      const expected = totalChips(state);
      while (!state.result) {
        const legal = getLegalActions(state);
        if (!legal) {
          state = advanceRunout(state);
        } else if (state.players[state.currentPlayerIndex!].kind === 'human') {
          state = applyAction(state, { type: legal.canCheck ? 'check' : 'call' });
        } else {
          const { action, thinkTimeMs } = decideCpuAction(deepFreeze(state), rng);
          if (legal.canCheck) expect(action.type).not.toBe('fold');
          expect(thinkTimeMs).toBeGreaterThanOrEqual(500);
          expect(thinkTimeMs).toBeLessThanOrEqual(2800);
          thinkTimes.add(thinkTimeMs);
          state = applyAction(state, action);
        }
      }
      expect(totalChips(state)).toBe(expected);
      state = rebuyBustedCpus(state);
      if (state.players[0].stack === 0) state = rebuy(state, 'human');
      state = startNextHand(state, createShuffledDeck(rng));
    }
    expect(thinkTimes.size).toBeGreaterThan(50);
  }, 60_000);
});
