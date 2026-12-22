import { WaveformAnalyzerConfig } from '../../audio/analyzer/waveform/WaveformAnalyzerConfig';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { KidA } from './visualization/KidA';

const kidA: Visualization = {
  id: 'kid-a',
  title: 'Kid A',
  artist: 'Radiohead',
  design: 'Stanley Donwood / Thom Yorke',
  imgSrc: require('./kid-a.jpg'),
  description:
    "On 'Kid A', familiar instruments become strange terrain: fractured rhythms, icy electronics and a voice that can feel both intimate and impossibly far away. Stanley Donwood and Thom Yorke's mountain landscape gives that tension a physical form. Its vast, apparently frozen spaces are cut through by signs of heat and disturbance, matching music whose stillness always seems to conceal something unsettled.",
  component: KidA,
  color: '#101212',
  settings: {
    samples: new WaveformAnalyzerConfig({
      sampleRate: 60,
      sampleSize: 256,
      stereo: true,
    }).settings(),
    visualization: {
      lineIndicator: {
        id: 'lineIndicator',
        name: 'Sample Indicator',
        description: 'Opacity above the threshold: 0 is solid grey; 1 follows sample strength',
        type: SettingType.NUMBER,
        value: 0.5,
        params: { min: 0, max: 1, step: 0.05 },
      },
      sampleContrast: {
        id: 'sampleContrast',
        name: 'Sample Contrast',
        description:
          'Increases the transparency contrast between weak and strong samples; 0 preserves the original values',
        type: SettingType.NUMBER,
        value: 1,
        params: { min: 0, max: 2, step: 0.05 },
      },
      sampleThreshold: {
        id: 'sampleThreshold',
        name: 'Sample Threshold',
        description: 'Hide floor samples below this value; 0 shows every value',
        type: SettingType.NUMBER,
        value: 0.1,
        params: { min: 0, max: 1, step: 0.01 },
      },
    },
  },
  spotifyUri: 'spotify:album:6GjwtEZcfenmOf6l18N7T7',
};

export default kidA;
