import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { PAPER } from './visualization/Jet';
import { LicensedToIll } from './visualization/LicensedToIll';

const licensedToIll: Visualization = {
  id: 'licensed-to-ill',
  title: 'Licensed to Ill',
  artist: 'Beastie Boys',
  year: 1986,
  genre: 'Hip-Hop',
  nationality: 'American',
  design: 'Steve Byram / World B. Omés',
  imgSrc: require('./licensed-to-ill.jpg'),
  description:
    "Here's a little story I got to tell: Beastie Boys' 'Licensed to Ill' fuses heavy rock riffs, hard hip-hop beats, and irreverent humor. Click the visualization to see how the cover mirrors that approach to music — Eat Me!",
  component: LicensedToIll,
  color: PAPER,
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 128,
      minFrequency: 0,
      maxFrequency: 12000,
      sampleSize: 64,
      stereo: true,
    }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'Density of the jet exhaust',
        type: SettingType.NUMBER,
        value: 1,
        params: { min: 0, max: 2, step: 0.05 },
      },
      contrast: {
        id: 'contrast',
        name: 'Contrast',
        description: 'Contrast of the data in the jet exhaust',
        type: SettingType.NUMBER,
        value: 2,
        params: { min: 0, max: 4, step: 0.05 },
      },
    },
  },
  spotifyUri: 'spotify:album:11oR0ZuqB3ucZwb5TGbZxb',
};

export default licensedToIll;
