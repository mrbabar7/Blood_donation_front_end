/** The result of `work`, or `fallback` when that takes longer than `ms`. A failure is passed on. */
export function within<T>(ms: number, work: Promise<T>, fallback: T): Promise<T> {
  return new Promise((resolve, reject) => {
    const late = setTimeout(() => resolve(fallback), ms);
    work.then(resolve, reject).finally(() => clearTimeout(late));
  });
}
