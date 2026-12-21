/**
 * Compute the portion of an inventory job that still needs a new draft.
 * Published questions and already-staged drafts both satisfy generation work;
 * rejected questions do not. Kept pure so worker recovery can be regression-tested.
 */
export function inventoryQuestionsRemaining(requestedCount, approvedCount, pendingCount, newlyStagedCount = 0) {
  const values = [requestedCount, approvedCount, pendingCount, newlyStagedCount];
  if (values.some(value => !Number.isSafeInteger(value) || value < 0)) {
    throw new TypeError("inventory_counts_must_be_non_negative_integers");
  }
  return Math.max(0, requestedCount - approvedCount - pendingCount - newlyStagedCount);
}
