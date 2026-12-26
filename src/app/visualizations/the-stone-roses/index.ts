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
    "'The Stone Roses' is the debut album of the Manchester band of the same name, released on 2 May 1989 on Silvertone and produced by John Leckie. Its cover is a painting by the guitarist John Squire in the manner of Jackson Pollock, named after a song on the album: 'Bye Bye Badman'. Next to the flicked paint are the stripes of the French tricolour and lemons, which the students in the Paris riots of May 1968 held against the tear gas. Here the music paints a picture of its own with the paints of the cover, on its green. Every beat throws a splat of white at it, the harder the bigger. In between it has two hands with a line each, one for the low half of the music and one for the high half: the bass in black, the low mids dabbed on in greens, the mids in grey, the highs in thin white. The louder it is, the more paint flows, and none in silence; an attack throws the line, which makes it fast and thick and lets drops fly. When everything hits at once, the line is red, white or blue, or another of the cover's rare colours. Without music, Pollock's Full Fathom Five (1947) stands in for it.",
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
