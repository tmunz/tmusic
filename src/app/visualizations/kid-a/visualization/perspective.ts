/** The main foreground cuts in the square cover converge slightly right of centre. */
export const COVER_SIZE = 640;
export const COVER_HORIZON = 460 / COVER_SIZE;
/** The upper ends of the foreground cuts, where the cover's grey ground band stops. */
export const COVER_GROUND_END = 555 / COVER_SIZE;

export const coverVanishingPoint = (width: number, height: number) => ({
  x: 0.5 + ((363 - COVER_SIZE / 2) * height) / (COVER_SIZE * width),
  y: COVER_HORIZON,
});

/** Use the cover's vertical scale for both axes so widescreen views preserve the painted angles. */
export const foregroundViewBox = (width: number, height: number): string => {
  const span = (width / height) * COVER_SIZE;
  return `${(COVER_SIZE - span) / 2} 0 ${span} ${COVER_SIZE}`;
};
