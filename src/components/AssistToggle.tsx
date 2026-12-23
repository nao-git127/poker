export function AssistToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="flex min-h-10 items-center gap-1.5 rounded-md px-1.5 text-sm font-bold whitespace-nowrap sm:px-2"
    >
      <span>
        <span className="hidden sm:inline">初心者</span>アシスト
      </span>
      <span
        className={`flex h-6 w-10 rounded-full p-0.5 shadow-[inset_0_2px_4px_rgb(0_0_0/0.6)] transition-colors ${on ? 'justify-end bg-brass' : 'bg-black/50'}`}
      >
        <span className="size-5 rounded-full bg-ivory shadow-[0_2px_3px_rgb(0_0_0/0.5)]" />
      </span>
    </button>
  );
}
