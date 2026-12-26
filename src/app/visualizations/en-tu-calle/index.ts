import { PiInfoBold } from 'react-icons/pi';
import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { EnTuCalle } from './visualization/EnTuCalle';
import { PAINTINGS } from './visualization/MondrianVisualization';
import { MondrianInfo } from './mondrian-info/MondrianInfo';

const enTuCalle: Visualization = {
  id: 'en-tu-calle',
  title: 'En tu calle',
  artist: 'Los Flechazos',
  year: 1996,
  genre: 'Mod Revival',
  nationality: 'Spanish',
  design: 'Mondrian-inspired',
  imgSrc: require('./en-tu-calle.jpg'),
  description:
    "Mondrian-inspired album artwork has appeared throughout music history. One of the most creative interpretations of this style comes from Los Flechazos' EP 'En tu calle'. The Spanish band seamlessly integrates themselves into the geometric composition, transforming the classic aesthetic into a fresh visual experience. Here the music composes paintings of its own. Explore the info tab to learn more about Piet Mondrian's composition approach and create your own artwork.",
  component: EnTuCalle,
  color: '#f9f9f9',
  settings: {
    samples: new SpectrumAnalyzerConfig({
      // a band for each line of the spectrum, which tells the beat at once
      frequencyBands: 128,
      minFrequency: 0,
      maxFrequency: 12000,
      // the time the music takes once over the canvas: eight seconds
      sampleSize: 480,
    }).settings(),
    visualization: {
      painting: {
        id: 'painting',
        name: 'Painting',
        description: 'What the music paints',
        type: SettingType.OPTION,
        value: PAINTINGS[0],
        params: {
          options: [...PAINTINGS],
        },
      },
      borderWidth: {
        id: 'borderWidth',
        name: 'Border Width',
        description: 'Width of the lines',
        type: SettingType.NUMBER,
        value: 8.0,
        params: {
          min: 1.0,
          max: 10.0,
          step: 1.0,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:1ARjW7lpmDZKB6xMfABmfw',
  menuItems: [{ icon: PiInfoBold, component: MondrianInfo }],
};

export default enTuCalle;
