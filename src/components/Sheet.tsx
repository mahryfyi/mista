"use client";

import { useEffect, useRef, type ReactNode } from "react";

// A bottom sheet on the browser's own <dialog>: it traps focus and dims the page by itself.
// `onDismiss` is Escape or a tap on the dimmed part.
export default function Sheet({
  open,
  onDismiss,
  labelledBy,
  children,
}: {
  open: boolean;
  onDismiss: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
    // Next keeps pages you've left alive but hidden: don't leave a modal open in one.
    return () => node.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        onDismiss();
      }}
      // A click on the dimmed backdrop lands on the dialog itself.
      onClick={(e) => e.target === dialog.current && onDismiss()}
      aria-labelledby={labelledBy}
      className="mx-auto mb-0 mt-auto w-full max-w-md rounded-t-2xl bg-container-high p-0 text-fg-primary backdrop:bg-black/45"
    >
      <div className="flex flex-col gap-3 px-5 py-6">{children}</div>
    </dialog>
  );
}
