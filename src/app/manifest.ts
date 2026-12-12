import type { MetadataRoute } from "next";
import { DESCRIPTION, PAGE_COLOUR, SITE_NAME } from "@/lib/site";

// Names and icons for "Add to Home Screen". No display: "standalone" on purpose: on iPhone that
// gets its own storage, so a player opening it would not find their seat.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: DESCRIPTION,
    start_url: "/",
    theme_color: PAGE_COLOUR,
    background_color: PAGE_COLOUR,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
