export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1_000;
export const TRASH_PURGE_HOUR_UTC = 3;

export function nextTrashPurgeAt(deletedAt: number, now = Date.now()): number {
  const targetAt = Math.max(deletedAt + TRASH_RETENTION_MS, now);
  const targetDate = new Date(targetAt);
  const scheduledAt = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate(),
    TRASH_PURGE_HOUR_UTC,
  );

  return scheduledAt > targetAt ? scheduledAt : scheduledAt + 24 * 60 * 60 * 1_000;
}
