import test from "node:test";
import assert from "node:assert/strict";
import { inventoryQuestionsRemaining } from "../supabase/functions/practice-inventory-worker/inventory-state.js";

test("a reclaimed job resumes after a worker crash without regenerating staged drafts", () => {
  assert.equal(inventoryQuestionsRemaining(100, 0, 20), 80);
  assert.equal(inventoryQuestionsRemaining(100, 12, 20), 68);
});

test("a fully staged job waits for human review instead of generating more questions", () => {
  assert.equal(inventoryQuestionsRemaining(100, 0, 100), 0);
  assert.equal(inventoryQuestionsRemaining(100, 100, 0), 0);
});

test("a rejected question is excluded so only the missing replacement is generated", () => {
  // The caller supplies approved and pending counts; rejected links are not
  // included in either count, so the missing target is replenished.
  assert.equal(inventoryQuestionsRemaining(5, 2, 0), 3);
});

test("new drafts staged in the current run are included in the remaining count", () => {
  assert.equal(inventoryQuestionsRemaining(100, 10, 20, 5), 65);
});

test("invalid counters fail closed", () => {
  assert.throws(() => inventoryQuestionsRemaining(10, -1, 0), /non_negative_integers/);
  assert.throws(() => inventoryQuestionsRemaining(10, 0.5, 0), /non_negative_integers/);
});
