import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { NoLineOnTheHorizon } from './visualization/NoLineOnTheHorizon';

const noLineOnTheHorizon: Visualization = {
  id: 'no-line-on-the-horizon',
  title: 'No Line on the Horizon',
  artist: 'U2',
  year: 2009,
  genre: 'Rock',
  nationality: 'Irish',
  design: 'Hiroshi Sugimoto',
  imgSrc: require('./no-line-on-the-horizon.jpg'),
  description:
    "'No Line on the Horizon' is the twelfth studio album by the Irish rock band U2, released on 27 February 2009. The cover is a photograph from 1993 by the Japanese artist Hiroshi Sugimoto: 'Boden Sea, Uttwil', Lake Constance seen from its Swiss shore, nothing but water and sky. It also inspired the title song, about a place where the sea meets the sky and you can't tell the difference between the two.",
  component: NoLineOnTheHorizon,
  color: '#ffffff',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 192 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How high the music makes the waves',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 3,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:5yqMA7IvahYJc53ewRAMnP',
};

export default noLineOnTheHorizon;
