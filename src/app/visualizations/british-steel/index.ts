import { WaveformAnalyzerConfig } from '../../audio/analyzer/waveform/WaveformAnalyzerConfig';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { BritishSteel } from './visualization/BritishSteel';
import { CONTRAST, SMOOTHNESS } from './visualization/wave';

const britishSteel: Visualization = {
  id: 'british-steel',
  title: 'British Steel',
  artist: 'Judas Priest',
  year: 1980,
  genre: 'Heavy Metal',
  nationality: 'British',
  design: 'Rosław Szaybo',
  imgSrc: require('./british-steel.jpg'),
  description:
    "'British Steel' is the sixth studio album by the English heavy metal band Judas Priest, released in April 1980. They recorded it with producer Tom Allom at Tittenhurst Park near Ascot, and with 'Breaking the Law' and 'Living After Midnight' it reached number four in the UK. The sleeve by Rosław Szaybo, photographed by Bob Elsdale, shows a hand gripping an oversized razor blade. The blade was cut from aluminium with the title and the logo printed on it, its edges were blunt, and the hand is Szaybo's own.",
  component: BritishSteel,
  color: '#010e08',
  settings: {
    samples: new WaveformAnalyzerConfig({ sampleSize: 75, stereo: true }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How deep the sound waves cut into the steel',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 3,
          step: 0.1,
        },
      },
      contrast: {
        id: 'contrast',
        name: 'Contrast',
        description: 'How much deeper loud sounds cut than quiet ones',
        type: SettingType.NUMBER,
        value: CONTRAST,
        params: {
          min: 0.5,
          max: 5,
          step: 0.1,
        },
      },
      smoothness: {
        id: 'smoothness',
        name: 'Smoothness',
        description: 'How round the edges of the cut are',
        type: SettingType.NUMBER,
        value: SMOOTHNESS,
        params: {
          min: 0.6,
          max: 6,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:5bqtZRbUZUxUps8mrO9tGY',
};

export default britishSteel;
