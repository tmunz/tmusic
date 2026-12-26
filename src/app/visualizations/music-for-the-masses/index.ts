import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { MusicForTheMasses } from './visualization/MusicForTheMasses';

const musicForTheMasses: Visualization = {
  id: 'music-for-the-masses',
  title: 'Music for the Masses',
  artist: 'Depeche Mode',
  year: 1987,
  genre: 'Synth-Pop',
  nationality: 'British',
  design: 'Martyn Atkins, David Jones, Mark Higenbottam',
  imgSrc: require('./music-for-the-masses.jpg'),
  description:
    "'Music for the Masses' is the sixth studio album by Depeche Mode, released on 28 September 1987. Its artwork revolves around a single object: an orange megaphone, which Martyn Atkins mounted on a pole and photographed in the Peak District National Park. The speakers went on to mark the whole campaign, from the press events and the tour to the covers of the singles. The first of them, 'Strangelove', shows a speaker head-on on its 12-inch maxi single: the one that sounds here.",
  component: MusicForTheMasses,
  color: '#0c0706',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 32 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'Intensity of the audio data effect',
        type: SettingType.NUMBER,
        value: 0.25,
        params: {
          min: 0,
          max: 1,
          step: 0.05,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:31W3fUhdXU57lRWDDyczUE',
};

export default musicForTheMasses;
