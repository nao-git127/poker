import { AnimatePresence, MotionConfig } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ActionBar } from './components/ActionBar';
import { AssistToggle } from './components/AssistToggle';
import { BeginnerGuide } from './components/BeginnerGuide';
import { HandReadout } from './components/HandReadout';
import { HandRevealEffect } from './components/HandRevealEffect';
import { ResultPanel } from './components/ResultPanel';
import { SoundToggle } from './components/SoundToggle';
import { StartScreen } from './components/StartScreen';
import { Table } from './components/Table';
import { getLegalActions, getTotalPot, isRunout } from './engine/gameState';
import type { GameState } from './engine/types';
import { getAdvice } from './game/advice';
import { describeCurrentHand } from './game/handText';
import { summarizeResult } from './game/resultText';
import { describeSave, loadGame } from './game/savedGame';
import { visibleGame } from './game/session';
import { useGameSounds, useSoundUnlock } from './game/useGameSounds';
import { useSession } from './game/useSession';
import { useStoredFlag } from './game/useStoredFlag';

export function App() {
  const [save] = useState(loadGame);
  const [start, setStart] = useState<'resume' | 'new' | null>(null);
  const [assist, toggleAssist] = useStoredFlag('poker.assist');
  const [soundOn, toggleSound] = useStoredFlag('poker.sound');
  useSoundUnlock();

  const settings = {
    assist,
    onToggleAssist: toggleAssist,
    soundOn,
    onToggleSound: toggleSound,
  };
  return (
    <MotionConfig reducedMotion="user">
      {start ? (
        <GameScreen {...settings} saved={start === 'resume' ? save : null} />
      ) : (
        <StartScreen
          {...settings}
          save={save && describeSave(save)}
          onResume={() => setStart('resume')}
          onNewGame={() => setStart('new')}
        />
      )}
    </MotionConfig>
  );
}

interface GameScreenProps {
  readonly saved: GameState | null;
  readonly assist: boolean;
  readonly onToggleAssist: () => void;
  readonly soundOn: boolean;
  readonly onToggleSound: () => void;
}

function GameScreen({ saved, assist, onToggleAssist, soundOn, onToggleSound }: GameScreenProps) {
  const { session, act, nextHand } = useSession(saved);
  useGameSounds(session, soundOn);
  const [guideOpen, setGuideOpen] = useState(false);

  const game = visibleGame(session);
  const human = game.players[0];
  const isHumanTurn = game.currentPlayerIndex === 0;
  const legal = isHumanTurn ? getLegalActions(game) : null;
  const hand = describeCurrentHand(human.holeCards, game.board);
  const advice = useMemo(
    () => (assist && isHumanTurn ? getAdvice(game) : null),
    [assist, isHumanTurn, game],
  );
  const summary =
    game.result && session.resultStage !== 'bets' ? summarizeResult(game) : null;

  return (
    <div
      className={`room flex h-dvh flex-col overflow-hidden px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 ${
        // 広い画面では、一覧が席や操作を隠さないようにテーブルを左へ寄せる
        assist && guideOpen ? 'lg:pr-[21.75rem]' : ''
      }`}
    >
      <header className="flex items-center justify-between gap-2 px-1 pb-2">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-base leading-none max-[380px]:text-sm sm:text-lg whitespace-nowrap">てざわりポーカー</h1>
          <p className="hidden text-xs text-sage tabular-nums sm:block">
            第{game.handNumber}ハンド　ブラインド {game.smallBlind} / {game.bigBlind}
          </p>
        </div>
        <div className="flex items-center sm:gap-1">
          <SoundToggle on={soundOn} onToggle={onToggleSound} />
          {assist && (
            <button
              type="button"
              onClick={() => setGuideOpen(!guideOpen)}
              aria-expanded={guideOpen}
              aria-controls="hand-guide"
              className="min-h-10 rounded-md px-1.5 text-sm font-bold whitespace-nowrap sm:px-2 hover:text-brass"
            >
              役の一覧
            </button>
          )}
          <AssistToggle on={assist} onToggle={onToggleAssist} />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col short:flex-row short:gap-3">
        <div className="mx-auto min-h-0 w-full max-w-6xl flex-1">
          <Table session={session} assist={assist} />
        </div>

        {/* 手番のたびにテーブルの大きさが変わらないよう、高さを固定する */}
        <div className="relative z-[41] flex h-[14.5rem] flex-col justify-end gap-2 pt-2 sm:h-44 short:h-full short:w-80 short:shrink-0">
          {summary ? (
            <ResultPanel
              summary={summary}
              canContinue={session.resultStage === 'paid'}
              rebuyAmount={
                session.resultStage === 'paid' && human.stack === 0 ? game.startingStack : null
              }
              onNext={nextHand}
            />
          ) : (
            <>
              <div className="flex flex-1 items-center justify-center">
                <HandReadout
                  hand={hand}
                  isFolded={human.status === 'folded'}
                  assist={assist}
                  advice={advice}
                />
              </div>
              {legal ? (
                <ActionBar
                  key={`${game.handNumber}-${game.phase}-${game.currentBet}`}
                  legal={legal}
                  currentBet={game.currentBet}
                  pot={getTotalPot(game)}
                  unit={game.smallBlind}
                  assist={assist}
                  onAct={act}
                />
              ) : (
                <p className="grid min-h-14 place-items-center pb-2.5 text-sm text-sage">
                  {game.currentPlayerIndex !== null
                    ? `${game.players[game.currentPlayerIndex].name}が考えています`
                    : isRunout(session.game)
                      ? '全員の勝負が決まりました。残りのカードをめくります'
                      : '　'}
                </p>
              )}
            </>
          )}
        </div>
      </main>

      {summary && <HandRevealEffect key={game.handNumber} tier={summary.tier} />}
      <AnimatePresence>
        {assist && guideOpen && (
          <BeginnerGuide
            current={human.status === 'folded' ? null : (hand?.category ?? null)}
            onClose={() => setGuideOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
