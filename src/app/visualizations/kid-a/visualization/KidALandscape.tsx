import { useEffect, useMemo, useState } from 'react';
import { Channel, SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { clampLevel } from './terrain';
import { landscapeShader } from './landscapeShader';
import { MountainField } from './MountainField';
import { DiagonalLines } from './DiagonalLines';
import { BackgroundRange } from './BackgroundRange';
import { createMountainMaterial, MountainMaterial } from './mountainMaterial';
import { coverVanishingPoint } from './perspective';

interface KidALandscapeProps {
  sampleProvider: SampleProvider;
  width: number;
  height: number;
  lineIndicator: number;
  sampleContrast: number;
  sampleThreshold: number;
}

const MOUNTAIN_ARTWORK = { image: require('./kid-a-rest.png') };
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
  const materialUrl = useMemo(() => material?.image.toDataURL(), [material]);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setMaterial(createMountainMaterial(image));
    image.src = MOUNTAIN_ARTWORK.image;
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
    };
  };

  return (
    <>
      <BackgroundRange width={width} height={height} materialUrl={materialUrl} reducedMotion={reducedMotion} />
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
