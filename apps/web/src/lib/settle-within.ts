/**
 * The promise's value, or null once `budgetMs` has passed. The work is not
 * cancelled: it keeps running, so whatever it caches still serves later calls.
 */
export async function settleWithin<T>(
  promise: Promise<T>,
  budgetMs: number,
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), budgetMs);
  });
  try {
    return await Promise.race([promise, expired]);
  } finally {
    clearTimeout(timer);
  }
}
