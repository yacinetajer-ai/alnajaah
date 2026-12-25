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
/**
 * Require two distinct configured models before claiming a job: one generator
 * and one independent verifier. This avoids consuming a retry when only
 * duplicate model IDs are present in multiple provider records.
 */
export function hasIndependentProviderPair(providers) {
  if (!Array.isArray(providers)) return false;
  return providers.some((left, index) =>
    providers.some((right, otherIndex) =>
      index !== otherIndex &&
      left?.id !== right?.id &&
      typeof left?.model_id === "string" &&
      left.model_id.length > 0 &&
      typeof right?.model_id === "string" &&
      right.model_id.length > 0 &&
      left.model_id !== right.model_id
    )
  );
}
