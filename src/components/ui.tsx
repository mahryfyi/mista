// Small pieces the DS doesn't have (yet), built with its tokens. No game logic in here.
import Image from "next/image";

// The one column every screen sits in: 390 px phone first, centred on desktop.
export const screenClass = "mx-auto flex w-full max-w-md flex-col gap-3 px-5 py-4";

export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-border-secondary bg-container-high px-3 text-body-md text-fg-primary outline-none placeholder:text-fg-tertiary focus-visible:outline-2 focus-visible:outline-border-focus disabled:opacity-50";

// The Mista mark and name, on the home and join screens.
export function BrandHeader() {
  return (
    <header className="flex min-h-10 items-center gap-2.5 pt-2">
      {/* The favicon drawing from the design file: white globe on black, made to read small. */}
      <Image src="/logo.svg" alt="" width={32} height={32} loading="eager" className="size-9 shrink-0 rounded-lg" />
      <span className="flex flex-col leading-tight">
        <span className="text-label-lg">Mista</span>
        <span className="text-body-sm text-fg-secondary">Name cities</span>
      </span>
    </header>
  );
}
