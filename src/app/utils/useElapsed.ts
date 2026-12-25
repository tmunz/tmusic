import { useCallback, useEffect, useRef } from 'react';

/**
 * Seconds that passed while `active`, standing still in between. Returns a getter to call where the value is used
 * (e.g. every frame in getUniforms): a state that changed every frame would re-render the component, and rebuild its
 * shader material, 60 times a second.
 */
export function useElapsed(active: boolean): () => number {
  const lastStartRef = useRef<number | null>(active ? Date.now() : null);
  const frozenElapsedRef = useRef<number>(0);

  useEffect(() => {
    if (active) {
      lastStartRef.current = Date.now();
    } else if (lastStartRef.current !== null) {
      frozenElapsedRef.current += (Date.now() - lastStartRef.current) / 1000;
      lastStartRef.current = null;
    }
  }, [active]);

  return useCallback(
    () => frozenElapsedRef.current + (lastStartRef.current !== null ? (Date.now() - lastStartRef.current) / 1000 : 0),
    []
  );
}
