import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { ARushOfBloodToTheHead } from './visualization/ARushOfBloodToTheHead';

const aRushOfBloodToTheHead: Visualization = {
  id: 'a-rush-of-blood-to-the-head',
  title: 'A Rush of Blood to the Head',
  artist: 'Coldplay',
  year: 2002,
  genre: 'Alternative Rock',
  nationality: 'British',
  design: 'Sølve Sundsbø',
  imgSrc: require('./a-rush-of-blood-to-the-head.jpg'),
  description:
    "'A Rush of Blood to the Head' is the second studio album by the British band Coldplay, released on 26 August 2002, with 'In My Place', 'The Scientist' and 'Clocks'. The cover is a 3D scan by the photographer Sølve Sundsbø, made in the late 1990s for the magazine Dazed & Confused, where Chris Martin found it. The scanner could not read some colours of the model's cape and turned them into spikes.",
  component: ARushOfBloodToTheHead,
  color: '#fefefe',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 32 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How far the music throws the points of the scan off',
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
  spotifyUri: 'spotify:album:0RHX9XECH8IVI3LNgWDpmQ',
};

export default aRushOfBloodToTheHead;
