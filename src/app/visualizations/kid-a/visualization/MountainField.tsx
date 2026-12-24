import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  DataTexture,
  FloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
} from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { MountainMaterial } from './mountainMaterial';
import { mountainShader } from './mountainShader';
import { coverVanishingPoint } from './perspective';
import { WINDOW_SPAN, paintingStrip } from './painting';
import { POINTS_PER_FRAME, advanceRidge, createRidge } from './ridge';

interface MountainFieldProps {
  sampleProvider: SampleProvider;
  width: number;
  height: number;
  reducedMotion: boolean;
  material: MountainMaterial | null;
}

const levelTexture = (count: number): DataTexture => {
  const texture = new DataTexture(
    new Float32Array(Math.max(1, count) * 2),
    Math.max(1, count),
    2,
    RedFormat,
    FloatType
  );
  texture.minFilter = texture.magFilter = NearestFilter;
  return texture;
};

export const MountainField = ({ sampleProvider, width, height, reducedMotion, material }: MountainFieldProps) => {
  const ridge = useRef(createRidge());
  const levels = useRef(levelTexture(1));
  const lastFrame = useRef<number | undefined>(undefined);
  const painting = useMemo(() => {
    if (!material) return null;
    const texture = new CanvasTexture(paintingStrip(material));
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = 8;
    return texture;
  }, [material]);
  useEffect(() => () => painting?.dispose(), [painting]);
  useEffect(() => () => levels.current.dispose(), []);

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : (now - lastFrame.current) / 1000;
    lastFrame.current = now;
    const left = sampleProvider.samplesLeft;
    advanceRidge(
      ridge.current,
      left,
      sampleProvider.active,
      delta,
      sampleProvider.stereo ? sampleProvider.samplesRight : undefined,
      sampleProvider.rps * sampleProvider.sampleSize,
      reducedMotion
    );
    const [leftLevels, rightLevels] = ridge.current.levels;
    const count = Math.max(1, leftLevels.length);
    if (levels.current.image.width !== count) {
      levels.current.dispose();
      levels.current = levelTexture(count);
    }
    const data = levels.current.image.data as Float32Array;
    data.set(leftLevels);
    data.set(rightLevels, count);
    levels.current.needsUpdate = true;
    const frames = Math.max(1, left.length);
    // The history follows the samples' own clock: it trails the newest frame by less than one, so each frame
    // glides out of the gap over its period; stopped, it holds where it was.
    const shown = sampleProvider.position(now);
    // Silence everywhere shows no ridge at all; silence between sounds is low terrain.
    const audible = leftLevels.some(level => level > 0) || rightLevels.some(level => level > 0);
    const strip = painting?.image as HTMLCanvasElement | undefined;
    return {
      levels: { value: levels.current },
      levelCount: { value: count },
      pointsPerFrame: { value: POINTS_PER_FRAME },
      historyFrames: { value: frames },
      historyLag: { value: reducedMotion ? 0 : sampleProvider.received - shown },
      painting: { value: painting },
      paintingSize: { value: { x: strip?.width ?? 1, y: strip?.height ?? 1 } },
      // The painting moves with the shown history; wrapped at the texture's width, where it repeats.
      paintingShift: { value: reducedMotion ? 0 : ((shown * WINDOW_SPAN) / frames) % 1 },
      windowSpan: { value: WINDOW_SPAN },
      ready: { value: painting && audible ? 1 : 0 },
      fade: { value: ridge.current.fade },
      vanishingPoint: { value: coverVanishingPoint(width, height) },
      resolution: { value: { x: width, y: height } },
    };
  };

  return (
    <div className="mountain-field" aria-hidden="true">
      <ShaderImage
        width={width}
        height={height}
        objectFit="fill"
        getUniforms={getUniforms}
        fragmentShader={mountainShader}
      />
    </div>
  );
};
