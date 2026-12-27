import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Lifelines } from './visualization/Lifelines';

const lifelines: Visualization = {
  id: 'lifelines',
  title: 'Lifelines',
  artist: 'A-ha',
  year: 2002,
  genre: 'Pop Rock',
  nationality: 'Norwegian',
  design: 'Andy Frank, Jan Walaker',
  imgSrc: require('./lifelines.jpg'),
  description:
    "'Lifelines' is the seventh studio album by the Norwegian band A-ha, released on 24 April 2002, and topped the charts in Norway and Germany. Andy Frank took the cover photo in Havana, while the video for 'Forever Not Yours' was being shot there: an edited image of the José Martí stadium, a red vault resting on a row of pale concrete funnels. Here the music runs through the funnels like the stripes of a crossing: the spectrum across them, the bass in the middle, rising from their feet to their rims.",
  component: Lifelines,
  color: '#ae1a1e',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 160 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How strongly the music shades the funnels',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
      brightness: {
        id: 'brightness',
        name: 'Brightness',
        description: 'The colour the music shades the funnels towards: black at 0, white at 1',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 1,
          step: 0.05,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:0y2jI7LwRBNHdzDg9sMJtZ',
};

export default lifelines;
