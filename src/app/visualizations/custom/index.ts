import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { PiImage } from 'react-icons/pi';
import { CoverMenu } from './cover-menu/CoverMenu';
import { PLACEHOLDER_COVER } from './placeholderCover';
import { BACKGROUNDS, Custom } from './visualization/Custom';
import { COVER_EFFECTS } from './visualization/coverShaders';

const custom: Visualization = {
  id: 'custom',
  title: '-',
  artist: '-',
  design: '-',
  imgSrc: PLACEHOLDER_COVER,
  description:
    'Any cover you like: shows automatically the cover if played from Spotify or just upload an image of your own.',
  component: Custom,
  color: '#111111',
  settings: {
    // the last second of the music: some of the effects show what was a moment ago
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 64 }).settings(),
    visualization: {
      effect: {
        id: 'effect',
        name: 'Effect',
        description: 'What the music does to the cover',
        type: SettingType.OPTION,
        value: COVER_EFFECTS[0],
        params: {
          options: [...COVER_EFFECTS],
        },
      },
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'Intensity of the audio data effect',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.05,
        },
      },
      background: {
        id: 'background',
        name: 'Background',
        description: 'The color behind the cover',
        type: SettingType.OPTION,
        value: 'main-color',
        params: {
          options: [...BACKGROUNDS],
        },
      },
    },
  },
  // none of its own: Spotify goes quiet, and the user chooses what is to play
  spotifyUri: '',
  menuItems: [{ icon: PiImage, component: CoverMenu }],
};

export default custom;
