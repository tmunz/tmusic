import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { DancingDummies } from './visualization/DancingDummies';

const upstairsAtErics: Visualization = {
  id: 'upstairs-at-erics',
  title: "Upstairs at Eric's",
  artist: 'Yazoo',
  year: 1982,
  genre: 'Synth-Pop',
  nationality: 'British',
  imgSrc: require('./upstairs-at-erics.jpg'),
  description:
    "'Upstairs at Eric's' is the debut album of the English synth-pop duo Yazoo, Alison Moyet and Vince Clarke, released on Mute in August 1982. It is named after Eric Radcliffe, who produced it with the band at his Blackwing Studios in London. Its cover shows a pair of dummies in halves in a bare room, the torsos at a table and the legs on the chairs beside it. When the music starts they push themselves off the table, onto their legs, stand up and dance: the lows make them step, the mids move the arms of one and the highs those of the other. In silence they go back to their table.",
  component: DancingDummies,
  color: '#afac9b',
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
        description: 'How far the dummies move as they dance',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0.2,
          max: 1.5,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:7ANiOkCxzT2FOeS5qS5bkF',
};

export default upstairsAtErics;
