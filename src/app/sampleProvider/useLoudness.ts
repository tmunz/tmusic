import { loudness } from './loudness';
import { SampleProvider } from './SampleProvider';
import { useMusic } from './useMusic';
import { useSampleProviderTexture } from './useSampleProviderTexture';

/** GLSL: `louder(age, place)` is how much louder than in normal music a place of the spectrum (0 the lowest, 1 the
 * highest) was at an age (0 the newest sample, 1 the oldest). `music` goes from 0 (the cover as it is) to 1. */
export const LOUDNESS_GLSL = `
  uniform sampler2D loudness;
  uniform vec2 history;
  uniform float lag;
  uniform float music;

  float louderAt(float row, float band) {
    return texture2D(loudness, (vec2(band, clamp(row, 0., history.y - 1.)) + .5) / history).r;
  }

  float louderRow(float row, float place) {
    float band = clamp(place * history.x - .5, 0., history.x - 1.);
    float low = floor(band);
    return mix(louderAt(row, low), louderAt(row, min(low + 1., history.x - 1.)), band - low);
  }

  // cubic B-spline along the history
  float louder(float age, float place) {
    float row = clamp(age, 0., 1.) * (history.y - 2.) + lag;
    float i = floor(row);
    float t = row - i;
    float u = 1. - t;
    return (u * u * u * louderRow(i - 1., place) + (3. * t * t * t - 6. * t * t + 4.) * louderRow(i, place)
      + (3. * u * u * u - 6. * u * u + 4.) * louderRow(i + 1., place) + t * t * t * louderRow(i + 2., place)) / 6.;
  }
`;

/** The uniforms of `LOUDNESS_GLSL`, to be read once per picture. After the music the last history stays while the cover
 * comes back. */
export const useLoudness = (sampleProvider: SampleProvider) => {
  const [texture, update] = useSampleProviderTexture(sampleProvider, sp => loudness(sp?.samples ?? []));
  const readMusic = useMusic(sampleProvider);

  return () => {
    const { music, lag } = readMusic();
    if (sampleProvider.active) update();
    return {
      loudness: { value: texture },
      history: { value: { x: texture.image.width, y: texture.image.height } },
      lag: { value: lag },
      music: { value: music },
    };
  };
};
