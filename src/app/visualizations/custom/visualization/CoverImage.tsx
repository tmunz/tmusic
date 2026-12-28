import { useMemo } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { getLows } from '../../../sampleProvider/beat';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { COVER_EFFECTS, COVER_SHADERS, CoverEffect } from './coverShaders';
import { getMusicLevels, NO_MUSIC } from './musicLevels';

const lowsOf = (sampleProvider?: SampleProvider) => getLows(sampleProvider?.samples ?? []);
const oneColumn = () => 1;
const momentsOf = (sampleProvider?: SampleProvider) => sampleProvider?.sampleSize ?? 0;

export interface CoverImageProps {
  url: string;
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  effect: CoverEffect;
  intensity: number;
}

export const CoverImage = ({ url, width, height, sampleProvider, effect, intensity }: CoverImageProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);
  const [lowsTexture, updateLowsTexture] = useSampleProviderTexture(sampleProvider, lowsOf, oneColumn, momentsOf);
  const imageUrls = useMemo(() => ({ image: url }), [url]);

  const getUniforms = () => {
    updateSampleTexture();
    updateLowsTexture();
    // without sound, the cover is left as it is
    const isActive = sampleProvider.active;
    const { beat, loudness, lowsUsual } = isActive ? getMusicLevels(sampleProvider.samples) : NO_MUSIC;
    return {
      sampleData: { value: sampleTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      lowsData: { value: lowsTexture },
      lowsCount: { value: lowsTexture.image.height },
      beat: { value: beat },
      loudness: { value: loudness },
      lowsUsual: { value: lowsUsual },
      intensity: { value: isActive ? intensity : 0 },
    };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="contain"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={COVER_SHADERS[effect] ?? COVER_EFFECTS[0]}
    />
  );
};
