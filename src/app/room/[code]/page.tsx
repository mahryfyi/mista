import { Suspense } from "react";
import type { Metadata } from "next";
import Room from "@/components/Room";
import { OPEN_GRAPH } from "@/lib/site";

// The same for every room, so it is in the first response: chat apps don't wait for more.
export const metadata: Metadata = {
  title: "Game room · Mista",
  robots: { index: false }, // rooms are private: keep them out of search results
  openGraph: { ...OPEN_GRAPH, title: "Join my game on Mista" },
};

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
