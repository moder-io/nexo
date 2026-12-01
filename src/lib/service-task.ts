import { useCallback, useRef, useState } from 'react';

export function useServiceTask() {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = useCallback(async (operation: () => Promise<void>, fallback = 'No se pudo completar la operación.', hideError = false) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (failure) {
      setError(!hideError && failure instanceof Error ? failure.message : fallback);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, run };
}
