import { PiInfoBold } from 'react-icons/pi';
import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { HEARD } from './visualization/chladni';
import { Cymatics } from './visualization/Cymatics';
import { ChladniInfo } from './chladni-info/ChladniInfo';

const nigelStanfordCymatics: Visualization = {
  id: 'nigel-stanford-cymatics',
  title: 'Cymatics',
  artist: 'Nigel Stanford',
  year: 2014,
  genre: 'Electronic',
  nationality: 'New Zealander',
  design: 'Greg Martin',
  imgSrc: require('./solar-echoes.jpg'),
  description:
    "'Cymatics' is the first single from Nigel Stanford's album 'Solar Echoes', released in November 2014. Its video, directed by Shahir Daud, makes the music visible with real experiments: sand on a vibrating Chladni plate, a dish of liquid on a loudspeaker, a hose pipe, ferrofluid, a Ruben's tube of flames and Tesla coils. Here the music plays the Chladni plate: a square metal plate on a shaker, seen from above, with white sand on it. More about the Chladni Plate in the info tab.",
  component: Cymatics,
  color: '#2c2c2c',
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 400,
      sampleSize: 120,
      minFrequency: HEARD.from,
      maxFrequency: HEARD.to,
    }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How hard the music shakes the plate',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:244wbAAm5TyMZiInLGbYUb',
  menuItems: [{ icon: PiInfoBold, component: ChladniInfo }],
};

export default nigelStanfordCymatics;
