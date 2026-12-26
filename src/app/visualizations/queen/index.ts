import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Queen } from './visualization/Queen';

const queen: Visualization = {
  id: 'queen',
  title: 'Queen',
  artist: 'Queen',
  year: 1973,
  genre: 'Hard Rock',
  nationality: 'British',
  design: 'Brian May, Freddie Mercury, Douglas Puddifoot',
  imgSrc: require('./queen.jpg'),
  description:
    "'Queen' is the debut studio album by the British rock band Queen, released on 13 July 1973. The cover goes back to a photo that their friend Douglas Puddifoot had taken at an early concert. Brian May cut Freddie Mercury out of it with a scalpel, to stand on the sleeve like the figurehead on a Viking ship, and liked the spotlight because it looked 'like a comet in the sky'.",
  component: Queen,
  color: '#854867',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 160 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How strongly the music lights up the beam',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 3,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:2hZTdsWsAqlgrYG6Nd6Egg',
};

export default queen;
