import { evaluateHand } from './evaluator';
import type {
  Card,
  CpuPlayer,
  CpuStyle,
  EvaluatedHand,
  GamePhase,
  GameState,
  HandResult,
  HumanPlayer,
  LegalActions,
  Player,
  PlayerAction,
  Pot,
  PotResult,
  Table,
} from './types';

/*
 * すべて「状態を受け取り、新しい状態を返す」純粋関数。引数は変更しない。
 * 乱数もここでは使わず、シャッフル済みの山札を引数で受け取る。
 *
 * 流れ:
 *   createGame → applyAction を繰り返す → result が入る
 *   （isRunout が true の間は advanceRunout で1ストリートずつめくる）
 *   → 必要なら rebuy / rebuyBustedCpus → startNextHand
 */

export interface GameConfig {
  readonly humanName?: string;
  readonly cpus?: readonly [CpuConfig, CpuConfig, CpuConfig];
  readonly startingStack?: number;
  readonly smallBlind?: number;
  readonly bigBlind?: number;
  /** 最初のハンドのディーラー席 */
  readonly dealerIndex?: number;
}

export interface CpuConfig {
  readonly name: string;
  readonly style: CpuStyle;
}

const DEFAULT_CPUS: readonly [CpuConfig, CpuConfig, CpuConfig] = [
  { name: '堅実派CPU', style: 'tight' },
  { name: '強気派CPU', style: 'aggressive' },
  { name: 'バランス派CPU', style: 'balanced' },
];

const NEXT_PHASE = {
  preflop: 'flop',
  flop: 'turn',
  turn: 'river',
  river: 'showdown',
} as const satisfies Record<Exclude<GamePhase, 'showdown'>, GamePhase>;

// ---------------------------------------------------------------------------
// 共通ヘルパー
// ---------------------------------------------------------------------------

function mapPlayers(players: Table, fn: (player: Player, index: number) => Player): Table {
  return players.map(fn) as unknown as Table;
}

function updatePlayer(players: Table, index: number, patch: Partial<Player>): Table {
  return mapPlayers(players, (p, i) => (i === index ? ({ ...p, ...patch } as Player) : p));
}

const isInHand = (player: Player): boolean =>
  player.status === 'active' || player.status === 'all-in';

/** from の次の席から時計回りに、条件に合う最初の席を探す（from 自身は最後に調べる） */
function findNextSeat(
  players: Table,
  from: number,
  predicate: (player: Player) => boolean,
): number | null {
  for (let step = 1; step <= players.length; step++) {
    const index = (from + step) % players.length;
    if (predicate(players[index])) return index;
  }
  return null;
}

/** チップを場に出す。残り以上は出せず、使い切ったらオールインになる */
function putChips(players: Table, index: number, amount: number): Table {
  const player = players[index];
  const paid = Math.min(amount, player.stack);
  return updatePlayer(players, index, {
    stack: player.stack - paid,
    streetBet: player.streetBet + paid,
    totalBet: player.totalBet + paid,
    status: paid === player.stack ? 'all-in' : player.status,
  });
}

function assertChips(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${label}は正の整数にしてください`);
}

/** 場に出ているチップの合計（精算後は 0） */
export function getTotalPot(state: GameState): number {
  return state.result ? 0 : state.players.reduce((sum, p) => sum + p.totalBet, 0);
}

// ---------------------------------------------------------------------------
// ハンドの開始
// ---------------------------------------------------------------------------

/** 4人テーブルを作り、最初のハンドを配る */
export function createGame(deck: readonly Card[], config: GameConfig = {}): GameState {
  const {
    humanName = 'あなた',
    cpus = DEFAULT_CPUS,
    startingStack = 1000,
    smallBlind = 10,
    bigBlind = 20,
    dealerIndex = 0,
  } = config;
  assertChips(startingStack, '初期チップ');
  assertChips(smallBlind, 'SB');
  assertChips(bigBlind, 'BB');
  if (smallBlind > bigBlind) throw new Error('SBはBB以下にしてください');
  if (!Number.isInteger(dealerIndex) || dealerIndex < 0 || dealerIndex > 3) {
    throw new Error('ディーラー席は0〜3で指定してください');
  }

  const base = {
    stack: startingStack,
    holeCards: [],
    status: 'active',
    streetBet: 0,
    totalBet: 0,
    actedAtBet: null,
    rebuyCount: 0,
  } as const;
  const human: HumanPlayer = { ...base, id: 'human', name: humanName, kind: 'human' };
  const makeCpu = (cpu: CpuConfig, n: number): CpuPlayer => ({
    ...base,
    id: `cpu${n}`,
    name: cpu.name,
    kind: 'cpu',
    style: cpu.style,
  });

  return dealHand(
    {
      players: [human, makeCpu(cpus[0], 1), makeCpu(cpus[1], 2), makeCpu(cpus[2], 3)],
      board: [],
      deck: [],
      phase: 'preflop',
      handNumber: 1,
      dealerIndex,
      smallBlindIndex: dealerIndex,
      bigBlindIndex: dealerIndex,
      smallBlind,
      bigBlind,
      startingStack,
      currentPlayerIndex: null,
      currentBet: 0,
      minRaise: bigBlind,
      result: null,
    },
    deck,
  );
}

/**
 * ディーラーボタンを次の席へ動かし、新しいハンドを配る。
 * チップのないプレイヤーは rebuy しない限り、このハンドを休む。
 */
export function startNextHand(state: GameState, deck: readonly Card[]): GameState {
  if (!state.result) throw new Error('進行中のハンドが終わっていません');
  const dealerIndex = findNextSeat(state.players, state.dealerIndex, (p) => p.stack > 0);
  if (dealerIndex === null) throw new Error('チップを持つプレイヤーがいません');
  return dealHand({ ...state, dealerIndex, handNumber: state.handNumber + 1 }, deck);
}

function dealHand(state: GameState, deck: readonly Card[]): GameState {
  let players = mapPlayers(state.players, (p) => ({
    ...p,
    holeCards: [],
    status: p.stack > 0 ? 'active' : 'out',
    streetBet: 0,
    totalBet: 0,
    actedAtBet: null,
  }));
  const seated = (p: Player): boolean => p.status !== 'out';
  const playerCount = players.filter(seated).length;
  if (playerCount < 2) throw new Error('ハンドの開始にはチップを持つ2人以上が必要です');
  if (deck.length !== 52 || new Set(deck.map((card) => card.id)).size !== 52) {
    throw new Error('重複のない52枚の山札が必要です');
  }

  // 2人だけのときはディーラーがSBになる
  const { dealerIndex } = state;
  const smallBlindIndex =
    playerCount === 2 ? dealerIndex : findNextSeat(players, dealerIndex, seated)!;
  const bigBlindIndex = findNextSeat(players, smallBlindIndex, seated)!;

  // SBの席から1枚ずつ2周配る
  let seat = dealerIndex;
  for (let i = 0; i < playerCount * 2; i++) {
    seat = findNextSeat(players, seat, seated)!;
    players = updatePlayer(players, seat, { holeCards: [...players[seat].holeCards, deck[i]] });
  }

  players = putChips(players, smallBlindIndex, state.smallBlind);
  players = putChips(players, bigBlindIndex, state.bigBlind);

  return moveToNextActor(
    {
      ...state,
      players,
      board: [],
      deck: deck.slice(playerCount * 2),
      phase: 'preflop',
      smallBlindIndex,
      bigBlindIndex,
      currentPlayerIndex: null,
      // BBが足りずオールインになっても、コールに必要な額はBBのまま
      currentBet: state.bigBlind,
      minRaise: state.bigBlind,
      result: null,
    },
    bigBlindIndex,
  );
}

// ---------------------------------------------------------------------------
// アクション
// ---------------------------------------------------------------------------

/** 手番のプレイヤーができる行動。手番がなければ null */
export function getLegalActions(state: GameState): LegalActions | null {
  if (state.currentPlayerIndex === null) return null;
  const player = state.players[state.currentPlayerIndex];
  const toCall = Math.max(0, state.currentBet - player.streetBet);
  const maxRaiseTo = player.streetBet + player.stack;
  const minRaiseTo = state.currentBet + state.minRaise;

  // 行動済みなら、その後の上乗せが最小レイズ額に達したときだけ再びレイズできる
  const isReopened =
    player.actedAtBet === null || state.currentBet - player.actedAtBet >= state.minRaise;
  // 相手が全員オールインなら、上乗せしても受ける人がいない
  const hasOpponentToRaise = state.players.some((p) => p !== player && p.status === 'active');
  const mayRaise = isReopened && hasOpponentToRaise && player.stack > toCall;

  return {
    canCheck: toCall === 0,
    canCall: toCall > 0,
    callAmount: Math.min(toCall, player.stack),
    canRaise: mayRaise && maxRaiseTo >= minRaiseTo,
    minRaiseTo,
    maxRaiseTo,
    canAllIn: mayRaise || (toCall > 0 && player.stack <= toCall),
  };
}

/** 手番のプレイヤーの行動を適用する。ルール違反なら例外を投げる */
export function applyAction(state: GameState, action: PlayerAction): GameState {
  const legal = getLegalActions(state);
  const index = state.currentPlayerIndex;
  if (!legal || index === null) throw new Error('行動できるプレイヤーがいません');

  switch (action.type) {
    case 'fold':
      return moveToNextActor(
        { ...state, players: updatePlayer(state.players, index, { status: 'folded' }) },
        index,
      );
    case 'check':
      if (!legal.canCheck) throw new Error('ベットがあるためチェックできません');
      return commitChips(state, index, 0);
    case 'call':
      if (!legal.canCall) throw new Error('コールするベットがありません');
      return commitChips(state, index, legal.callAmount);
    case 'raise': {
      if (!legal.canRaise) throw new Error('いまはレイズできません');
      const { amount } = action;
      if (
        !Number.isInteger(amount) ||
        amount < legal.minRaiseTo ||
        amount > legal.maxRaiseTo
      ) {
        throw new Error(
          `レイズ額は${legal.minRaiseTo}〜${legal.maxRaiseTo}の整数にしてください（${amount}）`,
        );
      }
      return commitChips(state, index, amount - state.players[index].streetBet);
    }
    case 'all-in':
      if (!legal.canAllIn) throw new Error('いまはオールインできません');
      return commitChips(state, index, state.players[index].stack);
  }
}

function commitChips(state: GameState, index: number, amount: number): GameState {
  const paid = putChips(state.players, index, amount);
  const currentBet = Math.max(state.currentBet, paid[index].streetBet);
  const raisedBy = currentBet - state.currentBet;
  return moveToNextActor(
    {
      ...state,
      players: updatePlayer(paid, index, { actedAtBet: currentBet }),
      currentBet,
      // 最小額に満たないオールインでは最小レイズ額を変えない
      minRaise: Math.max(state.minRaise, raisedBy),
    },
    index,
  );
}

// ---------------------------------------------------------------------------
// ラウンド進行
// ---------------------------------------------------------------------------

/** from の次から手番を探し、いなければラウンドを終える */
function moveToNextActor(state: GameState, from: number): GameState {
  const { players, currentBet } = state;
  if (players.filter(isInHand).length === 1) return settle(state, 'fold');

  const activeCount = players.filter((p) => p.status === 'active').length;
  const needsToAct = (player: Player): boolean => {
    if (player.status !== 'active') return false;
    if (activeCount === 1) {
      // 残りが全員オールインなら、相手の額に足りないときだけ判断が必要
      return players.some((p) => isInHand(p) && p.streetBet > player.streetBet);
    }
    return player.actedAtBet === null || player.streetBet < currentBet;
  };

  const next = findNextSeat(players, from, needsToAct);
  if (next !== null) return { ...state, currentPlayerIndex: next };

  const closed: GameState = { ...state, currentPlayerIndex: null };
  // オールインでベットが終わった場合は、UIが1枚ずつ演出できるようここで止める
  if (activeCount <= 1 && state.phase !== 'river') return closed;
  return advancePhase(closed);
}

function advancePhase(state: GameState): GameState {
  if (state.phase === 'showdown') throw new Error('このハンドはすでに終わっています');
  const phase = NEXT_PHASE[state.phase];
  if (phase === 'showdown') return settle(state, 'showdown');

  const dealCount = phase === 'flop' ? 3 : 1;
  const next: GameState = {
    ...state,
    phase,
    board: [...state.board, ...state.deck.slice(0, dealCount)],
    deck: state.deck.slice(dealCount),
    players: mapPlayers(state.players, (p) => ({ ...p, streetBet: 0, actedAtBet: null })),
    currentBet: 0,
    minRaise: state.bigBlind,
    currentPlayerIndex: null,
  };
  const activeCount = next.players.filter((p) => p.status === 'active').length;
  return activeCount >= 2 ? moveToNextActor(next, state.dealerIndex) : next;
}

/** 全員オールインなどで、残りのボードをめくるだけの状態か */
export function isRunout(state: GameState): boolean {
  return state.currentPlayerIndex === null && state.result === null;
}

/** 次のストリートを1つめくる。リバーまで出ていればショーダウンする */
export function advanceRunout(state: GameState): GameState {
  if (!isRunout(state)) throw new Error('ボードをめくるだけの状態ではありません');
  return advancePhase(state);
}

// ---------------------------------------------------------------------------
// 精算
// ---------------------------------------------------------------------------

type Contribution = Pick<Player, 'id' | 'status' | 'totalBet'>;

/**
 * 出した額からメインポットとサイドポットを計算する。
 * フォールドした人のチップは含めるが、獲得する権利は与えない。
 */
export function calculatePots(players: readonly Contribution[]): Pot[] {
  const contenders = players.filter((p) => p.status === 'active' || p.status === 'all-in');
  const levels = [...new Set(contenders.map((p) => p.totalBet))]
    .filter((level) => level > 0)
    .sort((a, b) => a - b);

  return levels.map((level, i) => {
    const previous = i === 0 ? 0 : levels[i - 1];
    // 一番上の段には、残っている誰よりも多く出してフォールドした人の超過分も含める
    const cap = i === levels.length - 1 ? Infinity : level;
    return {
      amount: players.reduce(
        (sum, p) => sum + Math.max(0, Math.min(p.totalBet, cap) - previous),
        0,
      ),
      eligiblePlayerIds: contenders.filter((p) => p.totalBet >= level).map((p) => p.id),
    };
  });
}

/** 1人だけが突出して出した、誰も受けていない分を返す */
function refundUncalledBet(players: Table): { players: Table; refund: HandResult['refund'] } {
  const index = players.reduce((top, p, i) => (p.totalBet > players[top].totalBet ? i : top), 0);
  const player = players[index];
  const matched = Math.max(...players.filter((_, i) => i !== index).map((p) => p.totalBet));
  const amount = player.totalBet - matched;
  if (amount <= 0 || !isInHand(player)) return { players, refund: null };
  return {
    players: updatePlayer(players, index, {
      stack: player.stack + amount,
      totalBet: matched,
      streetBet: Math.max(0, player.streetBet - amount),
    }),
    refund: { playerId: player.id, amount },
  };
}

function settle(state: GameState, endedBy: HandResult['endedBy']): GameState {
  const { players, refund } = refundUncalledBet(state.players);

  const hands: Record<string, EvaluatedHand> = {};
  if (endedBy === 'showdown') {
    for (const p of players.filter(isInHand)) {
      hands[p.id] = evaluateHand([...p.holeCards, ...state.board]);
    }
  }

  // 端数チップを渡す順番。ディーラーの左隣から時計回り
  const seatOrder = players.map((_, i) => players[(state.dealerIndex + 1 + i) % players.length].id);

  const pots: PotResult[] = calculatePots(players).map((pot) => {
    const best = Math.max(...pot.eligiblePlayerIds.map((id) => hands[id]?.score ?? 0));
    const winnerIds = seatOrder.filter(
      (id) => pot.eligiblePlayerIds.includes(id) && (hands[id]?.score ?? 0) === best,
    );
    const share = Math.floor(pot.amount / winnerIds.length);
    const oddChips = pot.amount % winnerIds.length;
    const shares = Object.fromEntries(
      winnerIds.map((id, i) => [id, share + (i < oddChips ? 1 : 0)]),
    );
    return { ...pot, winnerIds, shares };
  });

  const payouts: Record<string, number> = {};
  for (const pot of pots) {
    for (const [id, amount] of Object.entries(pot.shares)) {
      payouts[id] = (payouts[id] ?? 0) + amount;
    }
  }

  return {
    ...state,
    phase: 'showdown',
    currentPlayerIndex: null,
    players: mapPlayers(players, (p) => ({ ...p, stack: p.stack + (payouts[p.id] ?? 0) })),
    result: { endedBy, pots, payouts, refund, hands },
  };
}

// ---------------------------------------------------------------------------
// リバイ
// ---------------------------------------------------------------------------

/** チップがなくなったプレイヤーに、初期チップを補充する（ハンドの合間のみ） */
export function rebuy(state: GameState, playerId: string): GameState {
  if (!state.result) throw new Error('リバイはハンドの合間にのみできます');
  const index = state.players.findIndex((p) => p.id === playerId);
  if (index === -1) throw new Error(`プレイヤーが見つかりません: ${playerId}`);
  const player = state.players[index];
  if (player.stack > 0) throw new Error('チップが残っているためリバイできません');
  return {
    ...state,
    players: updatePlayer(state.players, index, {
      stack: state.startingStack,
      rebuyCount: player.rebuyCount + 1,
    }),
  };
}

/** 破産したCPU全員を自動でリバイする。人間のリバイはUIで確認してから rebuy を呼ぶ */
export function rebuyBustedCpus(state: GameState): GameState {
  return state.players
    .filter((p) => p.kind === 'cpu' && p.stack === 0)
    .reduce((next, p) => rebuy(next, p.id), state);
}
