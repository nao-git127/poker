export function SoundToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="効果音"
      title={on ? '効果音を消す' : '効果音を鳴らす'}
      onClick={onToggle}
      className={`grid h-10 w-9 place-items-center rounded-md hover:text-brass ${on ? '' : 'text-sage'}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z" fill="currentColor" />
        {on ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /> : <path d="m16 9.500 5 5m0-5-5 5" />}
      </svg>
    </button>
  );
}
