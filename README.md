# Common Ground

Two people open the same link, each click countries they'd travel to, and the countries
you both picked turn striped. Picks are stored as a plain JSON file per board.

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
server.js          ~140 lines. Serves public/, four JSON endpoints, one SSE stream.
public/index.html  The whole client — map, UI, styles.
data/<board>.json  { a: ["JP"], b: ["JP","PT"], names: { JP: "Japan" } }
```

Boards are the `?room=` slug in the URL, generated on first visit. Anyone with the link can
edit that board, so treat the link as the password.

Endpoints, if you want to poke at it:

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/state?room=x` | — |
| GET | `/api/events?room=x` | SSE stream of state |
| POST | `/api/toggle?room=x` | `{ side: "a", code: "JP", name: "Japan" }` |
| POST | `/api/clear?room=x` | `{ side: "a" }` or `{ side: "all" }` |

## Notes on the map

Countries come from the `mapbox.country-boundaries-v1` tileset, filtered to the US worldview
with disputed areas dropped so each country is a single polygon. The overlap fill is a
canvas-generated stripe pattern of both travellers' colours rather than a third colour — the
two inks literally sitting on top of each other.
