import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Loose, LINES } from './visualization/Loose';

const loose: Visualization = {
  id: 'loose',
  title: 'Loose',
  artist: 'Nelly Furtado',
  year: 2006,
  genre: 'Dance-Pop',
  nationality: 'Canadian',
  design: 'Anthony Mandler, JP Robinson, Gravillis Inc.',
  imgSrc: require('./loose.jpg'),
  description:
    "'Loose' is the third studio album by the Canadian singer Nelly Furtado, released on 7 June 2006. Produced mostly by Timbaland and Danja, it brought 'Promiscuous', 'Maneater' and 'Say It Right', reached number one in ten countries and sold more than ten million copies. Furtado named it after the spontaneous way it was made, 'the opposite of calculated'. Each edition had its own colour: blue for Walmart, yellow for the summer and remix editions, black with gold letters for the deluxe edition.",
  component: Loose,
  color: '#d40d1e',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: LINES }).settings(),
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
  spotifyUri: 'spotify:album:16m28e0o5WD5CSHe4iL4dv',
};

export default loose;
