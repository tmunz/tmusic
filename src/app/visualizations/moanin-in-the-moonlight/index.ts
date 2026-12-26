import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { MoaninInTheMoonlight } from './visualization/MoaninInTheMoonlight';

const moaninInTheMoonlight: Visualization = {
  id: 'moanin-in-the-moonlight',
  title: "Moanin' in the Moonlight",
  artist: "Howlin' Wolf",
  year: 1959,
  genre: 'Blues',
  nationality: 'American',
  imgSrc: require('./moanin-in-the-moonlight.jpg'),
  description:
    "'Moanin' in the Moonlight' is the first album by the Chicago blues singer Howlin' Wolf, released by Chess Records in 1959 (LP 1434). It collects singles he had recorded since 1951 in Memphis and Chicago, among them 'Moanin' at Midnight', 'How Many More Years', 'Evil' and 'Smokestack Lightnin''. Rolling Stone ranked it among the 500 greatest albums of all time. The sleeve shows an ink drawing of a wolf howling at a full moon from a rock above the hills.",
  component: MoaninInTheMoonlight,
  color: '#dcd7b8',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 160, sampleSize: 64 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How strongly the wolf answers the music: its howl, breath, tail and fur',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 2.0,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:76MT4lqzC1oSvSYnHHjMam',
};

export default moaninInTheMoonlight;
