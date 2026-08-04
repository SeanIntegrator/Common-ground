# Common Ground

Two people open the same link and mark up a world map. Click a country once for "I'd go",
twice for "I've already been", a third time to clear it. Countries you both want turn
striped, and anywhere one of you has already been is called out so the other stops
suggesting it. Picks are stored as a plain JSON file per board.

No dependencies, no database, no build step.

## Run it

```bash
npm start
# → http://localhost:3000
```

Open the page, pick a side (Traveller A or B), hit **Copy invite link**, send it to the
other person. They open it and pick the other side. Clicks sync live over SSE.

The Mapbox public token is set at the top of `server.js`. Swap it there, or override it
with a `MAPBOX_TOKEN` env var. If neither is set, the page asks each visitor for their own
token and keeps it in their browser.

## Deploy

Anything that runs Node and gives you a `PORT` works.

- **Render / Railway / Fly.io** — point it at the repo, build command none, start command
  `node server.js`. Free tiers have ephemeral disks, so a
  restart wipes `data/`. Fine for a demo; mount a volume at `/data` and set `DATA_DIR=/data`
  if you want picks to survive.
- **A box you already have** — `node server.js` behind nginx or a Cloudflare tunnel.

Restrict the Mapbox token to your deployed URL in the Mapbox account settings before sharing.

## How it fits together

```
server.js          ~150 lines. Serves public/, four JSON endpoints, one SSE stream.
public/index.html  The whole client — map, UI, styles.
data/<board>.json  { a: { yes: ["JP"], no: ["FR"] },
                     b: { yes: ["JP"], no: [] },
                     travellers: { a: "Sean", b: "Alex" },
                     names: { JP: "Japan", FR: "France" } }
```

Each traveller gets a `yes` list (would go) and a `no` list (already been); a country sits
in at most one of them. Boards saved before visited lists existed are read with their old
array of codes as the `yes` list. Traveller display names live in `travellers` so the second
person can see who's already claimed a side.

Boards are the `?room=` slug in the URL, generated on first visit. Anyone with the link can
edit that board, so treat the link as the password.

Endpoints, if you want to poke at it:

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/state?room=x` | — |
| GET | `/api/events?room=x` | SSE stream of state |
| POST | `/api/claim?room=x` | `{ side: "a", name: "Sean" }` |
| POST | `/api/mark?room=x` | `{ side: "a", code: "JP", name: "Japan", mark: "yes" }` |
| POST | `/api/clear?room=x` | `{ side: "a" }` or `{ side: "all" }` |

`mark` is `"yes"`, `"no"`, or `null` to unmark. Clearing a side empties both of its lists but
keeps the traveller's display name.

## Notes on the map

Countries come from the `mapbox.country-boundaries-v1` tileset, filtered to the US worldview
with disputed areas dropped so each country is a single polygon.

Each traveller has two shades of one colour: a light one for places they'd go and a dark one
for places they've been. Where both travellers have marked the same country the fill is a
canvas-generated stripe pattern of their two inks rather than a third colour — the inks
literally sitting on top of each other. That gives four striped combinations: both light
(you both want it), both dark (you've both been), and the two mixes where one of you wants
somewhere the other has already seen.
