import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { StoneRoses } from './visualization/StoneRoses';

const theStoneRoses: Visualization = {
  id: 'the-stone-roses',
  title: 'The Stone Roses',
  artist: 'The Stone Roses',
  year: 1989,
  genre: 'Madchester',
  nationality: 'British',
  design: 'John Squire',
  imgSrc: require('./the-stone-roses.jpg'),
  description:
    "'The Stone Roses' is the debut album of the Manchester band of the same name, released on 2 May 1989 on Silvertone and produced by John Leckie. The cover is a painting by the guitarist John Squire in the manner of Jackson Pollock, titled 'Bye Bye Badman' after the album's song about the Paris riots of May 1968. Next to the flicked paint lie the stripes of the French tricolour and slices of lemon, which the students held against the tear gas. Here the music paints a picture of its own with the cover's colours – and if not, you see Pollock's 'Full Fathom Five' from 1947.",
  component: StoneRoses,
  color: '#276848',
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 128,
      minFrequency: 0,
      maxFrequency: 12000,
      sampleSize: 64,
    }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How far the music throws its paint',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0.2,
          max: 2,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:0um9FI6BLBldL5POP4D4Cw',
};

export default theStoneRoses;
