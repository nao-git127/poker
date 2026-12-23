# Project: Tactile ASMR Poker (Beginner-Friendly Texas Hold'em)

## Core Vision
初心者でも直感的に遊べて、カードをめくる・チップを投げる手触りとASMR品質のサウンドが病みつきになるブラウザポーカー。

## Tech Stack
- Vite + React + TypeScript (strict)
- Tailwind CSS
- Framer Motion (card dealing, 3D flip, parabolic chip toss)
- Web Audio API (procedural ASMR synth + optional Foley buffer loader)
- Vitest (mandatory unit tests for poker hand evaluation & game state)

## Visual & Tactile Design Tokens
- Table Felt: Deep emerald / dark forest radial gradient (#0F2E22 -> #071A13) with subtle SVG noise grain
- Card Face: Warm ivory (#FAF8F5), crisp typography, high-contrast suits (red #C92A2A / charcoal #1A1D20)
- Chips: Clay-textured matte discs with edge stripes (White, Red, Blue, Black, Gold)
- Avoid generic SaaS UI: No flat gray boxes, no harsh neon glow, prioritize tactile depth, soft contact shadows, and smooth spring physics.

## Audio Architecture (`src/audio/SoundEngine.ts`)
- All playback must support pitch jitter (±5%) and slight gain randomization.
- Chip toss sound must trigger on landing with staggered multi-chip collision delays (25-60ms).
- Hand reveal SE scales across 5 tiers based on hand strength (Tier 1: subtle tap -> Tier 5: 150ms silence + sub-bass drop + crystalline chord + chip shower).
- Respect browser autoplay policy by unlocking AudioContext on the first user gesture.

## Beginner UX Rules
- Always display current best hand in plain Japanese and highlight the 5 contributing cards.
- Show draw hints (e.g., "フラッシュまであと1枚").
- Provide a toggleable "初心者アシスト" mode with plain action labels and a collapsible hand ranking guide.

## Directory Structure
- `src/engine/` : Pure TS poker logic, hand evaluator, CPU AI (zero React dependency)
- `src/audio/`  : Web Audio API ASMR sound synthesizer & mixer
- `src/components/`: Table, Card, ChipStack, ActionBar, BeginnerGuide
