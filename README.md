# Mista

A chain game of city names, played with friends, each on their own phone.

## How to play

- One player creates a room and shares the code or link. The host presses **Start**. Friends can still join after that.
- The game opens with a random letter. Each city must start with the last letter of the one before. Rare letters are skipped: the game steps back to the letter before.
- A city can only be used once, and it needs its current spelling: an old one such as Kiev gets the suggested Kyiv.
- Everyone has three lives. Passing or being skipped costs one. A player who is stuck for 30 seconds can be skipped.
- Out of lives, you watch. The last player with lives wins.
- You can leave, the host can end the game, and a lost seat can be won back if another player approves.

## Run it locally

You need Node 20.9 or newer, a [Supabase](https://supabase.com) project and a free [GeoNames](https://www.geonames.org/login) account with web services enabled.

1. Install the packages:

   ```bash
   npm install
   ```

2. Run `supabase/schema.sql` in the Supabase SQL editor. It is safe to run again after an update and keeps your data.

3. Create `.env.local` (never committed):

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   SUPABASE_SECRET_KEY=
   GEONAMES_USERNAME=
   # Optional: addresses allowed to load the dev server, such as a phone on the same Wi-Fi
   DEV_ORIGINS=
   ```

4. Start the app and open [localhost:3000](http://localhost:3000):

   ```bash
   npm run dev
   ```

To deploy on Vercel, add the same four required variables to the project.

## City names

Names are checked against GeoNames as you play. If GeoNames can't be reached, the game falls back to `public/cities.json`.

That list is committed, so you only need to rebuild it to update the data. Download [cities1000.zip](https://download.geonames.org/export/dump/cities1000.zip), unzip `cities1000.txt` into `data/`, then run:

```bash
npm run build:cities
```

## Built with

Next.js, React, TypeScript, Tailwind CSS, [Mahry DS](https://www.npmjs.com/package/@mahry/ds) and Supabase (database and live updates).

## Credits

City data from [GeoNames](https://www.geonames.org/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
