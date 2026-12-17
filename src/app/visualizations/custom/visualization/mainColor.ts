import { useEffect, useState } from 'react';

export type Rgb = [number, number, number];

// how finely the colors are told apart, per channel, and the size an image is looked at
const LEVELS = 16;
const SAMPLE_SIZE = 64;

/**
 * The most prominent color of an image, given its pixels (RGBA): the colors are sorted into bins, and the
 * neighbourhood of bins that holds the most pixels is it, with the average of its pixels as the color. A
 * neighbourhood instead of a single bin, so that an area of one color that happens to lie on the border between
 * bins counts as a whole. Pixels that are more or less transparent do not count.
 */
export const getMainColor = (pixels: ArrayLike<number>): Rgb | null => {
  const binCount = LEVELS * LEVELS * LEVELS;
  const counts = new Uint32Array(binCount);
  const sums = new Float64Array(binCount * 3);
  const level = (value: number) => Math.min(LEVELS - 1, Math.floor((value * LEVELS) / 256));

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const bin = (level(pixels[i]) * LEVELS + level(pixels[i + 1])) * LEVELS + level(pixels[i + 2]);
    counts[bin]++;
    sums[bin * 3] += pixels[i];
    sums[bin * 3 + 1] += pixels[i + 1];
    sums[bin * 3 + 2] += pixels[i + 2];
  }

  let best: { count: number; own: number; color: Rgb } | null = null;
  for (let r = 0; r < LEVELS; r++) {
    for (let g = 0; g < LEVELS; g++) {
      for (let b = 0; b < LEVELS; b++) {
        const own = counts[(r * LEVELS + g) * LEVELS + b];
        if (own === 0) continue;
        let count = 0;
        const sum = [0, 0, 0];
        for (let nr = Math.max(0, r - 1); nr <= Math.min(LEVELS - 1, r + 1); nr++) {
          for (let ng = Math.max(0, g - 1); ng <= Math.min(LEVELS - 1, g + 1); ng++) {
            for (let nb = Math.max(0, b - 1); nb <= Math.min(LEVELS - 1, b + 1); nb++) {
              const bin = (nr * LEVELS + ng) * LEVELS + nb;
              count += counts[bin];
              sum[0] += sums[bin * 3];
              sum[1] += sums[bin * 3 + 1];
              sum[2] += sums[bin * 3 + 2];
            }
          }
        }
        // of two neighbourhoods that hold the same, the one around the fuller bin is the heart of the color
        if (!best || count > best.count || (count === best.count && own > best.own)) {
          best = { count, own, color: [sum[0] / count, sum[1] / count, sum[2] / count].map(Math.round) as Rgb };
        }
      }
    }
  }
  return best?.color ?? null;
};

/**
 * The most prominent color of the image at an address. The image has to allow being read (CORS).
 */
export const loadMainColor = (url: string): Promise<Rgb | null> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('The image cannot be read here');
        // scaled down: that is quick, and it evens out noise
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        resolve(getMainColor(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error('The image could not be loaded'));
    image.src = url;
  });

/**
 * The most prominent color of an image, once it is known. While the next image is looked at, it is still the color
 * of the one before.
 */
export const useMainColor = (url: string | null): Rgb | null => {
  const [color, setColor] = useState<Rgb | null>(null);

  useEffect(() => {
    if (!url) {
      setColor(null);
      return;
    }
    let isCurrent = true;
    loadMainColor(url)
      .then(rgb => isCurrent && setColor(rgb))
      .catch(error => {
        console.error('Could not find the main color of the cover:', error);
        if (isCurrent) setColor(null);
      });
    return () => {
      isCurrent = false;
    };
  }, [url]);

  return url ? color : null;
};

export const toCssColor = ([r, g, b]: Rgb): string => `rgb(${r}, ${g}, ${b})`;

/**
 * Whether a color is so light that what is put on it has to be dark to be seen (by its relative luminance).
 */
export const isLightColor = (color: Rgb): boolean => {
  const [r, g, b] = color.map(value => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
};
