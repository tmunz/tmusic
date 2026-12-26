import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Paranoid } from './visualization/Paranoid';
import { AFTERGLOW } from './visualization/trail';

const paranoid: Visualization = {
  id: 'paranoid',
  title: 'Paranoid',
  artist: 'Black Sabbath',
  year: 1970,
  genre: 'Heavy Metal',
  nationality: 'British',
  design: 'Keith Macmillan (Keef)',
  imgSrc: require('./paranoid.jpg'),
  description:
    "'Paranoid' is the second studio album by the English heavy metal band Black Sabbath, released in September 1970 on Vertigo, with 'War Pigs', 'Iron Man' and the title song. It was meant to be called 'War Pigs', and the sleeve still shows that idea: Keith Macmillan, known as Keef, photographed his assistant Roger Brown at night in Black Park as a war pig with helmet, shield and sword. In the long exposure the swing of the sword became a trail of blue light.",
  component: Paranoid,
  color: '#050505',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 192 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How brightly the beats light the sword',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 3,
          step: 0.1,
        },
      },
      afterglow: {
        id: 'afterglow',
        name: 'Afterglow',
        description: 'How much light stays in the air between the beats',
        type: SettingType.NUMBER,
        value: AFTERGLOW,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:6r7LZXAVueS5DqdrvXJJK7',
};

export default paranoid;
