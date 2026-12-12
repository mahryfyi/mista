import { Suspense } from "react";
import Room from "@/components/Room";

// With Cache Components on, reading `params` has to sit under <Suspense>, so the
// page itself is a thin shell and the part that reads the URL is wrapped.
export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<main className="p-10 text-center text-fg-secondary">Loading…</main>}>
      <RoomFromUrl params={params} />
    </Suspense>
  );
}

async function RoomFromUrl({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Room code={code.toUpperCase()} />; // codes are uppercased everywhere
}
