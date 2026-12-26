import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Geogaddi } from './visualization/Geogaddi';

const geogaddi: Visualization = {
  id: 'geogaddi',
  title: 'Geogaddi',
  artist: 'Boards of Canada',
  year: 2002,
  genre: 'IDM',
  nationality: 'British',
  imgSrc: require('./geogaddi.jpg'),
  description:
    "'Geogaddi' is the second studio album by the Scottish electronic duo Boards of Canada, released in February 2002 on Warp. The cover puts a photograph by Peter Iain Campbell into a kaleidoscope: three mirrors turn silhouettes of trees in front of a glowing sky into a star.",
  component: Geogaddi,
  color: '#6e0a12',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 128 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How strongly the beats turn the kaleidoscope',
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
  spotifyUri: 'spotify:album:4T7JGfRryhw5POaXalkApE',
};

export default geogaddi;
