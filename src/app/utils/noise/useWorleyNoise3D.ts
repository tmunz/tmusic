import { useMemo } from 'react';
import { Data3DTexture, LinearFilter, LinearMipMapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { random } from '../Random';

const cache = new Map<string, Data3DTexture>();

// Tileable inverted Worley noise: 1 at a feature point, falling to 0 with the square of the distance to it.
// Its iso-surfaces are spheres around the feature points and its profile is a dome, which is what gives cumulus
// clouds their round billows. `size` has to be a multiple of `cells`.
const worleyOctave = (out: Uint8Array, channel: number, size: number, cells: number, seed: number) => {
  const points = new Float32Array(cells * cells * cells * 3);
  for (let i = 0; i < points.length; i++) {
    points[i] = random(seed + i);
  }

  const block = size / cells;
  const neighbours = new Float32Array(27 * 3);
  const wrap = (c: number) => (c + cells) % cells;

  for (let cz = 0; cz < cells; cz++) {
    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        // feature points of the 3x3x3 neighbourhood, relative to the origin of this cell
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const p = ((wrap(cz + dz) * cells + wrap(cy + dy)) * cells + wrap(cx + dx)) * 3;
              neighbours[n++] = points[p] + dx;
              neighbours[n++] = points[p + 1] + dy;
              neighbours[n++] = points[p + 2] + dz;
            }
          }
        }

        // squared distance of a voxel to the cells below, at and above its own cell: lets most of them be skipped
        const gapsZ = [0, 0, 0];
        const gapsY = [0, 0, 0];
        for (let z = 0; z < block; z++) {
          const pz = (z + 0.5) / block;
          gapsZ[0] = pz * pz;
          gapsZ[2] = (1 - pz) * (1 - pz);
          for (let y = 0; y < block; y++) {
            const py = (y + 0.5) / block;
            gapsY[0] = py * py;
            gapsY[2] = (1 - py) * (1 - py);
            let i = (((cz * block + z) * size + cy * block + y) * size + cx * block) * 4 + channel;
            for (let x = 0; x < block; x++) {
              const px = (x + 0.5) / block;
              // the feature point of the own cell first, it is the nearest most of the time
              const cx0 = neighbours[39] - px;
              const cy0 = neighbours[40] - py;
              const cz0 = neighbours[41] - pz;
              let min = cx0 * cx0 + cy0 * cy0 + cz0 * cz0;
              for (let dz = 0; dz < 3; dz++) {
                if (gapsZ[dz] >= min) continue;
                for (let dy = 0; dy < 3; dy++) {
                  if (gapsZ[dz] + gapsY[dy] >= min) continue;
                  const row = (dz * 3 + dy) * 9;
                  for (let k = row; k < row + 9; k += 3) {
                    const ox = neighbours[k] - px;
                    const oy = neighbours[k + 1] - py;
                    const oz = neighbours[k + 2] - pz;
                    const dist = ox * ox + oy * oy + oz * oz;
                    if (dist < min) min = dist;
                  }
                }
              }
              out[i] = Math.max(0, 1 - min) * 255;
              i += 4;
            }
          }
        }
      }
    }
  }
};

// Tileable value noise (two octaves), useful for large soft variations.
const valueNoise = (out: Uint8Array, channel: number, size: number, frequency: number, seed: number) => {
  const sum = new Float32Array(size * size * size);

  [
    { f: frequency, weight: 0.65 },
    { f: frequency * 2, weight: 0.35 },
  ].forEach(({ f, weight }, octave) => {
    const values = new Float32Array(f * f * f);
    for (let i = 0; i < values.length; i++) {
      values[i] = random(seed + octave * 7919 + i) * weight;
    }
    // lattice indices and interpolation weight are the same along each axis
    const i0 = new Int32Array(size);
    const i1 = new Int32Array(size);
    const t = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const p = ((i + 0.5) / size) * f;
      const fraction = p - Math.floor(p);
      i0[i] = Math.floor(p) % f;
      i1[i] = (i0[i] + 1) % f;
      t[i] = fraction * fraction * (3 - 2 * fraction);
    }

    let i = 0;
    for (let z = 0; z < size; z++) {
      const z0 = i0[z] * f * f;
      const z1 = i1[z] * f * f;
      for (let y = 0; y < size; y++) {
        const y0 = i0[y] * f;
        const y1 = i1[y] * f;
        for (let x = 0; x < size; x++) {
          const x0 = i0[x];
          const x1 = i1[x];
          const tx = t[x];
          const a = values[z0 + y0 + x0] + (values[z0 + y0 + x1] - values[z0 + y0 + x0]) * tx;
          const b = values[z0 + y1 + x0] + (values[z0 + y1 + x1] - values[z0 + y1 + x0]) * tx;
          const c = values[z1 + y0 + x0] + (values[z1 + y0 + x1] - values[z1 + y0 + x0]) * tx;
          const d = values[z1 + y1 + x0] + (values[z1 + y1 + x1] - values[z1 + y1 + x0]) * tx;
          const front = a + (b - a) * t[y];
          const back = c + (d - c) * t[y];
          sum[i++] += front + (back - front) * t[z];
        }
      }
    }
  });

  for (let i = 0; i < sum.length; i++) {
    out[i * 4 + channel] = sum[i] * 255;
  }
};

export const createWorleyNoise3D = (size: number = 48, frequency: number = 2, seed: number = 0): Uint8Array => {
  const data = new Uint8Array(size * size * size * 4);
  worleyOctave(data, 0, size, frequency, seed + 101);
  worleyOctave(data, 1, size, frequency * 2, seed + 30011);
  worleyOctave(data, 2, size, frequency * 4, seed + 600011);
  valueNoise(data, 3, size, frequency * 2, seed + 9000011);
  return data;
};

/**
 * Tileable 3D noise texture for volumetric clouds.
 * R, G, B: inverted Worley noise at `frequency`, 2x and 4x cells per tile. A: soft value noise.
 * `size` has to be a multiple of `frequency * 4`.
 */
export const useWorleyNoise3D = (size: number = 48, frequency: number = 2, seed: number = 0): Data3DTexture => {
  return useMemo(() => {
    const key = `${size}-${frequency}-${seed}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const texture = new Data3DTexture(createWorleyNoise3D(size, frequency, seed), size, size, size);
    texture.format = RGBAFormat;
    texture.minFilter = LinearMipMapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.wrapR = RepeatWrapping;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;

    cache.set(key, texture);
    return texture;
  }, [size, frequency, seed]);
};
