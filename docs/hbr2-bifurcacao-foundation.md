# HBR2 Bifurcação — isolated foundation

This feature is intentionally separate from the active THOR mission and the existing technical learner.

## Current implementation boundary

- `worker/bif-preference.mjs` builds an **unapproved candidate only** from confirmed Bifurcação training votes.
- The 50-vote cadence counts all five training labels. Only explicit A/B choices become pairwise logistic-regression examples; "both good", "both bad", and "equivalent" are never guessed into A/B labels.
- The candidate is returned as data and is not written to `models/active.json`, `tactical-knowledge.json`, or any existing model path.
- Activating a candidate requires a separate explicit owner approval workflow, which is not implemented here.

## Not yet implemented

No scenario generation, six-player controller, continuous physics stepper, vote API, persistence, authentication proxy, UI, timer, or VPS deployment is included in this foundation commit. These must not be represented as operational until independently implemented and tested.

## Safety invariants

- Do not modify the Bazinga x3 physics or the active v14 mission.
- Do not reuse the existing technical labels `poor/neutral/good`.
- Never write to existing active model or tactical knowledge files.
- The future vote store must be isolated, private, append-only, and protected independently of the room server.
- No scripted fallback may be presented as autonomous THOR behavior.
