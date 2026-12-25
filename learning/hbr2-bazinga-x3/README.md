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
