# Bracket Clash

Create a 2-, 4-, 8-, or 16-entrant elimination bracket, share its six-character code, and vote through one matchup at a time. Entrants are paired in entry order. The host closes voting and confirms the result. Ties, including zero-vote matches, require the host to pick one of the tied entrants.

## Local development

Use Node 20.19+ and npm. The first install may download a MongoDB binary through the development-only `mongodb-memory-server` package.

```sh
npm ci
npm run dev:local
```

Open `http://127.0.0.1:10320`. This command runs one loopback Vite server and, by default, one actual local MongoDB process. Mongo uses WiredTiger and persists data under `~/.cache/bracket-clash/mongo`. Leave this supervisor running while testing. If an approved local developer Mongo is already running, supply its loopback `MONGODB_URI` to reuse it. Every connection selects only `bracket_clash_dev`. Port 27017 must be free when the script manages Mongo itself.

For a detached workspace preview, use this command in place of the foreground command.

```sh
agent-preview start --name bracket-clash --cwd "$PWD" --port 10320 --health-path / -- npm run dev:local
```

The dashboard’s **Create example tournament** button starts a real, separate bracket with four example entrants and zero ballots. The browser that creates it has the host controls.

## Verification

With the development stack running, run these commands. Integration tests connect to the same Mongo instance and clean up only the tournament IDs they inserted.

```sh
npx playwright install --with-deps chromium
npm test
npm run test:e2e
npm run check
npm run build
git diff --check
```

`MONGODB_URI` and `BRACKET_TEST_ORIGIN` may point the test runner at a different isolated **development** instance. E2E uses two independent browser contexts and verifies SSE updates without navigation, voting and host boundaries, redaction, and a Mongo-backed reload.

## Architecture and API

SvelteKit 2 and Svelte 5 render the UI and serve JSON and SSE through adapter-node. Native CSS and a self-hosted Space Grotesk subset provide the UI. The font license is in `static/fonts/OFL.txt`.

The native MongoDB driver stores one document per tournament. Votes use an atomic conditional update that verifies the active match, open status, browser identity, and ballot limit before appending a ballot and incrementing the version. Host commands replace the document only if its version still matches, retrying up to eight times. Host commands and ballots are bound to a specific match ID, so a stale command cannot affect the next match. Each committed change emits a versioned public snapshot over a process-local SSE channel. Connections get the current snapshot and heartbeats. Reconnection reads Mongo again. Run one Node instance and configure any reverse proxy to stream without buffering.

| Method | Path | Body or response |
| --- | --- | --- |
| POST | `/api/tournaments` | `{name, entrants: string[]}`, returns snapshot and sets host cookie |
| GET | `/api/tournaments/:code` | Public snapshot |
| GET | `/api/tournaments/:code/events` | SSE snapshots, with tournament version as event ID |
| POST | `/api/tournaments/:code/vote` | `{match, slot}`, with slot 0 or 1 |
| POST | `/api/tournaments/:code/host` | `{action: "close", match}` or `{action: "advance", match, winner?}` |

Read and mutation responses carry `Cache-Control: no-store`. Successful mutations return the public snapshot. Errors return `{error: string}`. The room at `/t/:code` issues the voter cookie. Open the room before using the vote API. Supply `winner` only when advancing a tie.

## Security and limitations

The app validates JSON, caps bodies at 4 KiB, and rejects every mutation with a missing or different Origin. Host capabilities are random per tournament and stored as hashes. Browsers receive HttpOnly, SameSite Strict cookies with Secure enabled over HTTPS. Losing the host cookie removes access to host controls. Each browser can host multiple tournaments. Public JSON and SSE expose scores and brackets. The room returns a private browser-specific host flag and the current browser’s voted match indices for interface state.

Browser-identity voting limits one ballot per matchup per cookie. A person can vote again with a fresh cookie or another browser. There are no accounts, email, or host recovery. Each matchup can hold up to 10,000 ballots. Tournament codes are shareable locators, and anyone with a code can view the tournament.

Creation is limited to 10 attempts per client address and 100 globally per hour; live connections are limited to four per client address and 128 globally. Live streams recycle after ten minutes and release their reservations on disconnect. Limits are process-local and reset on restart, so they are not a substitute for proxy-level abuse protection. Behind a proxy, configure the adapter's trusted client-address handling deliberately; otherwise clients can share the proxy's quota. The single application store serializes creation and caps persisted tournaments at 1,000. New tournaments expire after 30 days through a MongoDB TTL index; expiration is asynchronous. Same-browser tabs synchronize vote receipts without exposing identity tokens.

This is an initial development build, not a production release. The current dependency audit reports upstream SvelteKit/adapter advisories, including remote-functions issues; this app does not use remote functions, enhanced forms, or prerendering. Container execution has not been verified. Review dependency advisories, proxy configuration, backup/retention policy, and abuse controls before public deployment.

## Node container

`Dockerfile` builds the same adapter-node app. `compose.yaml` is a local alternative with a separate Mongo container, a named volume, and loopback-only HTTP. Run just one local stack per port. `.env.example` lists the adapter settings for manual use. Set `ORIGIN` to the exact browser-facing origin, including HTTPS behind a reverse proxy, so origin checks and cookie flags match.

Production requires a real MongoDB service. The Node build requires an explicit `MONGODB_URI` and has no in-memory database fallback. The included Compose stack is configured for local development only.
