export const clampLevel = (value: number, maximum = 1): number =>
  Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : 0;
