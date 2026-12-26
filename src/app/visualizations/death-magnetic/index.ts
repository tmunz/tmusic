import { SpectrumAnalyzerConfig } from '../../audio/analyzer/spectrum/SpectrumAnalyzerConfigs';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { DeathMagnetic } from './visualization/DeathMagnetic';

const deathMagnetic: Visualization = {
  id: 'death-magnetic',
  title: 'Death Magnetic',
  artist: 'Metallica',
  year: 2008,
  genre: 'Heavy Metal',
  nationality: 'American',
  design: 'Turner Duckworth',
  imgSrc: require('./death-magnetic.jpg'),
  description:
    "'Death Magnetic' is the ninth studio album by the American heavy metal band Metallica, released in September 2008, and the first one they made with the producer Rick Rubin. The sleeve by the design agency Turner Duckworth shows a white coffin resting in a grave, with iron filings lined up along the magnetic field around it. As the designer David Turner explained, the songs are about how death, and life, repels and attracts us.",
  component: DeathMagnetic,
  color: '#ffffff',
  settings: {
    samples: new SpectrumAnalyzerConfig({ frequencyBands: 64, sampleSize: 144 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How far the music moves the magnetic poles',
        type: SettingType.NUMBER,
        value: 1,
        params: {
          min: 0,
          max: 3,
          step: 0.1,
        },
      },
      pointer: {
        id: 'pointer',
        name: 'Pointer',
        description: 'How strongly the mouse pointer bends the magnetic field',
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
  spotifyUri: 'spotify:album:3wAdN3V06Btox7NjFfBKRC',
};

export default deathMagnetic;
