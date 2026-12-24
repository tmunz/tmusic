import { useEffect, useState } from 'react';
import { Channel, SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { clampLevel } from './terrain';
import { landscapeShader } from './landscapeShader';
import { MountainField } from './MountainField';
import { DiagonalLines } from './DiagonalLines';
import { ArtworkGround } from './ArtworkGround';
import { BackgroundRange } from './BackgroundRange';
import { createPanoramaMaterial, MountainMaterial } from './mountainMaterial';
import { COVER_GROUND_END, coverVanishingPoint } from './perspective';
import { PANORAMA } from './panorama';

interface KidALandscapeProps {
  sampleProvider: SampleProvider;
  width: number;
  height: number;
  dynamicMountains: boolean;
  dynamicGround: boolean;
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
  dynamicMountains,
  dynamicGround,
  lineIndicator,
  sampleContrast,
  sampleThreshold,
}: KidALandscapeProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);
  const [rightTexture, updateRightTexture] = useSampleProviderTexture(sampleProvider, rightSamples);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [material, setMaterial] = useState<MountainMaterial | null>(null);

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
    if (sampleProvider.active) {
      updateSampleTexture();
      if (sampleProvider.stereo) updateRightTexture();
    }
    // The ground's rows follow the samples' own clock, as the mountains do: the shown history trails the newest
    // frame by less than one, so each frame glides in over its period.
    const shown = sampleProvider.position();
    const lag = sampleProvider.active ? sampleProvider.received - shown : 0;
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
      {dynamicMountains && (
        <MountainField
          sampleProvider={sampleProvider}
          width={width}
          height={height}
          reducedMotion={reducedMotion}
          material={material}
        />
      )}
      {dynamicGround ? (
        <div className="kid-a-interference" aria-hidden="true">
          <ShaderImage
            width={width}
            height={height}
            objectFit="fill"
            getUniforms={getUniforms}
            fragmentShader={landscapeShader}
          />
        </div>
      ) : (
        <ArtworkGround width={width} height={height} />
      )}
      <DiagonalLines width={width} height={height} />
    </>
  );
};
