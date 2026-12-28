import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { AladdinSane } from './visualization/AladdinSane';

const aladdinSane: Visualization = {
  id: 'aladdin-sane',
  title: 'Aladdin Sane',
  artist: 'David Bowie',
  year: 1973,
  genre: 'Glam Rock',
  nationality: 'British',
  design: 'Brian Duffy',
  imgSrc: require('./aladdin-sane.jpg'),
  description:
    "'Aladdin Sane' is the sixth studio album by the English musician David Bowie, released in April 1973. For its cover Brian Duffy photographed him in January 1973 with a red and blue lightning bolt across his face, painted by the make-up artist Pierre Laroche; Philip Castle airbrushed the drop on the collarbone afterwards. The bolt became the picture that Bowie is remembered by.",
  component: AladdinSane,
  color: '#ffffff',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 24, sampleSize: 320 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How much glitter the music brings, and how far the drop swells',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:3HZKOk1knxrUU3y5ZIOdbz',
};

export default aladdinSane;
