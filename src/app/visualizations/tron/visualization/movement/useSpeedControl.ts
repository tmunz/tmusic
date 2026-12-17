import { useTronStore } from '../state/TronStore';

// Reads the speeds when asked instead of subscribing to them: they change on every frame, and a
// subscription would re-render the caller just as often.
export const useSpeedControl = (id: string) => {
  const updateActualSpeed = (delta: number, acceleration: number, deceleration: number) => {
    const { characters, updateSpeed } = useTronStore.getState();
    const speed = characters[id]?.speed;
    if (!speed) return;
    const { actual, target } = speed;
    let newActual = actual;

    if (actual < target) {
      newActual = Math.min(target, actual + acceleration * delta);
    } else if (actual > target) {
      newActual = Math.max(target, actual - deceleration * delta);
    }

    if (newActual !== actual) {
      updateSpeed(id, newActual);
    }
  };

  return {
    updateActualSpeed,
  };
};
