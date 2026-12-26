/** The level of a band in normal music, by its place across the spectrum (0 the lowest band, 1 the highest): the bass
 * is always louder than the treble. The median of five normal tracks. */
export const typicalLevel = (place: number) => 0.25 + 0.365 * Math.exp(-place / 0.33);

/** How much louder each band is than in normal music (below 0: quieter), row by row, the newest sample first. */
export const loudness = (samples: Float32Array[]): Float32Array => {
  const bands = samples[0]?.length ?? 0;
  const typical = Float32Array.from({ length: bands }, (_, band) => typicalLevel((band + 0.5) / bands));
  const louder = new Float32Array(samples.length * bands);
  samples.forEach((sample, row) => {
    for (let band = 0; band < bands; band++) louder[row * bands + band] = (sample[band] ?? 0) - typical[band];
  });
  return louder;
};
