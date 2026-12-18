# Bracket Clash

Turn any group debate into a live single-elimination tournament. Add 2–64 contenders, share a six-character room code, and vote with friends one matchup at a time until one champion wins.

## Features

- **2–64 contenders** — type them in or paste a list; first-round byes are handled automatically.
- **No accounts needed** — guests join with a six-character code, pick a display name, and shuffle an avatar.
- **Live matchup voting** — updates stream in real time over Server-Sent Events, and vote counts stay hidden until the round closes.
- **Host controls** — set a matchup timer or close voting when everyone has voted.
- **Tiebreakers** — the host picks the winner by default. Choose **Random selection** to have the app break ties automatically, including 0–0 draws.
- **Interactive demo** — try a simulated tournament in the browser at `/demo` without creating a room.

## Self-Hosting (Docker Compose)

```sh
cp .env.example .env   # optional: customize PORT (defaults to 4187)
docker compose up -d --build
```

Then open `http://localhost:4187` (or `http://<your-server-ip>:4187` on your LAN).

### Reverse proxy / HTTPS

If you run Bracket Clash behind an HTTPS reverse proxy (Caddy, Nginx, Traefik, Cloudflare Tunnel):

1. Set `ORIGIN=https://your-domain.example` in `.env` (or configure `PROTOCOL_HEADER` and `HOST_HEADER` — see [`.env.example`](.env.example)).
2. Disable proxy response buffering on `/api/tournaments/*/events` so Server-Sent Events stream immediately.

## Local Development

Requires **Node.js 20.19+** and npm.

```sh
npm ci
npm run dev:local
```

Open `http://127.0.0.1:10320`. By default, `dev:local` starts Vite alongside a local MongoDB instance managed by `mongodb-memory-server` (persisted under `~/.cache/bracket-clash/mongo`). Set `MONGODB_URI` to use an existing local MongoDB instead.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev:local` | Start Vite dev server + managed local MongoDB |
| `npm run check` | Run SvelteKit sync and `svelte-check` typechecking |
| `npm test` | Run unit and integration tests |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run build` | Build the production Node server into `build/` |

## Tech Stack

- **App:** SvelteKit 2, Svelte 5, TypeScript (`@sveltejs/adapter-node`)
- **Database:** MongoDB (rooms auto-expire after 30 days via a TTL index)
- **Styling:** Custom CSS with self-hosted fonts ([`static/fonts/OFL.txt`](static/fonts/OFL.txt))

## License

[MIT](LICENSE)
