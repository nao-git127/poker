import { describe, expect, it } from 'vitest';
import { createDeck, createShuffledDeck } from '../deck';
import {
  advanceRunout,
  applyAction,
  calculatePots,
  createGame,
  getLegalActions,
  getTotalPot,
  isRunout,
  rebuy,
  rebuyBustedCpus,
  startNextHand,
} from '../gameState';
import type { GameState, PlayerAction } from '../types';
import { deepFreeze, seededRng, stackedDeck, stacksOf, totalChips, withStacks } from './helpers';

const fold: PlayerAction = { type: 'fold' };
const check: PlayerAction = { type: 'check' };
const call: PlayerAction = { type: 'call' };
const allIn: PlayerAction = { type: 'all-in' };
const raise = (amount: number): PlayerAction => ({ type: 'raise', amount });

/** 各段階を凍結しながら進め、イミュータブルであることも同時に確かめる */
const play = (state: GameState, ...actions: PlayerAction[]): GameState =>
  actions.reduce((s, action) => deepFreeze(applyAction(s, action)), deepFreeze(state));

const runOut = (state: GameState): GameState =>
  isRunout(state) ? runOut(deepFreeze(advanceRunout(state))) : state;

/** 全員フォールドでハンドを終える */
const finishByFolds = (state: GameState): GameState =>
  state.result ? state : finishByFolds(play(state, fold));

const newGame = () => createGame(createDeck());

/** 指定したチップ量・手札・ボードで、席0がディーラーのハンドを始める */
function handWith(stacks: number[], hands: string[], board: string): GameState {
  const finished = finishByFolds(createGame(createDeck(), { dealerIndex: 3 }));
  return startNextHand(withStacks(finished, stacks), stackedDeck(hands, board));
}

const DRY_BOARD = '2c 7d 9h Js 3c';

describe('ハンドの開始', () => {
  it('人間1名＋CPU3名に2枚ずつ配り、SB/BB を強制ベットする', () => {
    const state = newGame();
    expect(state.players.map((p) => p.kind)).toEqual(['human', 'cpu', 'cpu', 'cpu']);
    expect(state.players.every((p) => p.holeCards.length === 2)).toBe(true);
    expect(state).toMatchObject({
      phase: 'preflop', dealerIndex: 0, smallBlindIndex: 1, bigBlindIndex: 2,
      currentPlayerIndex: 3, currentBet: 20,
    });
    expect(stacksOf(state)).toEqual([1000, 990, 980, 1000]);
    expect(getTotalPot(state)).toBe(30);
  });

  it('次のハンドでディーラーボタンとブラインドが1席ずつ動く', () => {
    let state = newGame();
    const seen: number[][] = [];
    for (let i = 0; i < 5; i++) {
      seen.push([state.dealerIndex, state.smallBlindIndex, state.bigBlindIndex]);
      state = startNextHand(finishByFolds(state), createDeck());
    }
    expect(seen).toEqual([[0, 1, 2], [1, 2, 3], [2, 3, 0], [3, 0, 1], [0, 1, 2]]);
    expect(state.handNumber).toBe(6);
  });

  it('進行中は次のハンドを始められず、不正な山札も拒否する', () => {
    expect(() => startNextHand(newGame(), createDeck())).toThrow();
    expect(() => createGame(createDeck().slice(1))).toThrow('52枚');
  });
});

describe('ベッティングラウンドの進行', () => {
  it('全員コールでも BB にオプションがあり、チェックでフロップへ進む', () => {
    const limped = play(newGame(), call, call, call);
    expect(limped).toMatchObject({ phase: 'preflop', currentPlayerIndex: 2 });
    expect(getLegalActions(limped)).toMatchObject({ canCheck: true, canRaise: true });

    const flop = play(limped, check);
    expect(flop).toMatchObject({ phase: 'flop', currentPlayerIndex: 1, currentBet: 0 });
    expect(flop.board).toHaveLength(3);
    expect(getTotalPot(flop)).toBe(80);
  });

  it('preflop → flop → turn → river → showdown と進む', () => {
    let state = play(newGame(), call, call, call, check);
    for (const [phase, count] of [['flop', 3], ['turn', 4], ['river', 5]] as const) {
      expect(state.phase).toBe(phase);
      expect(state.board).toHaveLength(count);
      state = play(state, check, check, check, check);
    }
    expect(state.phase).toBe('showdown');
    expect(state.result?.endedBy).toBe('showdown');
  });

  it('レイズされると、行動済みの全員にもう一度手番が回る', () => {
    const state = play(newGame(), call, call, call, raise(60));
    expect(state).toMatchObject({ phase: 'preflop', currentPlayerIndex: 3, currentBet: 60 });
    expect(play(state, call, call, call).phase).toBe('flop');
  });

  it('最小レイズ額は直前の上げ幅で決まる', () => {
    expect(() => play(newGame(), raise(39))).toThrow('レイズ額');
    const state = play(newGame(), raise(100));
    expect(getLegalActions(state)).toMatchObject({ minRaiseTo: 180, callAmount: 100 });
  });

  it('不正なアクションを拒否する', () => {
    expect(() => play(newGame(), check)).toThrow('チェック');
    expect(() => play(newGame(), raise(5000))).toThrow('レイズ額');
    expect(() => play(newGame(), raise(50.5))).toThrow('整数');
    expect(() => play(play(newGame(), call, call, call, check), call)).toThrow('コール');
  });

  it('全員フォールドなら残った1人が獲得し、手札は公開されない', () => {
    const state = play(newGame(), fold, fold, fold);
    expect(state.result).toMatchObject({
      endedBy: 'fold',
      payouts: { cpu2: 20 },
      refund: { playerId: 'cpu2', amount: 10 },
      hands: {},
    });
    expect(stacksOf(state)).toEqual([1000, 990, 1010, 1000]);
    expect(() => play(state, fold)).toThrow();
  });
});

describe('ショーダウン精算', () => {
  const checkDown = (state: GameState): GameState =>
    state.result ? state : checkDown(play(state, getLegalActions(state)!.canCheck ? check : call));

  it('キッカーで決着する', () => {
    const state = checkDown(
      handWith([1000, 1000, 1000, 1000], ['Ah Kd', 'As Qd', '5c 4c', '8s 6s'], 'Ac 7d 9h Js 3d'),
    );
    expect(state.result?.payouts).toEqual({ human: 80 });
    expect(state.result?.hands.human).toMatchObject({ name: 'ワンペア' });
    expect(state.result?.hands.human.cardIds).toContain('Kd');
  });

  it('チョップではポットを等分する', () => {
    const state = checkDown(
      handWith([1000, 1000, 1000, 1000], ['Ah Kd', 'As Kc', '5c 4c', '8s 6s'], 'Ac 7d 9h Js 3d'),
    );
    expect(state.result?.pots[0].winnerIds).toEqual(['cpu1', 'human']);
    expect(state.result?.payouts).toEqual({ human: 40, cpu1: 40 });
    expect(stacksOf(state)).toEqual([1020, 1020, 980, 980]);
  });

  it('ボードが最強なら全員でチョップする', () => {
    const state = checkDown(
      handWith([1000, 1000, 1000, 1000], ['2h 3d', '4s 5c', '5d 4c', '8s 6s'], 'Ac Kc Qc Jc Tc'),
    );
    expect(state.result?.pots[0].winnerIds).toHaveLength(4);
    expect(stacksOf(state)).toEqual([1000, 1000, 1000, 1000]);
  });

  it('割り切れない端数は、ディーラーの左隣に近い勝者へ渡す', () => {
    // SB(10) がフォールドし、3人が25ずつ出して 85 を2人で分ける
    const state = play(
      handWith([25, 1000, 25, 25], ['Ah Kd', '8c 6c', 'As Kc', '8s 6s'], 'Ac 7d 9h Js 3d'),
      allIn, allIn, fold, allIn,
    );
    const done = runOut(state);
    expect(done.result?.payouts).toEqual({ cpu2: 43, human: 42 });
  });
});

describe('オールインとサイドポット', () => {
  it('チップ量の違う4人のオールインで、ポットを段階ごとに分ける', () => {
    // 席0=400, 席1=100, 席2=200, 席3=1000。短いスタックほど強い手
    const state = play(
      handWith([400, 100, 200, 1000], ['Qh Qd', 'Ah Ad', 'Kh Kd', '5c 4h'], DRY_BOARD),
      allIn, call, allIn, allIn,
    );
    expect(isRunout(state)).toBe(true);
    const done = runOut(state);
    expect(done.result?.pots).toMatchObject([
      { amount: 400, eligiblePlayerIds: ['human', 'cpu1', 'cpu2', 'cpu3'], winnerIds: ['cpu1'] },
      { amount: 300, eligiblePlayerIds: ['human', 'cpu2', 'cpu3'], winnerIds: ['cpu2'] },
      { amount: 400, eligiblePlayerIds: ['human', 'cpu3'], winnerIds: ['human'] },
    ]);
    expect(done.result?.refund).toEqual({ playerId: 'cpu3', amount: 600 });
    expect(stacksOf(done)).toEqual([400, 400, 300, 600]);
  });

  it('最長スタックが勝てば全ポットを獲得する', () => {
    const done = runOut(
      play(
        handWith([400, 100, 200, 1000], ['Qh Qd', '5c 4h', 'Kh Kd', 'Ah Ad'], DRY_BOARD),
        allIn, call, allIn, allIn,
      ),
    );
    expect(stacksOf(done)).toEqual([0, 0, 0, 1700]);
  });

  it('サイドポットだけをチョップできる', () => {
    const done = runOut(
      play(
        handWith([300, 100, 300, 1000], ['Kh Qd', 'Ah Ad', 'Ks Qc', '5c 4h'], DRY_BOARD),
        fold, allIn, allIn, allIn,
      ),
    );
    expect(done.result?.pots.map((p) => p.winnerIds)).toEqual([['cpu1'], ['cpu2', 'human']]);
    expect(stacksOf(done)).toEqual([200, 300, 200, 1000]);
  });

  it('オールイン後も、チップの残る2人はサイドポットで勝負を続ける', () => {
    let state = play(
      handWith([1000, 100, 1000, 1000], ['Qh Qd', 'Ah Ad', 'Kh Kd', '5c 4h'], DRY_BOARD),
      fold, call, allIn, call, call,
    );
    expect(state).toMatchObject({ phase: 'flop', currentPlayerIndex: 2 });
    state = play(state, raise(200), call, check, check, check, check);
    expect(state.result?.pots.map((p) => p.amount)).toEqual([300, 400]);
    expect(state.result?.payouts).toEqual({ cpu1: 300, cpu2: 400 });
  });

  it('フォールドした人のチップはポットに残るが、獲得権はない', () => {
    expect(
      calculatePots([
        { id: 'a', status: 'all-in', totalBet: 50 },
        { id: 'b', status: 'folded', totalBet: 80 },
        { id: 'c', status: 'active', totalBet: 100 },
        { id: 'd', status: 'active', totalBet: 100 },
      ]),
    ).toEqual([
      { amount: 200, eligiblePlayerIds: ['a', 'c', 'd'] },
      { amount: 130, eligiblePlayerIds: ['c', 'd'] },
    ]);
  });

  it('全員オールイン後は1ストリートずつめくれる', () => {
    let state = play(newGame(), allIn, allIn, allIn, allIn);
    const boards: number[] = [];
    while (isRunout(state)) {
      boards.push(state.board.length);
      state = advanceRunout(state);
    }
    expect(boards).toEqual([0, 3, 4, 5]);
    expect(state.result?.endedBy).toBe('showdown');
    expect(() => advanceRunout(state)).toThrow();
  });

  it('最小額に満たないオールインでは、行動済みの人にレイズ権が戻らない', () => {
    // 席3が100にレイズ、席0がコール、席1が130でオールイン（上げ幅30 < 80）
    const state = play(
      handWith([1000, 130, 1000, 1000], ['Qh Qd', 'Ah Ad', 'Kh Kd', '5c 4h'], DRY_BOARD),
      raise(100), call, allIn,
    );
    // 未行動の席2はレイズできる
    expect(getLegalActions(state)).toMatchObject({ canRaise: true, minRaiseTo: 210 });
    const back = play(state, call);
    expect(back.currentPlayerIndex).toBe(3);
    expect(getLegalActions(back)).toMatchObject({
      canCall: true, callAmount: 30, canRaise: false, canAllIn: false,
    });
  });

  it('相手が全員オールインなら、上乗せはできずコールかフォールドだけ', () => {
    const state = play(
      handWith([200, 1000, 1000, 1000], ['Qh Qd', 'Ah Ad', 'Kh Kd', '5c 4h'], DRY_BOARD),
      fold, allIn, fold,
    );
    expect(getLegalActions(state)).toMatchObject({
      canCall: true, callAmount: 180, canRaise: false, canAllIn: false,
    });
  });

  it('BB に足りないチップでもブラインドでオールインになる', () => {
    const state = handWith([1000, 1000, 5, 1000], ['Qh Qd', 'Kh Kd', 'Ah Ad', '5c 4h'], DRY_BOARD);
    expect(state.players[2]).toMatchObject({ status: 'all-in', totalBet: 5 });
    expect(state.currentBet).toBe(20);
    // 席3と席0が降りると、SB はすでに BB の5を上回っているため判断不要でボードをめくる
    const done = runOut(play(state, fold, fold));
    expect(done.result).toMatchObject({
      payouts: { cpu2: 10 },
      refund: { playerId: 'cpu1', amount: 5 },
    });
  });
});

describe('破産とリバイ', () => {
  const busted = () =>
    runOut(
      play(
        handWith([400, 100, 200, 1000], ['Qh Qd', '5c 4h', 'Kh Kd', 'Ah Ad'], DRY_BOARD),
        allIn, call, allIn, allIn,
      ),
    );

  it('破産した人だけが初期チップでリバイできる', () => {
    const state = rebuy(busted(), 'human');
    expect(state.players[0]).toMatchObject({ stack: 1000, rebuyCount: 1 });
    expect(() => rebuy(state, 'human')).toThrow('チップが残っている');
    expect(() => rebuy(state, 'nobody')).toThrow('見つかりません');
    expect(() => rebuy(newGame(), 'human')).toThrow('ハンドの合間');
  });

  it('CPU はまとめてリバイでき、人間には影響しない', () => {
    const state = rebuyBustedCpus(busted());
    expect(stacksOf(state)).toEqual([0, 1000, 1000, 1700]);
  });

  it('リバイしない人はハンドを休み、ボタンも飛ばされる', () => {
    const state = startNextHand(rebuyBustedCpus(busted()), createDeck());
    expect(state.players[0]).toMatchObject({ status: 'out', holeCards: [] });
    expect(state).toMatchObject({ dealerIndex: 1, smallBlindIndex: 2, bigBlindIndex: 3 });
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('2人だけならディーラーが SB になり、フロップ以降は BB から行動する', () => {
    const state = startNextHand(rebuy(busted(), 'human'), createDeck());
    expect(state).toMatchObject({
      dealerIndex: 3, smallBlindIndex: 3, bigBlindIndex: 0, currentPlayerIndex: 3,
    });
    expect(play(state, call, check)).toMatchObject({ phase: 'flop', currentPlayerIndex: 0 });
  });

  it('チップを持つ人が1人だけなら、次のハンドは始められない', () => {
    expect(() => startNextHand(busted(), createDeck())).toThrow('2人以上');
  });
});

describe('ランダム対戦での不変条件', () => {
  it('合法手だけで2000ハンド進めても、チップの総額が変わらず必ず終わる', () => {
    const rng = seededRng(42);
    let state = createGame(createShuffledDeck(rng), { startingStack: 300 });
    for (let hand = 0; hand < 2000; hand++) {
      const expected = totalChips(state);
      let steps = 0;
      while (!state.result) {
        if (++steps > 500) throw new Error('ハンドが終わりません');
        const legal = getLegalActions(state);
        if (!legal) {
          state = advanceRunout(state);
        } else {
          const options: PlayerAction[] = [fold];
          if (legal.canCheck) options.push(check, check);
          if (legal.canCall) options.push(call, call, call);
          if (legal.canAllIn) options.push(allIn);
          if (legal.canRaise) {
            const span = legal.maxRaiseTo - legal.minRaiseTo;
            options.push(raise(legal.minRaiseTo + Math.floor(rng() ** 3 * (span + 1))));
          }
          state = applyAction(state, options[Math.floor(rng() * options.length)]);
        }
        expect(totalChips(state)).toBe(expected);
        expect(state.players.every((p) => p.stack >= 0)).toBe(true);
      }
      state = rebuyBustedCpus(state);
      if (state.players[0].stack === 0 && rng() < 0.5) state = rebuy(state, 'human');
      state = startNextHand(state, createShuffledDeck(rng));
    }
  });
});
