import type { Suit } from '../engine/types';

/** 絵文字に化けないよう、マークは文字ではなく図形で描く */
const PATHS: Readonly<Record<Suit, string>> = {
  h: 'M12 21.5C5 15.8 2 12.2 2 7.9 2 4.9 4.2 2.8 6.8 2.8c2.2 0 4.1 1.3 5.2 3.6 1.1-2.3 3-3.6 5.2-3.6C19.8 2.8 22 4.9 22 7.9c0 4.3-3 7.9-10 13.6Z',
  d: 'M12 1.5c2.2 3.9 4.9 7.4 8 10.5-3.1 3.1-5.8 6.6-8 10.5C9.800 18.600 7.100 15.100 4 12c3.100-3.100 5.800-6.600 8-10.500Z',
  s: 'M12 1.800C5.500 7.300 2.500 10.500 2.500 14a4.600 4.600 0 0 0 8.300 2.800c-.200 2.200-1.100 4-2.800 5.400h8c-1.700-1.400-2.600-3.200-2.800-5.400A4.600 4.600 0 0 0 21.500 14c0-3.500-3-6.700-9.500-12.200Z',
  c: 'M12 1.800a4.700 4.700 0 0 0-4.300 6.600 4.800 4.800 0 1 0 3.100 8.200c-.200 2.300-1.100 4.200-2.800 5.600h8c-1.700-1.400-2.600-3.300-2.800-5.600a4.800 4.800 0 1 0 3.100-8.200A4.700 4.700 0 0 0 12 1.800Z',
};

export function SuitIcon({ suit, className }: { suit: Suit; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d={PATHS[suit]} />
    </svg>
  );
}

const NAMES: Readonly<Record<Suit, string>> = {
  s: 'スペード',
  h: 'ハート',
  d: 'ダイヤ',
  c: 'クラブ',
};
export const suitName = (suit: Suit): string => NAMES[suit];

export const suitColor = (suit: Suit): string =>
  suit === 'h' || suit === 'd' ? 'text-suit-red' : 'text-suit-black';
