import { useEffect, useRef, useState } from 'react';
import { Channel, SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { clampLevel } from './terrain';
import { landscapeShader } from './landscapeShader';
import { MountainField } from './MountainField';
import { DiagonalLines } from './DiagonalLines';
import { BackgroundRange } from './BackgroundRange';
import { createPanoramaMaterial, MountainMaterial } from './mountainMaterial';
import { COVER_GROUND_END, coverVanishingPoint } from './perspective';
import { PANORAMA } from './panorama';
import { SampleClock, followSamples, hearFrames } from './sampleClock';

interface KidALandscapeProps {
  sampleProvider: SampleProvider;
  width: number;
  height: number;
  lineIndicator: number;
  sampleContrast: number;
  sampleThreshold: number;
}

/** Frames per interference line: each line keeps one waveform while it glides towards the viewer. */
const HISTORY_LINES = 3;

const rightSamples = (provider?: SampleProvider): Float32Array => provider?.flat(Channel.RIGHT) ?? new Float32Array();

export const KidALandscape = ({
  sampleProvider,
  width,
  height,
  lineIndicator,
  sampleContrast,
  sampleThreshold,
}: KidALandscapeProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);
  const [rightTexture, updateRightTexture] = useSampleProviderTexture(sampleProvider, rightSamples);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [material, setMaterial] = useState<MountainMaterial | null>(null);
  // The ground's rows follow the same smoothly running sample position as the mountains.
  const clock = useRef<SampleClock>({ position: 0 });
  const lastFrame = useRef<number | undefined>(undefined);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setMaterial(createPanoramaMaterial(image));
    image.src = PANORAMA.image;
    return () => {
      image.onload = null;
    };
  }, []);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  const getUniforms = () => {
    // The shader gates inactive input to zero, independently of the indicator baseline.
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : (now - lastFrame.current) / 1000;
    lastFrame.current = now;
    if (sampleProvider.active) {
      updateSampleTexture();
      if (sampleProvider.stereo) updateRightTexture();
      hearFrames(clock.current, sampleProvider.samplesLeft);
      followSamples(clock.current, delta, sampleProvider.rps * sampleProvider.sampleSize);
    }
    const shown = clock.current.shown ?? clock.current.position;
    const lag = sampleProvider.active ? clock.current.position - shown : 0;
    return {
      sampleData: { value: sampleTexture },
      rightSampleData: { value: rightTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      stereo: { value: sampleProvider.stereo ? 1 : 0 },
      lineIndicator: { value: clampLevel(lineIndicator) },
      sampleContrast: { value: Math.max(0, clampLevel(sampleContrast, 2)) },
      sampleThreshold: { value: clampLevel(sampleThreshold) },
      sampleActive: { value: sampleProvider.active ? 1 : 0 },
      motionStrength: { value: reducedMotion ? 0 : 1 },
      vanishingPoint: { value: coverVanishingPoint(width, height) },
      groundEnd: { value: COVER_GROUND_END },
      historyLag: { value: lag },
      // A multiple of the line spacing keeps float precision without moving any line.
      historyShown: { value: sampleProvider.active ? shown % (HISTORY_LINES * 4096) : 0 },
      historyLines: { value: HISTORY_LINES },
    };
  };

  return (
    <>
      <BackgroundRange width={width} height={height} reducedMotion={reducedMotion} />
      <MountainField
        sampleProvider={sampleProvider}
        width={width}
        height={height}
        reducedMotion={reducedMotion}
        material={material}
      />
      <div className="kid-a-interference" aria-hidden="true">
        <ShaderImage
          width={width}
          height={height}
          objectFit="fill"
          getUniforms={getUniforms}
          fragmentShader={landscapeShader}
        />
      </div>
      <DiagonalLines width={width} height={height} />
    </>
  );
};
