import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { HEARD } from '../../sampleProvider/hits';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { FellInLoveWithAGirl } from './visualization/FellInLoveWithAGirl';

const fellInLoveWithAGirl: Visualization = {
  id: 'fell-in-love-with-a-girl',
  title: 'Fell in Love with a Girl',
  artist: 'The White Stripes',
  year: 2002,
  genre: 'Garage Rock',
  nationality: 'American',
  design: 'Michel Gondry',
  imgSrc: require('./fell-in-love-with-a-girl.jpg'),
  description:
    "'Fell in Love with a Girl' is a single by the American duo The White Stripes from their third album 'White Blood Cells', released in 2002. For its video Michel Gondry rebuilt Meg and Jack White out of Lego bricks, picture by picture, and used nothing but the basic bricks in their original colours: blue, red, yellow, white and black.",
  component: FellInLoveWithAGirl,
  color: '#1c62b4',
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 512,
      sampleSize: 192,
      minFrequency: HEARD.from,
      maxFrequency: HEARD.to,
    }).settings(),
    visualization: {
      sensitivity: {
        id: 'sensitivity',
        name: 'Sensitivity',
        description: 'How weak a beat may be to be played by the band',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
      oldCamera: {
        id: 'oldCamera',
        name: 'Old Camera',
        description: 'How grainy and dull the picture is, as if it was filmed with an old camera',
        type: SettingType.NUMBER,
        value: 0.5,
        params: {
          min: 0,
          max: 1,
          step: 0.1,
        },
      },
      pointerSensitivity: {
        id: 'pointerSensitivity',
        name: 'Pointer Sensitivity',
        description: 'Sensitivity of the pointer movement parallax effect',
        type: SettingType.NUMBER,
        value: 0.5,
        params: {
          min: 0,
          max: 1,
          step: 0.05,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:7rIhZOxiuEieQylkZt50TN',
};

export default fellInLoveWithAGirl;
