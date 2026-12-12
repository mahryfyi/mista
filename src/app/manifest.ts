import type { MetadataRoute } from "next";

// Names and icons for "Add to Home Screen". No display: "standalone" on purpose: on iPhone that
// gets its own storage, so a player opening it would not find their seat.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mista",
    short_name: "Mista",
    description: "A chain game of city names",
    start_url: "/",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
