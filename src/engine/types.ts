/** ゲームエンジン全体で共有する型定義。UI には依存しない。 */

/** s=♠ h=♥ d=♦ c=♣ */
export type Suit = 's' | 'h' | 'd' | 'c';

/** 11=J, 12=Q, 13=K, 14=A */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

/** ランク文字＋スート文字。例: "Ah", "Td", "7c" */
export type CardId = string;

export interface Card {
  readonly id: CardId;
  readonly rank: Rank;
  readonly suit: Suit;
}

export type GamePhase = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export type ActionType = 'fold' | 'check' | 'call' | 'raise' | 'all-in';

export type PlayerAction =
  | { readonly type: 'fold' }
  | { readonly type: 'check' }
  | { readonly type: 'call' }
  /**
   * `amount` は「このストリートの合計ベット額をいくらにするか」（raise to）。
   * まだ誰もベットしていないときの最初のベットも raise として扱う。
   */
  | { readonly type: 'raise'; readonly amount: number }
  | { readonly type: 'all-in' };

/** tight=堅実派, aggressive=強気派, balanced=バランス派 */
export type CpuStyle = 'tight' | 'aggressive' | 'balanced';

/** out = チップがなく、このハンドに参加していない */
export type PlayerStatus = 'active' | 'folded' | 'all-in' | 'out';

interface PlayerBase {
  readonly id: string;
  readonly name: string;
  readonly stack: number;
  readonly holeCards: readonly Card[];
  readonly status: PlayerStatus;
  /** 現在のストリートで出した額 */
  readonly streetBet: number;
  /** このハンドで出した合計額（サイドポット計算に使う） */
  readonly totalBet: number;
  /**
   * このストリートで最後に行動した時点の currentBet。未行動なら null。
   * 最小レイズ額に満たないオールインでは、行動済みの人にレイズ権が戻らない。その判定に使う。
   */
  readonly actedAtBet: number | null;
  readonly rebuyCount: number;
}

export interface HumanPlayer extends PlayerBase {
  readonly kind: 'human';
}

export interface CpuPlayer extends PlayerBase {
  readonly kind: 'cpu';
  readonly style: CpuStyle;
}

export type Player = HumanPlayer | CpuPlayer;

/** 人間1名＋CPU3名。並び順がそのまま席順（時計回り）になる。 */
export type Table = readonly [HumanPlayer, CpuPlayer, CpuPlayer, CpuPlayer];

export type HandCategory =
  | 'high-card'
  | 'one-pair'
  | 'two-pair'
  | 'three-of-a-kind'
  | 'straight'
  | 'flush'
  | 'full-house'
  | 'four-of-a-kind'
  | 'straight-flush'
  | 'royal-flush';

/** 演出の強さ */
export type HandTier = 1 | 2 | 3 | 4 | 5;

export interface EvaluatedHand {
  readonly category: HandCategory;
  /** 日本語の役名 */
  readonly name: string;
  /** 最強の5枚。役の中心になるカード → キッカーの順 */
  readonly cardIds: readonly CardId[];
  readonly tier: HandTier;
  /** 大きいほど強い。同じ値なら引き分け（チョップ） */
  readonly score: number;
}

export type DrawType =
  | 'flush-draw'
  | 'open-ended-straight-draw'
  | 'double-gutshot-straight-draw'
  | 'gutshot-straight-draw';

export interface DrawInfo {
  readonly type: DrawType;
  /** 初心者向けの日本語表示 */
  readonly label: string;
  /** 引けば完成するカード。複数ドローの合計枚数は重複を除いて数えること */
  readonly outCardIds: readonly CardId[];
}

export interface Pot {
  readonly amount: number;
  /** このポットを獲得する権利があるプレイヤー */
  readonly eligiblePlayerIds: readonly string[];
}

export interface PotResult extends Pot {
  readonly winnerIds: readonly string[];
  /** 勝者ごとの獲得額。端数チップ込み */
  readonly shares: Readonly<Record<string, number>>;
}

export interface HandResult {
  /** fold の場合は手札を公開しない */
  readonly endedBy: 'showdown' | 'fold';
  /** 先頭がメインポット、以降がサイドポット */
  readonly pots: readonly PotResult[];
  /** 全ポットを合計したプレイヤーごとの獲得額（返却分は含まない） */
  readonly payouts: Readonly<Record<string, number>>;
  /** 誰にもコールされず返却されたチップ */
  readonly refund: { readonly playerId: string; readonly amount: number } | null;
  /** ショーダウンした各プレイヤーの役 */
  readonly hands: Readonly<Record<string, EvaluatedHand>>;
}

export interface GameState {
  readonly players: Table;
  readonly board: readonly Card[];
  /** 残りの山札。先頭から配る */
  readonly deck: readonly Card[];
  readonly phase: GamePhase;
  readonly handNumber: number;
  readonly dealerIndex: number;
  readonly smallBlindIndex: number;
  readonly bigBlindIndex: number;
  readonly smallBlind: number;
  readonly bigBlind: number;
  readonly startingStack: number;
  /** 手番の席。null かつ result も null なら、全員オールインでボードをめくる途中 */
  readonly currentPlayerIndex: number | null;
  /** 現在のストリートでコールに必要な合計ベット額 */
  readonly currentBet: number;
  /** 次のレイズで最低限上乗せする額 */
  readonly minRaise: number;
  /** ハンドが終わると入る */
  readonly result: HandResult | null;
}

export interface LegalActions {
  readonly canCheck: boolean;
  readonly canCall: boolean;
  /** コールで実際に払う額（残りチップが上限） */
  readonly callAmount: number;
  /** 最小レイズ額以上のレイズができるか。足りなくても canAllIn は true になりうる */
  readonly canRaise: boolean;
  readonly minRaiseTo: number;
  readonly maxRaiseTo: number;
  readonly canAllIn: boolean;
}

/** 0以上1未満の乱数。テストでは固定値を注入する */
export type Rng = () => number;
