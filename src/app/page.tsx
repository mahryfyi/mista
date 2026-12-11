import Game from "@/components/Game";
import RoomEntry from "@/components/RoomEntry";

export default function Home() {
  return (
    <>
      <RoomEntry />
      <Game />
      <footer className="py-4 text-center text-xs text-zinc-500">
        City data:{" "}
        <a href="https://www.geonames.org/" className="underline">
          GeoNames
        </a>{" "}
        (CC BY 4.0)
      </footer>
    </>
  );
}
