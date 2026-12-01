export async function refreshAfterChange<T>(
  change: () => Promise<unknown>,
  read: () => Promise<T>,
  show: (snapshot: T) => void,
  invalidate: () => void,
  onRefreshFailure?: () => void,
) {
  await change();
  invalidate();
  let snapshot: T;
  try {
    snapshot = await read();
  } catch {
    if (onRefreshFailure) {
      onRefreshFailure();
      return;
    }
    throw new Error('El servidor confirmó el cambio. Vuelve a consultar para ver el estado actualizado.');
  }
  show(snapshot);
}
