import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { Visualization } from '../Visualization';
import { Crises } from './visualization/Crises';

const crises: Visualization = {
  id: 'crises',
  title: 'Crises',
  artist: 'Mike Oldfield',
  year: 1983,
  genre: 'Progressive Rock',
  nationality: 'British',
  design: 'Terry Ilott',
  imgSrc: require('./crises.jpg'),
  description:
    "'Crises' is the eighth studio album by English multi-instrumentalist and songwriter Mike Oldfield, released on 27 May 1983. The artwork features a surreal cityscape with a massive moon, creating an eerie yet captivating atmosphere. The artwork draws on motifs from the different songs of the album like the haunting 'Moonlight Shadow' or the powerful 'Shadow on the Wall'.",
  component: Crises,
  color: '#12745f',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 192 }).settings(),
  },
  spotifyUri: 'spotify:album:56irNmW0iq9Flh41YbAv55',
};

export default crises;
