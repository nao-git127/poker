import { useState } from 'react';
import type { LegalActions, PlayerAction } from '../engine/types';
import {
  nearestStep,
  plainLabel,
  pokerTerm,
  raiseSteps,
  type ActionNoteType,
} from '../game/actionText';

interface ActionBarProps {
  readonly legal: LegalActions;
  readonly currentBet: number;
  readonly pot: number;
  readonly unit: number;
  readonly assist: boolean;
  readonly onAct: (action: PlayerAction) => void;
}

/** 自分の手番に出る操作。手番ごとに key を変えて作り直し、レイズ額を初期化する */
export function ActionBar({ legal, currentBet, pot, unit, assist, onAct }: ActionBarProps) {
  const steps = legal.canRaise ? raiseSteps(legal, unit) : [];
  const [step, setStep] = useState(0);
  const amount = steps[step] ?? legal.maxRaiseTo;
  const isAllIn = amount === legal.maxRaiseTo;
  const callsAllIn = legal.canCall && !legal.canRaise && legal.maxRaiseTo <= currentBet;
  const raiseType: ActionNoteType = isAllIn ? 'all-in' : currentBet === 0 ? 'bet' : 'raise';
  const canPush = legal.canRaise || (legal.canAllIn && !callsAllIn);

  // ポット基準のレイズは「コールした後のポット」に対する割合で計算する
  const potRaise = (ratio: number): number =>
    currentBet + Math.round((pot + legal.callAmount) * ratio);
  const presets = [
    { label: '最小', name: '最小額', index: 0 },
    { label: '½ポット', name: 'ポットの半分', index: nearestStep(steps, potRaise(0.5)) },
    { label: 'ポット', name: 'ポットと同額', index: nearestStep(steps, potRaise(1)) },
    { label: '全部', name: '全部', index: steps.length - 1 },
  ];

  return (
    <div className="mx-auto w-full max-w-2xl">
      {steps.length > 1 && (
        <div className="mb-2 flex items-center gap-3 sm:gap-4">
          <input
            type="range"
            className="raise-slider min-w-0 flex-1"
            min={0}
            max={steps.length - 1}
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
            aria-label={assist ? '賭ける額' : 'レイズ額'}
            aria-valuetext={String(amount)}
          />
          <div className="flex gap-1.5">
            {presets.map(({ label, name, index }) => (
              <button
                key={label}
                type="button"
                onClick={() => setStep(index)}
                aria-label={name}
                aria-pressed={step === index}
                className={`min-h-8 rounded-md border px-2 text-xs font-bold whitespace-nowrap transition-colors ${
                  step === index
                    ? 'border-brass bg-brass/20 text-brass'
                    : 'border-ivory/20 text-sage hover:border-ivory/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2.5 pb-2.5">
        <ActionKey look="leather" type="fold" assist={assist} onClick={() => onAct({ type: 'fold' })} />
        {legal.canCheck ? (
          <ActionKey look="ivory" type="check" assist={assist} onClick={() => onAct({ type: 'check' })} />
        ) : (
          <ActionKey
            look="ivory"
            type={callsAllIn ? 'all-in' : 'call'}
            amount={legal.callAmount}
            assist={assist}
            onClick={() => onAct({ type: 'call' })}
          />
        )}
        {canPush && (
          <ActionKey
            look="clay"
            type={raiseType}
            amount={amount}
            // レイズ額は上乗せ分ではなく合計額なので、それが伝わる書き方にする
            amountSuffix={raiseType === 'raise' ? 'まで' : ''}
            assist={assist}
            onClick={() => onAct(isAllIn ? { type: 'all-in' } : { type: 'raise', amount })}
          />
        )}
      </div>
    </div>
  );
}

interface ActionKeyProps {
  readonly look: 'leather' | 'ivory' | 'clay';
  readonly type: ActionNoteType;
  readonly amount?: number;
  readonly amountSuffix?: string;
  readonly assist: boolean;
  readonly onClick: () => void;
}

function ActionKey({ look, type, amount, amountSuffix = '', assist, onClick }: ActionKeyProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`key key-${look} flex min-h-14 flex-1 flex-col items-center justify-center rounded-xl px-1 leading-tight`}
    >
      <span className="text-base font-bold whitespace-nowrap">
        {assist ? plainLabel(type) : pokerTerm(type)}
      </span>
      {(assist || amount !== undefined) && (
        <span className="text-xs whitespace-nowrap tabular-nums opacity-80">
          {assist && pokerTerm(type)}
          {amount !== undefined && ` ${amount}${amountSuffix}`}
        </span>
      )}
    </button>
  );
}
