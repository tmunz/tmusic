import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { EveryCountrysSun } from './visualization/EveryCountrysSun';
import { THRESHOLD, THRESHOLD_RISE } from './visualization/light';

const everyCountrysSun: Visualization = {
  id: 'every-countrys-sun',
  title: "Every Country's Sun",
  artist: 'Mogwai',
  year: 2017,
  genre: 'Post-Rock',
  nationality: 'British',
  design: 'DLT',
  imgSrc: require('./every-countrys-sun.jpg'),
  description:
    "'Every Country's Sun' is the ninth studio album by the Scottish post-rock band Mogwai, released on 1 September 2017 on their own label Rock Action. They recorded it with Dave Fridmann at his Tarbox Road Studios in Cassadaga, New York, eighteen years after he had produced 'Come On Die Young', and it reached number six in the UK. The sleeve, designed and illustrated by DLT, shows a total eclipse above a dark land, with a thin stream of light pouring through a notch in the horizon.",
  component: EveryCountrysSun,
  color: '#ff8b8b',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 128, stereo: true }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How brightly the music pours down the stream of light',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
      threshold: {
        id: 'threshold',
        name: 'Threshold',
        description: 'How loud a band has to be before it pours',
        type: SettingType.NUMBER,
        value: THRESHOLD,
        params: {
          min: 0,
          max: 1,
          step: 0.01,
        },
      },
      thresholdRise: {
        id: 'thresholdRise',
        name: 'Threshold Rise',
        description: 'How much the threshold rises towards the bottom',
        type: SettingType.NUMBER,
        value: THRESHOLD_RISE,
        params: {
          min: 0,
          max: 1,
          step: 0.01,
        },
      },
      contrast: {
        id: 'contrast',
        name: 'Contrast',
        description: 'How sharply the poured music stands off the ground',
        type: SettingType.NUMBER,
        value: 5.0,
        params: {
          min: 0.1,
          max: 10,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:1cdL73aldXp2CEpdKXUcqP',
};

export default everyCountrysSun;
