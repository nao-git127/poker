import type { Card, CardId, Rank, Rng, Suit } from './types';

export const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export const SUIT_SYMBOLS: Readonly<Record<Suit, string>> = { s: '♠', h: '♥', d: '♦', c: '♣' };

const RANK_CHARS = '23456789TJQKA';

export function cardId(rank: Rank, suit: Suit): CardId {
  return `${RANK_CHARS[rank - 2]}${suit}`;
}

/** 画面表示用のランク（"10" や "K"） */
export function rankLabel(rank: Rank): string {
  return rank === 10 ? '10' : RANK_CHARS[rank - 2];
}

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ id: cardId(rank, suit), rank, suit })));
}

const CARDS_BY_ID = new Map(createDeck().map((card) => [card.id, card]));

export function cardFromId(id: CardId): Card {
  const card = CARDS_BY_ID.get(id);
  if (!card) throw new Error(`不正なカードIDです: ${id}`);
  return card;
}

/** Fisher–Yates。元の配列は変更しない */
export function shuffle(cards: readonly Card[], rng: Rng = Math.random): Card[] {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createShuffledDeck(rng: Rng = Math.random): Card[] {
  return shuffle(createDeck(), rng);
}
