import RoomEntry from "@/components/RoomEntry";
import YourRooms from "@/components/YourRooms";
import { BrandHeader, screenClass } from "@/components/ui";

export default function Home() {
  return (
    <>
      <main className={`${screenClass} gap-5`}>
        <BrandHeader />
        <h1 className="font-heading text-heading-md font-bold">Hey you!</h1>
        <YourRooms />
        <RoomEntry />
        {/* The v1 solo game is hidden for now. It still lives in components/Game.tsx. */}
      </main>
      <footer className="mt-auto py-4 text-center text-caption-default text-fg-secondary">
        City data:{" "}
        <a href="https://www.geonames.org/" className="underline">
          GeoNames
        </a>{" "}
        (CC BY 4.0)
      </footer>
    </>
  );
}
