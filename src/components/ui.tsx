// Small pieces the DS doesn't have (yet), built with its tokens. No game logic in here.
import Image from "next/image";

// The one column every screen sits in: 390 px phone first, centred on desktop.
export const screenClass = "mx-auto flex w-full max-w-md flex-col gap-3 px-5 py-4";

export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-border-secondary bg-container-high px-3 text-body-md text-fg-primary outline-none placeholder:text-fg-tertiary focus-visible:outline-2 focus-visible:outline-border-focus disabled:opacity-50";

// The Mista mark and name, on the home and join screens.
export function BrandHeader() {
  return (
    <header className="flex min-h-10 items-center gap-2 pt-2">
      {/* The app icon at 36 px, as drawn in the design file's home frame. The globe keeps its own size; the frame's
          0.9 px border is 1 px here, because browsers round 0.9 down to half. */}
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[7.2px] border border-(--palette-neutral-700) bg-action-secondary">
        <Image src="/logo.svg" alt="" width={24.3144} height={24.5022} loading="eager" className="h-auto w-auto max-w-none" />
      </span>
      <span className="flex flex-col">
        <span className="text-label-md">Mista</span>
        <span className="text-label-sm text-fg-secondary">Name cities</span>
      </span>
    </header>
  );
}
