import { PiInfoBold } from 'react-icons/pi';
import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { InnerSpeaker } from './visualization/InnerSpeaker';
import { DrosteInfo } from './droste-info/DrosteInfo';

const tameImpalaInnerspeaker: Visualization = {
  id: 'tame-impala-innerspeaker',
  title: 'Innerspeaker',
  artist: 'Tame Impala',
  year: 2010,
  genre: 'Neo-Psychedelia',
  nationality: 'Australian',
  design: 'Leif Podhajsky',
  imgSrc: require('./innerspeaker.jpg'),
  description:
    "'Innerspeaker' is the debut studio album by Tame Impala, released on 21 May 2010 by Modular Recordings. Kevin Parker recorded it almost entirely at Wave House, a beach shack in Injidup, Western Australia, and Dave Fridmann mixed it. Parker's only idea for the cover was a landscape whose features repeat infinitely into the horizon; the Australian artist Leif Podhajsky turned a photograph of the Great Smoky Mountains into it with the Droste effect, so that the picture continues into itself. Find out more about te effect in the info tab.",
  component: InnerSpeaker,
  color: '#b2b3b5',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 360 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How strongly the music bends the repetitions on their way into the valley',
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
  spotifyUri: 'spotify:album:1DNSmmRLfv97Yjq7MTFWng',
  menuItems: [{ icon: PiInfoBold, component: DrosteInfo }],
};

export default tameImpalaInnerspeaker;
