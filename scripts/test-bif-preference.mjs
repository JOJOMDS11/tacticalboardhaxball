import test from "node:test";
import assert from "node:assert/strict";
import { buildBifPreferenceCandidate, predictBifPreference } from "../worker/bif-preference.mjs";

const vote = (choice, n) => ({
  status: "confirmed", purpose: "train", choice,
  featureDelta: { forwardProgress: n % 2 ? 1 : -1, turnoverRisk: n % 2 ? -0.5 : 0.5 }
});

test("requires 50 confirmed training votes", () => {
  const result = buildBifPreferenceCandidate(Array.from({length: 49}, (_, i) => vote(i % 2 ? "A" : "B", i)));
  assert.equal(result.ok, false);
  assert.equal(result.reason, "training_vote_threshold_not_reached");
});

test("non-pairwise labels count toward cadence but are not converted to A/B", () => {
  const votes = [...Array.from({length: 40}, (_, i) => vote(i % 2 ? "A" : "B", i)),
    ...Array.from({length: 10}, () => vote("both_good", 0))];
  const result = buildBifPreferenceCandidate(votes, {date:"2026-12-27", modelId:"test-candidate"});
  assert.equal(result.ok, true);
  assert.equal(result.candidate.pairwiseVotes, 40);
  assert.equal(result.candidate.confirmedTrainingVotes, 50);
  assert.equal(result.candidate.approved, false);
});

test("candidate prediction is finite and explicitly candidate-only", () => {
  const votes = Array.from({length: 50}, (_, i) => vote(i % 2 ? "A" : "B", i));
  const result = buildBifPreferenceCandidate(votes, {date:"2026-12-27"});
  assert.equal(result.ok, true);
  const prediction = predictBifPreference(result.candidate, {forwardProgress:1, turnoverRisk:-0.5});
  assert.ok(prediction.probabilityA >= 0 && prediction.probabilityA <= 1);
  assert.equal(prediction.candidateOnly, true);
});

test("invalid and incomplete records are rejected safely", () => {
  assert.throws(() => buildBifPreferenceCandidate(null), /votes must be an array/);
  assert.throws(() => predictBifPreference({}, {}), /invalid/);
});
