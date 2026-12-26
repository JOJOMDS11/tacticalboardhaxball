# HBR2 neural learning — Bazinga x3

A branch `hbr2-learning` stores the trainer, Watch replay queue and the challenge artifact consumed by the Desafio v10 page.

## Direct Watch replay

Queued replay ID: `e31c264d-60f2-424e-8855-84fe43a186d8`.

The full install bundle contains the Analyzer WebSocket collector and HBR2 ingest script. It downloads the replay using the same `select` + ID mechanism as the Watch button, then separates every match in the HBR2 file. It accepts only simultaneous 3v3 Futsal x3 Bazinga/HaxMaps matches for training. GLH/Bazinga can be used as tactical source when the stadium name matches, but GLH geometry and physics are never copied into the challenge simulator. Rejected matches are quarantined; existing feature memory is appended, not replaced.

## Neural model

The model is an MLP with 21 inputs, hidden layers 32 and 16, and six output classes: possession retention, progression, switch of play, pressure escape, turnover and threat-zone arrival. Labels are weak labels derived from observed future possession/ball transitions; they are not human annotations.

The trainer in this branch writes:
- `model.json`: trained weights and validation metrics;
- `training-report.json`: source-match filtering and training metrics;
- `challenge-scenarios.json`: scenarios in the Desafio v10 runtime schema;
- `challenge-seeds.jsonl`: scenario provenance and predictions.

The training script currently committed here uses stochastic gradient descent. The full server bundle shared for this task includes the Adam-based trainer and direct HBR2 ingestion/collection modules.

## Challenge-generation rules

- All challenge scenarios use the existing runtime structure `s.a`, `s.d`, `s.b`, `s.own`, `s.ang`.
- The generator targets the distribution Contra-ataque 10%, Dois contra um 15%, Tabela na área 14%, Virada de jogo 18%, Muralha na frente 17%, Saída sob pressão 26%.
- The target provenance split is 85% original synthetic scenarios and at most 15% replay-inspired geometric adaptations; complete replay sequences are not copied.
- Every challenge keeps the same number of players and planned action slots.
- Physics and playable geometry remain exclusively those already implemented from `BAZINGA.hbs`; replay physics is never used by the challenge engine.

## Site connection and current checkpoint state

The production `desafio-v10.html` now fetches this branch's `challenge-scenarios.json`. When a trained artifact with non-empty scenarios is present, the Desafio page loads those seeds and validates each one through its existing solver/simulation. While the artifact is empty, the page uses its local fallback and the requested category weights.

The committed `challenge-scenarios.json` is currently a placeholder with zero scenarios. The Watch replay ID is queued but has **not yet been downloaded/ingested on the VPS**, so no weights trained from that replay have been published yet.

## GitHub checkpoint publisher

The full bundle includes `publish-to-github.mjs`. It updates this branch with model weights, training report, challenge scenarios and seeds. It requires `HBR2_GITHUB_TOKEN` in the agent's server environment; never put the token in this repository or in chat.


## Two learning tracks, one publishing pipeline

The replay feature stream is consumed once by `train-neural.mjs`. It trains the existing tactical MLP and, in parallel, the technical MLP in `technical-learning.mjs`. The technical track extracts shot/pass events from ball and player trajectories, distinguishes first-touch from controlled actions, estimates body orientation from observed angle or player movement, and records a relative contact-zone proxy. Missing or ambiguous evidence is counted but is not forced into a training label.

The independent execution judge assigns `poor`, `neutral`, or `good` using:
- passes: teammate reception, interception, progression and pressure relief;
- shots: actual trajectory toward goal, target lane, release speed, defender block and estimated goalkeeper reachability;
- goalkeeper difficulty is contextual. A goal alone is not considered proof of a good shot, and a save alone is not considered proof of a bad shot.

The technical MLP is evaluated on whole matches held out from training. The 80% target requires both accuracy and balanced accuracy of at least 0.80, with at least 50 distinct matches, 10 validation matches, 1,000 labeled technique events and 100 validation events. Until all gates are met, the report stays `in_progress`; it does not claim success. This is agreement with the independent rule judge, not a claim that 80% of shots score.

## How the learned technique reaches the generator and GitHub

The trainer writes to `/var/lib/jojo-hbr2-agent/neural/`:
- `model.json` and `training-report.json`: normal tactical Neural;
- `technical-model.json`, `technique-report.json`, `technique-library.json`: technical Neural, held-out evaluation and per-technique attempt/good/neutral/poor rates with Wilson intervals;
- `challenge-scenarios.json` and `challenge-seeds.jsonl`: candidate scenarios tagged with the technical homework being explored.

When `HBR2_GITHUB_TOKEN` is present, `publish-to-github.mjs` sends all seven artifacts to this branch in one Git commit. It does not publish raw replay rows, player identities or replay IDs. A branch race leaves the local artifacts intact and reports publication as pending; no success is fabricated.

The daily and Infinite challenge workers load the technical model and technique library. The engine ranks physically valid pass/shot alternatives using measured technique families once a family has at least 30 attempts, and uses the technical MLP once it has enough independent-match evidence. It retains 20% exploration to avoid locking into one style. Every selected path is still replayed through the Bazinga simulator with active defenders and goalkeeper; technique preferences never override physical goal validation.

## Return-to-step behavior

The experimental runtime stores the real board state and drawing immediately before each simulated action. On failure it offers return with the drawing or return with the current step cleared. The admin test mode can restore steps 1–3 and the failure point. Restoring a step never awards score or changes the Bazinga field or physics.
