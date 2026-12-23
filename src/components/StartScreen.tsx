import { cardFromId } from '../engine/deck';
import { AssistToggle } from './AssistToggle';
import { PlayingCard } from './Card';
import { ChipStack } from './ChipStack';
import { SoundToggle } from './SoundToggle';

const FAN = ['Th', 'Jh', 'Qh', 'Kh', 'Ah'].map(cardFromId);
const CARD_WIDTH = 72;

interface StartScreenProps {
  readonly assist: boolean;
  readonly onToggleAssist: () => void;
  readonly soundOn: boolean;
  readonly onToggleSound: () => void;
  readonly onStart: () => void;
}

/** 最初の画面。「はじめる」を押す操作で、ブラウザの音の制限も解除される */
export function StartScreen(props: StartScreenProps) {
  return (
    <div className="room flex h-dvh p-2 sm:p-4">
      <main className="rail m-auto size-full max-h-[46rem] max-w-5xl rounded-[min(22vh,9rem)] p-2.5 sm:p-4">
        <div className="felt flex size-full flex-col items-center justify-center gap-6 rounded-[min(20vh,8.2rem)] px-4 text-center short:flex-row short:gap-10">
          <div className="flex flex-col items-center gap-3" aria-hidden>
            <div className="flex pt-3">
              {FAN.map((card, i) => (
                <div
                  key={card.id}
                  style={{
                    marginLeft: i === 0 ? 0 : -CARD_WIDTH * 0.32,
                    // 手に持った扇の形になるよう、外側ほど下げる
                    marginTop: (i - 2) ** 2 * 5,
                  }}
                >
                  <PlayingCard
                    card={card}
                    width={CARD_WIDTH}
                    faceUp
                    from={{ x: 0, y: 160 }}
                    dealDelay={0.1 + i * 0.08}
                    flipDelay={0.6 + i * 0.1}
                    tilt={(i - 2) * 9}
                  />
                </div>
              ))}
            </div>
            <ChipStack amount={781} size={34} />
          </div>

          <div className="flex w-full max-w-xs flex-col items-center gap-4">
            <div>
              <h1 className="font-display text-3xl leading-tight whitespace-nowrap sm:text-4xl short:text-3xl">
                てざわりポーカー
              </h1>
              <p className="mt-2 text-sm text-sage">3人のCPUと遊ぶテキサスホールデム</p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={props.onStart}
              className="key key-clay min-h-14 w-full rounded-xl text-lg font-bold"
            >
              はじめる
            </button>
            <div className="flex items-center gap-2">
              <AssistToggle on={props.assist} onToggle={props.onToggleAssist} />
              <SoundToggle on={props.soundOn} onToggle={props.onToggleSound} />
            </div>
            <p className="text-xs text-sage">
              {props.assist
                ? '役の名前や降りどきを、やさしい言葉で教えます'
                : 'ポーカー用語だけで表示します'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
