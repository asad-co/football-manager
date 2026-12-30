# Touchline Manager

An offline, single-player football manager. Every player, club, nation and league is invented.

## Play

    npm install      # first time only
    npm start        # builds, then opens http://localhost:5180

During a match:

| Key | |
| --- | --- |
| Space | Pause and continue |
| C | Next camera |
| ← → | Previous or next team style |
| ↑ ↓ | Previous or next formation |
| T | Show or hide commentary, tactics, subs and stats |
| F | Full screen on and off |
| Esc | Menu: speed, camera, sound, frame rate, skip to the end |

Saves live in your browser's storage for that address, so keep using the same browser.

## How it fits together

| File | What it does |
| --- | --- |
| `src/model.ts` | Positions, player types, ratings, formations, styles, countries, competition names, calendar |
| `src/names.ts` | Invented names, nations and the 120 clubs |
| `src/world.ts` | Generates players, fixtures, line-ups and tables |
| `src/engine.ts` | The match itself. Your matches and the rest of your division's league matches are played here |
| `src/comps.ts` | Cups, super cups, continental competitions, qualification and all prize money |
| `src/market.ts` | Transfers, offers and AI clubs' deals |
| `src/season.ts` | Money, fitness, promotion, ageing, youth players, and quick results for every other match |
| `src/migrate.ts` | Upgrades saves from the old one-country version |
| `src/ui/pitch3d.ts` | The 3D match view (three.js). It only draws, so it can't change a result |
| `src/ui/officials.ts` | Referee, assistants and fourth official: where they run and what they signal |
| `src/ui/sound.ts` | Crowd, whistles and kicks, all generated in the browser |
| `src/ui/voice.ts`, `src/ui/lines.ts` | The commentator: what to say and when. Plays the recordings in `public/voice` |
| `src/ui/moves.ts` | How bodies move in 3D: running styles, kicks, headers, tackles, falls, throw-ins, saves |
| `src/main.ts`, `src/ui/` | Screens and the live match view |

## Checks

    npm run balance               # average goals, shots, upsets, style strength
    npx tsx scripts/sliders.ts    # effect of each tactic slider alone
    npx tsx scripts/restarts.ts   # are players in position at kick-offs, corners and free kicks?
    npm run seasons               # competitions, finances, squads and ageing over 10 seasons
    npx tsx scripts/lengths.ts    # do 3, 5, 10 and 20 minute matches give similar results?
    npx tsx scripts/calib.ts      # fits the quick results to the match engine

Each uses several CPU cores and takes about a minute. Set `N` or `LANES` to change the sample size or core count.

## Commentary recordings

`public/voice` holds a recording of every line, club and surname, made in advance with the Kokoro voice model (Apache 2.0), so the game needs no internet or speech software. If you change `src/ui/lines.ts`, or any club or surname, make them again: see `scripts/voice/make.mjs`. A name without a recording is skipped, not mispronounced.
