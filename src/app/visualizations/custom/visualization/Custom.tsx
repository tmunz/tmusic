import './Custom.css';
import { PiImage } from 'react-icons/pi';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { getCoverUrl } from '../../../audio/audio-source/spotify/SpotifyService';
import { useSpotifyPlayback } from '../../../audio/audio-source/spotify/SpotifyPlayback';
import { CoverImage } from './CoverImage';
import { CoverEffect } from './coverShaders';
import { CoverUpload } from './CoverUpload';
import { useCustomCover } from './CustomCoverStore';
import { isLightColor, Rgb, toCssColor, useMainColor } from './mainColor';

export const BACKGROUNDS = ['main-color', 'black', 'grey', 'white'] as const;
export type Background = (typeof BACKGROUNDS)[number];

const BACKGROUND_COLORS: Record<Exclude<Background, 'main-color'>, Rgb> = {
  black: [0x11, 0x11, 0x11],
  grey: [0x88, 0x88, 0x88],
  white: [0xee, 0xee, 0xee],
};

const SIZE_RATIO = 0.8;

export interface CustomProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  background?: Background;
  effect?: CoverEffect;
  intensity?: number;
}

export const Custom = ({
  sampleProvider,
  canvas,
  background = 'main-color',
  effect = 'pulse',
  intensity = 0.6,
}: CustomProps) => {
  const track = useSpotifyPlayback(state => state.playback?.track ?? null);
  const uploaded = useCustomCover(state => state.uploaded);
  const coverUrl = uploaded?.url ?? getCoverUrl(track);
  const mainColor = useMainColor(coverUrl);

  const backgroundColor =
    background === 'main-color' ? (mainColor ?? BACKGROUND_COLORS.black) : BACKGROUND_COLORS[background];

  return (
    <div
      className={`custom ${isLightColor(backgroundColor) ? 'custom-on-light' : ''}`}
      style={{ backgroundColor: toCssColor(backgroundColor) }}
    >
      {coverUrl ? (
        <CoverImage
          url={coverUrl}
          width={canvas.width * SIZE_RATIO}
          height={canvas.height * SIZE_RATIO}
          sampleProvider={sampleProvider}
          effect={effect}
          intensity={intensity}
        />
      ) : (
        <CoverUpload className="custom-upload">
          <PiImage size={72} />
          Upload cover image
        </CoverUpload>
      )}
    </div>
  );
};
