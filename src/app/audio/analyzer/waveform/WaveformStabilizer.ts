// Points compared per candidate window; more adds cost but hardly any stability
const COMPARISON_POINTS = 128;
// Upper bound of candidate windows, keeps the search around 1ms for large frames
const MAX_CANDIDATES = 4096;

/**
 * Finds the window of `reference.length` samples in `buffer` that continues `reference` best (highest correlation),
 * like the trigger of an oscilloscope. Consecutive frames of a sustained sound then show the same phase instead of
 * arbitrary ones, which otherwise look like several lines drawn at once.
 * Searches from the newest window backwards and returns the newest one if nothing correlates (e.g. silence).
 */
export function findStableOffset(buffer: Float32Array, reference: Float32Array): number {
  const frameSize = reference.length;
  const newest = buffer.length - frameSize;
  if (frameSize === 0 || newest <= 0) return 0;

  const stride = Math.max(1, Math.floor(frameSize / COMPARISON_POINTS));
  const oldest = Math.max(0, newest - MAX_CANDIDATES);
  let bestOffset = newest;
  let bestScore = 0;

  for (let offset = newest; offset >= oldest; offset--) {
    let score = 0;
    for (let i = 0; i < frameSize; i += stride) {
      score += buffer[offset + i] * reference[i];
    }
    if (score > bestScore) {
      bestScore = score;
      bestOffset = offset;
    }
  }
  return bestOffset;
}
