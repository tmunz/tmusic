import { useSyncExternalStore } from 'react';

/** The same width as in the @media rules of CollapsibleMenubarItem.css and SettingsComponent.css. */
const SMALL_SCREEN = '(max-width: 768px)';

const query = () => window.matchMedia?.(SMALL_SCREEN);

const subscribe = (onChange: () => void) => {
  const smallScreen = query();
  smallScreen?.addEventListener('change', onChange);
  return () => smallScreen?.removeEventListener('change', onChange);
};

export const useSmallScreen = (): boolean => useSyncExternalStore(subscribe, () => query()?.matches ?? false);
