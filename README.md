# JOJO Haxball — Tactical Board & Replay Studio

**Live: [tacticalboardhaxball.netlify.app](https://tacticalboardhaxball.netlify.app/)** — free, runs in the browser, nothing to install.

Draw the play before the match, then open the replay after it and see what actually happened. That's the whole idea.

- **Tactical Board** — move the players, draw arrows and zones, set up set pieces, share the board with a link.
- **Replay Studio** — drop in a `.hbr2` file and review it frame by frame, with annotations on top of the play.
- **Challenge** — a 3v3 mode built on the Bazinga stadium (current game version: **V24**). Modo Infinito and the ranking run through the rooms API.

Feito para quem joga Haxball a sério no Brasil: monta a jogada, revisa o replay com o time e discute em cima da imagem, não de memória.

Türk oyuncular için de ücretsizdir, tarayıcıdan açılır.

## What's inside

| Path | What it is |
| --- | --- |
| `index.html`, `main.js` | Main app and Tactical Board |
| `src/replay/` | Replay playback, rendering, analysis, annotations |
| `src/replay-layout.js`, `src/replay-layout.css` | Replay Studio layout |
| `public/challenge-app.js` | Loader for the Challenge tab |
| `public/desafio-v13.html` | Page served to the Challenge tab; current content is V24 |
| `desafio-v24.html` | Source file of the V24 version |
| `robo-replays/desafio-v13.html` | Audit copy, kept in sync with the published page |
| `BAZINGA.hbs` | Bazinga stadium and physics reference |
| `server/` | Rooms, profiles and ranking API |
| `deploy/` | VPS install and update scripts |
| `replays/`, `robo-replays/dataset/` | HBR2 samples and replay data |
| `docs/` | Technical docs and visual identity |

## Run it locally

Needs **Node.js 24** (same version Netlify builds with).

```bash
npm ci
npm run dev
```

Production build:

```bash
npm run build
```

Vite outputs the site to `dist/`. The build also fetches the limited set of assets the Replay Studio uses.

### Rooms API

The Node service runs on its own:

```bash
npm run start:rooms
```

For local work set `VITE_ROOMS_API_URL=http://127.0.0.1:3400`. The committed `.env.production` only holds the public API address, no credentials.

## Tests

```bash
npm run test:ui
npm run test:challenge-ranking
npm run test:rooms
npm run test:replay
npm run test:renderer
npm run test:annotations
npm run test:replay-gif
```

Run the tests for the area you touched before publishing anything.

## Deploy

- **Site:** Netlify builds the `main` branch with `npm run build`.
- **VPS:** the rooms API is updated separately. A site commit does not restart or change the VPS service.

VPS runtime updates are documented in `deploy/`. The API only reads `tactical-knowledge.json` from the HBR2 memory (ACL restricted to the `www-data` user) and writes pseudonymized per-account history to `ROOMS_DATA_DIR/hbr2-infinite-history/`. From the service folder, the update script is:

```bash
sudo bash deploy/update-rooms-runtime.sh
```

## Security and data

- Never commit tokens, passwords, private keys, cookies or env files with credentials.
- Don't publish other people's replays without permission.
- Keep runtime data, backups and credentials outside this repo.
- `BAZINGA.hbs` is the field/physics reference for the Challenge; changing it needs review and its own tests.

## Daily HBR2 model cycle

HBR2 keeps daily tactical snapshots in `modelos-desafio/`. Each snapshot has the candidate model, a report of what was observed and the comparative evaluation. The generator only switches to a new snapshot after a favorable benchmark and human approval. See [docs/hbr2-daily-model-cycle.md](docs/hbr2-daily-model-cycle.md) for setup, publishing and approval commands.
