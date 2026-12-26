import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Equinoxe } from './visualization/Equinoxe';

const equinoxe: Visualization = {
  id: 'equinoxe',
  title: 'Equinoxe',
  artist: 'Jean-Michel Jarre',
  year: 1978,
  genre: 'Electronic',
  nationality: 'French',
  design: 'Michel Granger',
  imgSrc: require('./equinoxe.jpg'),
  description:
    "'Equinoxe' is the fourth studio album by the French electronic musician and composer Jean-Michel Jarre, released on 1 December 1978. Recorded in a makeshift studio in his Paris apartment, it was meant to follow a day in a person's life, from waking up in the morning to falling asleep at night. As with 'Oxygène', the cover is a painting by Michel Granger: 'Le trac' (stage fright), row upon row of identical figures staring through their binoculars at whoever stands on the stage. Jarre picked it when Granger projected his paintings for him.",
  component: Equinoxe,
  color: '#afc8e6',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 32, sampleSize: 120 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How far the audience stands up for the music',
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
  spotifyUri: 'spotify:album:41Dl68Kik63nV6zvn07NgY',
};

export default equinoxe;
