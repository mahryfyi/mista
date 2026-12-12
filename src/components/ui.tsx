// Small pieces the DS doesn't have (yet), built with its tokens. No game logic in here.

// The one column every screen sits in: 390 px phone first, centred on desktop.
export const screenClass = "mx-auto flex w-full max-w-md flex-col gap-3 px-5 py-4";

export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-border-secondary bg-container-high px-3 text-body-md text-fg-primary outline-none placeholder:text-fg-tertiary focus-visible:outline-2 focus-visible:outline-border-focus disabled:opacity-50";

// The Mista mark and name, on the home and join screens.
export function BrandHeader() {
  return (
    <header className="flex min-h-10 items-center gap-2.5 pt-2">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action-secondary text-action-on-secondary">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3.5 10c4 1 6-2 9-1s2 4 7.500 3M8 20c0-4 5-3 6-6" />
        </svg>
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-label-lg">Mista</span>
        <span className="text-body-sm text-fg-secondary">Name cities</span>
      </span>
    </header>
  );
}
