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
    "With 'Equinoxe', Jean-Michel Jarre followed up his genre-defining 'Oxygène'. Recorded in the converted dining room of his Paris apartment, it traces a day in a person's life, from waking up in the morning to falling asleep at night. As with 'Oxygène', the cover is a painting by Michel Granger, which Jarre picked when Granger projected his works for him: 'Le trac' (stage fright) shows what a performer sees from the stage, row upon row of identical figures staring back through their binoculars. Here the music brings them to their feet, from the front row to the back.",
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
