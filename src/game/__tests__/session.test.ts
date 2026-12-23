import { describe, expect, it } from 'vitest';
import { cards, deepFreeze, seededRng, stackedDeck } from '../../engine/__tests__/helpers';
import { createShuffledDeck } from '../../engine/deck';
import { getLegalActions } from '../../engine/gameState';
import type { PlayerAction } from '../../engine/types';
import { nearestStep, noteText, raiseSteps } from '../actionText';
import { getAdvice } from '../advice';
import { amountToColumns, DENOMINATIONS } from '../chips';
import { describeCurrentHand, HAND_GUIDE } from '../handText';
import { evaluateHand } from '../../engine/evaluator';
import { summarizeResult } from '../resultText';
import {
  createSession,
  getTableChips,
  planNextStep,
  reduceSession,
  visibleGame,
  type Session,
} from '../session';

const call: PlayerAction = { type: 'call' };
const check: PlayerAction = { type: 'check' };
const act = (s: Session, ...actions: PlayerAction[]): Session =>
  actions.reduce(
    (cur, action) =>
      deepFreeze(reduceSession(cur, { type: 'act', seat: cur.game.currentPlayerIndex!, action })),
    s,
  );
const HANDS = ['Ah Kd', 'As Qd', '5c 4c', '8s 6s'];
const BOARD = 'Ac 7d 9h Js 3d';
const start = () => createSession(stackedDeck(HANDS, BOARD));

describe('進行の見せ方', () => {
  it('ストリートが変わる前に、最後のベットを見せる間をおく', () => {
    const s = act(start(), call, call, call, check);
    expect(s.game.phase).toBe('flop');
    expect(visibleGame(s)).toMatchObject({ phase: 'preflop', board: [], currentPlayerIndex: null });
    expect(getTableChips(s)).toMatchObject({ bets: [20, 20, 20, 20], pot: 0 });

    const released = reduceSession(s, { type: 'release' });
    expect(visibleGame(released).board).toHaveLength(3);
    expect(getTableChips(released)).toMatchObject({ bets: [0, 0, 0, 0], pot: 80 });
  });

  it('手番でない席からの操作は無視する（二重クリック対策）', () => {
    const s = act(start(), call);
    expect(reduceSession(s, { type: 'act', seat: 3, action: call })).toBe(s);
  });

  it('演出が終わるまで、勝者の手元に獲得分を足さない', () => {
    const fold: PlayerAction = { type: 'fold' };
    let s = act(start(), fold, fold, fold);
    expect(getTableChips(s).stacks).toEqual([1000, 990, 990, 1000]);
    s = reduceSession(s, { type: 'result-stage', stage: 'paid' });
    expect(getTableChips(s)).toEqual({ stacks: [1000, 990, 1010, 1000], bets: [0, 0, 0, 0], pot: 0 });
  });

  it('自動進行だけで200ハンド通しても、見えているチップの総額が常に一致する', () => {
    const rng = seededRng(5);
    let s = createSession(createShuffledDeck(rng));
    let total = 4000;
    for (let hand = 0; hand < 200; hand++) {
      for (let i = 0; ; i++) {
        if (i > 300) throw new Error('進行が止まりました');
        const { stacks, bets, pot } = getTableChips(s);
        expect([...stacks, ...bets, pot].reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.min(...stacks, ...bets, pot)).toBeGreaterThanOrEqual(0);
        const step = planNextStep(s, rng);
        if (step) s = reduceSession(s, step.event);
        else if (s.game.result) break;
        else s = act(s, getLegalActions(s.game)!.canCheck ? check : call);
      }
      total += 1000 * s.game.players.filter((p) => p.stack === 0).length;
      s = reduceSession(s, { type: 'next-hand', deck: createShuffledDeck(rng) });
    }
  }, 30_000);
});

describe('表示文言', () => {
  it('アクションを日本語にする', () => {
    let s = act(start(), { type: 'raise', amount: 60 });
    expect(noteText(s.notes.cpu3)).toBe('レイズ 60');
    s = act(s, { type: 'all-in' });
    expect(noteText(s.notes.human)).toBe('オールイン 1000');
    const flop = reduceSession(act(start(), call, call, call, check), { type: 'release' });
    expect(noteText(act(flop, { type: 'raise', amount: 40 }).notes.cpu1)).toBe('ベット 40');
  });

  it('ボードが出る前も現在の役を答える', () => {
    expect(describeCurrentHand(cards('8h 8d'), [])).toMatchObject({ name: 'ワンペア' });
    expect(describeCurrentHand(cards('4h Kd'), [])?.description).toContain('K');
    expect(describeCurrentHand(cards('Ah 7h'), cards('Kh 2h 9c'))?.draws[0].label).toBe(
      'フラッシュまであと1枚（♥）',
    );
  });

  it('役一覧の見本が、実際にその役と判定され、強い順に並ぶ', () => {
    const hands = HAND_GUIDE.map((e) => evaluateHand(cards(e.example.join(' '))));
    expect(hands.map((h) => [h.category, h.name])).toEqual(HAND_GUIDE.map((e) => [e.category, e.name]));
    expect(hands.map((h) => h.score)).toEqual(hands.map((h) => h.score).sort((a, b) => b - a));
  });

  it('結果をまとめる', () => {
    let s = act(start(), call, call, call, check);
    for (let i = 0; i < 3; i++) s = act(reduceSession(s, { type: 'release' }), check, check, check, check);
    expect(summarizeResult(s.game)).toEqual({
      headline: 'あなたの勝ち！',
      lines: ['ワンペアで 80 を獲得'],
      humanWon: true,
      tier: 1,
    });
  });

  it('アドバイスは強い手で攻め、高すぎるコールで降りどきを示す', () => {
    const facing = (hole: string, amount: number) =>
      getAdvice(
        act(createSession(stackedDeck([hole, '2d 3h', '2h 3s', '9c 9s'])), { type: 'raise', amount }).game,
      );
    expect(facing('As Ah', 60)).toMatchObject({ level: 'strong' });
    expect(facing('7c 2s', 60)?.message).toContain('降りどき');
    expect(facing('Kc Js', 40)?.message).toContain('合わせて');
  });
});

describe('チップとレイズ額', () => {
  it('換算したチップの合計が元の金額と一致する', () => {
    for (const amount of [1, 20, 43, 85, 640, 1999]) {
      const sum = amountToColumns(amount).reduce(
        (acc, c) => acc + c.count * DENOMINATIONS.find((d) => d.color === c.color)!.value,
        0,
      );
      expect(sum).toBe(amount);
    }
  });

  it('レイズ額の候補は最小額と全額を含み、すべて合法', () => {
    const legal = { ...getLegalActions(start().game)!, minRaiseTo: 53, maxRaiseTo: 97 };
    const steps = raiseSteps(legal, 10);
    expect(steps).toEqual([53, 60, 70, 80, 90, 97]);
    expect(steps[nearestStep(steps, 82)]).toBe(80);
    expect(raiseSteps({ ...legal, maxRaiseTo: 53 }, 10)).toEqual([53]);
  });
});
