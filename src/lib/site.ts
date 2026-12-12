// Words used by the page tags, link previews and the manifest. Kept in one place so they match.
export const SITE_NAME = "Mista";
export const HOME_TITLE = "Mista · Name cities";
export const DESCRIPTION =
  "Name a city that starts with the last letter of the one before. Play with friends on your phones.";
export const PAGE_COLOUR = "#f5f5f5"; // the page background, for the phone's browser bar

// A page that sets its own openGraph replaces the whole object, so pages start from this.
export const OPEN_GRAPH = { siteName: SITE_NAME, type: "website", locale: "en_GB", description: DESCRIPTION } as const;
