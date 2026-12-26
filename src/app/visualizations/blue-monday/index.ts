import { PiBarcode } from 'react-icons/pi';
import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { BlueMonday } from './visualization/BlueMonday';
import { ColorCoding } from './color-coding/ColorCoding';

const blueMonday: Visualization = {
  id: 'blue-monday',
  title: 'Blue Monday',
  artist: 'New Order',
  year: 1983,
  genre: 'Synth-Pop',
  nationality: 'British',
  design: 'Peter Saville (Factory Records)',
  imgSrc: require('./blue-monday.jpg'),
  description:
    "'Blue Monday' by New Order is the best-selling 12-inch single of all time. The original artwork is designed to resemble a 5¼ inch floppy disk. The sleeve shows neither the group name nor song title. Instead 'FAC 73 BLUE MONDAY AND THE BEACH NEW ORDER' is represented in code by a series of coloured blocks (front & back). The key enabling this to be deciphered was printed on the back sleeve of the album from the same era 'Power, Corruption & Lies'. You can use the 'Color Coding' tab to see how your own text looks like encoded in the 'Peter Saville' color code.",
  component: BlueMonday,
  color: '#252525',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 336, sampleSize: 80, spectralContrastBoost: 0.5 }).settings(),
    visualization: {
      coverOpacity: {
        id: 'coverOpacity',
        name: 'Cover Opacity',
        description: 'Opacity of the album cover in the visualization.',
        type: SettingType.NUMBER,
        value: 0.95,
        params: {
          min: 0.0,
          max: 1.0,
          step: 0.05,
        },
      },
      dataStartAngle: {
        id: 'dataStartAngle',
        name: 'Data Start Angle',
        description: 'Starting angle (in degrees) for the audio data visualization.',
        type: SettingType.NUMBER,
        value: 354,
        params: {
          min: 0,
          max: 360,
          step: 1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:4BPqSw0Zt0I85xBQVF38KF',
  menuItems: [{ icon: PiBarcode, component: ColorCoding }],
};

export default blueMonday;
