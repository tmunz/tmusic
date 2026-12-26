import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { GROUND } from './visualization/pieces';
import { SomethingToDieFor } from './visualization/SomethingToDieFor';

const somethingToDieFor: Visualization = {
  id: 'something-to-die-for',
  title: 'Something to Die For',
  artist: 'The Sounds',
  year: 2011,
  genre: 'New Wave',
  nationality: 'Swedish',
  design: 'Pauken und Trompeten',
  imgSrc: require('./something-to-die-for.jpg'),
  description:
    "The Sounds' 'Something to Die For' pairs the drive of a rock band with the tight pulse of electronic music. The cover feels like pixels made by hand: its sharp geometry echoes that rhythmic precision, while rough textures and black spray bring the grit of a live band. The fragments suggest material shattered by a shot, as if the impact had broken even the colors down into its basic elements. That mix of raw force and precision matches the music's punchy rhythms and direct hooks.",
  component: SomethingToDieFor,
  color: GROUND,
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 128,
      minFrequency: 0,
      maxFrequency: 12000,
      sampleSize: 128,
    }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How far the pieces move and the spray flies',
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
  spotifyUri: 'spotify:album:1WAPiu3DdyayYmYHD3WQhj',
};

export default somethingToDieFor;
