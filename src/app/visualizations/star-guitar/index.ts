import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { HEARD } from '../../sampleProvider/hits';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { StarGuitar } from './visualization/StarGuitar';

const starGuitar: Visualization = {
  id: 'star-guitar',
  title: 'Star Guitar',
  artist: 'The Chemical Brothers',
  year: 2002,
  genre: 'Electronic',
  nationality: 'British',
  design: 'Kate Gibb',
  imgSrc: require('./star-guitar.jpg'),
  description:
    "'Star Guitar' is a single by the English duo The Chemical Brothers from their fourth album 'Come with Us', released in January 2002 and built on a guitar sample from David Bowie's 'Starman'. For its video Michel Gondry filmed the train ride between Nîmes and Valence at ten different times of day and let everything that passes the window appear exactly in time with the music, after he had plotted the song on graph paper.",
  component: StarGuitar,
  color: '#b9cbe0',
  settings: {
    samples: new SpectrumAnalyzerConfig({
      frequencyBands: 512,
      sampleSize: 180,
      minFrequency: HEARD.from,
      maxFrequency: HEARD.to,
    }).settings(),
    visualization: {
      sensitivity: {
        id: 'sensitivity',
        name: 'Sensitivity',
        description: 'How faint a sound may be to get its place beside the track',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0.2,
          max: 3,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:56nVadPbdCs1yGB0AtXSGp',
};

export default starGuitar;
