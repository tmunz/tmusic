import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { GROUND } from './visualization/pieces';
import { SomethingToDieFor } from './visualization/SomethingToDieFor';

const somethingToDieFor: Visualization = {
  id: 'something-to-die-for',
  title: 'Something to Die For',
  artist: 'The Sounds',
  imgSrc: require('./something-to-die-for.jpg'),
  description:
    "'Something to Die For' is the fourth studio album by the Swedish band The Sounds, released on 29 March 2011. The band produced it themselves, and it leans further towards electronic music than the records before it. Its cover is a collage of flat fields of magenta, blue, yellow, green and black, with black spray across them. Here every field is a piece of its own: each color listens to a part of the music, from the black for the bass to the yellow for the highest tones, and its pieces leap where they point to. The louder moments spray their drops over them.",
  component: SomethingToDieFor,
  color: GROUND,
  settings: {
    // a band for each line of the spectrum, and the last two seconds of the music: to tell what is usual, and as
    // long as that the drops of the spray fly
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
