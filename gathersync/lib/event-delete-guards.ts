export function normalizeEventId(eventId: unknown): string {
  if (typeof eventId !== 'string') {
    const received = Array.isArray(eventId) ? 'array' : typeof eventId;
    throw new Error(`Expected eventId to be a string, received ${received}`);
  }

  const trimmed = eventId.trim();
  if (!trimmed) {
    throw new Error('Expected eventId to be a non-empty string');
  }

  return trimmed;
}

export function shouldSkipCloudEventForPendingDelete(
  eventId: string,
  pendingDeleteIds: ReadonlySet<string>
): boolean {
  return pendingDeleteIds.has(eventId);
}

type TombstonedEvent = {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
};

/**
 * Merge a cloud or local update without letting an older payload clear a newer deletion.
 * A newer incoming updatedAt may explicitly undelete; otherwise the stored tombstone stays.
 */
export function mergeStoredEventUpdate<T extends TombstonedEvent>(
  stored: T,
  changes: Partial<T>
): { event: T; keptTombstone: boolean } {
  const explicitClear =
    Object.prototype.hasOwnProperty.call(changes, 'deletedAt') && !changes.deletedAt;
  const incomingStamp = changes.updatedAt ? new Date(changes.updatedAt).getTime() : Number.NaN;
  const tombstoneStamp = stored.deletedAt ? new Date(stored.deletedAt).getTime() : Number.NaN;

  if (
    stored.deletedAt &&
    explicitClear &&
    !Number.isNaN(tombstoneStamp) &&
    (Number.isNaN(incomingStamp) || incomingStamp <= tombstoneStamp)
  ) {
    return { event: stored, keptTombstone: true };
  }

  const merged = {
    ...stored,
    ...changes,
    id: stored.id,
    createdAt: stored.createdAt,
    updatedAt: changes.updatedAt || stored.updatedAt,
  } as T;

  if (stored.deletedAt && !explicitClear) {
    merged.deletedAt = stored.deletedAt;
  }

  return { event: merged, keptTombstone: false };
}
