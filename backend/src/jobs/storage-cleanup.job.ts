import { prisma } from '../db/prisma';
import { getStorage } from '../storage/storage.service';
import { logger } from '../utils/logger';

const INTERVAL_MS = 5 * 60 * 1000;
const BATCH_SIZE = 100;

let interval: NodeJS.Timeout | null = null;
let catchUp: NodeJS.Timeout | null = null;
let running = false;

const retryAt = (attemptCount: number): Date => {
  const delay = Math.min(24 * 60 * 60 * 1000, 60_000 * 2 ** Math.min(attemptCount, 10));
  return new Date(Date.now() + delay);
};

export const persistStorageCleanup = async (storageKey: string): Promise<bigint> => {
  const job = await prisma.storageCleanupJob.upsert({
    where: { storageKey },
    create: { storageKey },
    update: { nextAttemptAt: new Date(), lastError: null },
    select: { id: true },
  });
  return job.id;
};

export const processStorageCleanup = async (jobId: bigint): Promise<void> => {
  const job = await prisma.storageCleanupJob.findUnique({ where: { id: jobId } });
  if (!job) return;

  try {
    await getStorage().delete(job.storageKey);
    await prisma.storageCleanupJob.deleteMany({ where: { id: job.id } });
  } catch (error) {
    const attemptCount = job.attemptCount + 1;
    await prisma.storageCleanupJob
      .update({
        where: { id: job.id },
        data: {
          attemptCount,
          lastError: (error instanceof Error ? error.message : String(error)).slice(0, 500),
          nextAttemptAt: retryAt(attemptCount),
        },
      })
      .catch((queueError: unknown) => {
        logger.error(
          { err: queueError, key: job.storageKey },
          'could not persist storage cleanup retry',
        );
      });
    logger.warn(
      { err: error, key: job.storageKey, attemptCount },
      'storage cleanup failed; it will be retried',
    );
  }
};

export const runStorageCleanupJob = async (): Promise<void> => {
  if (running) return;
  running = true;
  try {
    const jobs = await prisma.storageCleanupJob.findMany({
      where: { nextAttemptAt: { lte: new Date() } },
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
      take: BATCH_SIZE,
      select: { id: true },
    });
    for (const job of jobs) await processStorageCleanup(job.id);
  } catch (error) {
    logger.error({ err: error }, 'storage cleanup job failed');
  } finally {
    running = false;
  }
};

export const startStorageCleanupJob = (): void => {
  if (interval) return;
  catchUp = setTimeout(() => void runStorageCleanupJob(), 15_000);
  catchUp.unref();
  interval = setInterval(() => void runStorageCleanupJob(), INTERVAL_MS);
  interval.unref();
  logger.info({ everyMs: INTERVAL_MS }, 'storage cleanup retry job scheduled');
};

export const stopStorageCleanupJob = (): void => {
  if (interval) clearInterval(interval);
  if (catchUp) clearTimeout(catchUp);
  interval = null;
  catchUp = null;
};
