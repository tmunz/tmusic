import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { DieMenschMaschine } from './visualization/DieMenschMaschine';

const dieMenschMaschine: Visualization = {
  id: 'die-mensch-maschine',
  title: 'Die Mensch-Maschine',
  artist: 'Kraftwerk',
  year: 1978,
  genre: 'Electronic',
  nationality: 'German',
  design: 'Karl Klefisch',
  imgSrc: require('./die-mensch-maschine.png'),
  description:
    "'Die Mensch-Maschine' ('The Man-Machine') is the seventh studio album by Kraftwerk, released in 1978. Its artwork by Karl Klefisch is based on the work of the Russian suprematist El Lissitzky: red, black and white, and everything on one rising diagonal. The cover of the 2009 remaster shows this typography alone, with its lines running off the edge.",
  component: DieMenschMaschine,
  color: '#e3001c',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32 }).settings(),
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
  spotifyUri: 'spotify:album:7uywQiWxD6krusHiYqujtF',
};

export default dieMenschMaschine;
