import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Computerwelt } from './visualization/Computerwelt';

const computerwelt: Visualization = {
  id: 'computerwelt',
  title: 'Computerwelt',
  artist: 'Kraftwerk',
  year: 1981,
  genre: 'Electronic',
  nationality: 'German',
  design: 'Emil Schult (Kraftwerk)',
  imgSrc: require('./computerwelt.jpg'),
  description:
    "'Computerwelt' ('Computer World') is the eighth studio album by Kraftwerk, released on 11 May 1981 and themed around computer technology and its rise within society. Its cover shows a computer terminal displaying the heads of the four band members. Here each of them lights up with his own part of the music, from the lows on the left to the highs on the right.",
  component: Computerwelt,
  color: '#feed01',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 64 }).settings(),
    visualization: {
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
    },
  },
  spotifyUri: 'spotify:album:2ZYLme9VXn1Eo8JDtfN7Y9',
};

export default computerwelt;
