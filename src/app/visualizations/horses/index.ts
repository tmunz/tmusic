import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Horses } from './visualization/Horses';

const horses: Visualization = {
  id: 'horses',
  title: 'Horses',
  artist: 'Patti Smith',
  year: 1975,
  genre: 'Punk Rock',
  nationality: 'American',
  design: 'Robert Mapplethorpe, Bob Heimall',
  imgSrc: require('./horses.jpg'),
  description:
    "'Horses' is the debut studio album by American musician Patti Smith, released on 10 November 1975. Produced by John Cale, it fused punk rock with spoken-word poetry and became a founding record of the New York punk scene. The cover is a black-and-white photograph by Robert Mapplethorpe, taken in the afternoon light of a white-walled Greenwich Village apartment: Smith in a plain white shirt, a jacket slung over her shoulder, looking straight into the camera. Its unadorned, androgynous directness broke with every convention of how a female singer was supposed to appear, and it has become one of the most celebrated album covers ever made.",
  component: Horses,
  color: '#e3e5e5',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 64 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'Intensity of the audio data on the wall',
        type: SettingType.NUMBER,
        value: 0.5,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
      direction: {
        id: 'direction',
        name: 'Direction',
        description: 'Rotation of the audio data visualization',
        type: SettingType.NUMBER,
        value: 0,
        params: {
          min: 0,
          max: 3,
          step: 1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:0OeuSeP8wp8n8OuTqYb61C',
};

export default horses;
