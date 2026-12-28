import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { HEARD } from '../../sampleProvider/hits';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { RED } from './visualization/pieces';
import { WeStartedNothing } from './visualization/WeStartedNothing';

const weStartedNothing: Visualization = {
  id: 'we-started-nothing',
  title: 'We Started Nothing',
  artist: 'The Ting Tings',
  year: 2008,
  genre: 'Indie Pop',
  nationality: 'British',
  imgSrc: require('./we-started-nothing.jpg'),
  description:
    "'We Started Nothing' is the debut album by the English duo The Ting Tings, released in May 2008, with 'Great DJ', 'That's Not My Name' and 'Shut Up and Let Me Go'. The British sleeve is a collage of paper cut-outs on plain red: two hands hold up a drumstick and the beater of a bass drum, a torn strip of paper with the band's name goes across both, and the album's title is written on the hands. The American edition shows the band instead.",
  component: WeStartedNothing,
  color: RED,
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 512,
      sampleSize: 128,
      minFrequency: HEARD.from,
      maxFrequency: HEARD.to,
    }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How far the arms and the letters move',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
      sensitivity: {
        id: 'sensitivity',
        name: 'Sensitivity',
        description: 'How weak a beat may be to throw up an arm',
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
  spotifyUri: 'spotify:album:4wj8lA3aSK4WjHjdf5zuFn',
};

export default weStartedNothing;
