import { AnimatePresence, MotionConfig } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ActionBar } from './components/ActionBar';
import { BeginnerGuide } from './components/BeginnerGuide';
import { HandReadout } from './components/HandReadout';
import { HandRevealEffect } from './components/HandRevealEffect';
import { ResultPanel } from './components/ResultPanel';
import { Table } from './components/Table';
import { getLegalActions, getTotalPot, isRunout } from './engine/gameState';
import { getAdvice } from './game/advice';
import { describeCurrentHand } from './game/handText';
import { summarizeResult } from './game/resultText';
import { visibleGame } from './game/session';
import { useSession } from './game/useSession';

const ASSIST_KEY = 'poker.assist';

/** 初心者アシストの設定。保存できない環境でも動くようにする */
function useAssist(): [boolean, () => void] {
  const [assist, setAssist] = useState(() => {
    try {
      return localStorage.getItem(ASSIST_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setAssist(!assist);
    try {
      localStorage.setItem(ASSIST_KEY, assist ? 'off' : 'on');
    } catch {
      // 保存できなくても、このページを開いている間は有効
    }
  };
  return [assist, toggle];
}

export function App() {
  const { session, act, nextHand } = useSession();
  const [assist, toggleAssist] = useAssist();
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
    <MotionConfig reducedMotion="user">
      <div
        className={`room flex h-dvh flex-col overflow-hidden px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 ${
          // 広い画面では、一覧が席や操作を隠さないようにテーブルを左へ寄せる
          assist && guideOpen ? 'lg:pr-[21.75rem]' : ''
        }`}
      >
        <header className="flex items-center justify-between gap-2 px-1 pb-2">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-lg leading-none whitespace-nowrap">てざわりポーカー</h1>
            <p className="hidden text-xs text-sage tabular-nums sm:block">
              第{game.handNumber}ハンド　ブラインド {game.smallBlind} / {game.bigBlind}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {assist && (
              <button
                type="button"
                onClick={() => setGuideOpen(!guideOpen)}
                aria-expanded={guideOpen}
                aria-controls="hand-guide"
                className="min-h-10 rounded-md px-2 text-sm font-bold whitespace-nowrap hover:text-brass"
              >
                役の一覧
              </button>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={assist}
              onClick={toggleAssist}
              className="flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-bold whitespace-nowrap"
            >
              <span>
                <span className="hidden sm:inline">初心者</span>アシスト
              </span>
              <span
                className={`flex h-6 w-10 rounded-full p-0.5 shadow-[inset_0_2px_4px_rgb(0_0_0/0.6)] transition-colors ${assist ? 'justify-end bg-brass' : 'bg-black/50'}`}
              >
                <span className="size-5 rounded-full bg-ivory shadow-[0_2px_3px_rgb(0_0_0/0.5)]" />
              </span>
            </button>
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
    </MotionConfig>
  );
}
