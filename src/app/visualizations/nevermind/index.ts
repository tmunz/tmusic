import { WaveformAnalyzerConfig } from '../../audio/analyzer/waveform/WaveformAnalyzerConfig';
import { SettingType } from '../../settings/Setting';
import { Visualization } from '../Visualization';
import { Nevermind } from './visualization/Nevermind';

const nevermind: Visualization = {
  id: 'nevermind',
  title: 'Nevermind',
  artist: 'Nirvana',
  year: 1991,
  genre: 'Grunge',
  nationality: 'American',
  design: 'Robert Fisher, Kirk Weddle',
  imgSrc: require('./nevermind.jpg'),
  description:
    "'Nevermind' is the second studio album by American rock band Nirvana, released on 24 September 1991. Propelled by 'Smells Like Teen Spirit', it unexpectedly displaced Michael Jackson at the top of the Billboard 200 and carried grunge and alternative rock into the mainstream. The cover, photographed by Kirk Weddle under art direction of Robert Fisher, shows a baby swimming underwater towards a dollar bill on a fishhook. Kurt Cobain had the idea after watching a documentary on water births; the dollar was added as a wry comment on chasing money from the very start of life.",
  component: Nevermind,
  color: '#005ca7',
  settings: {
    samples: new WaveformAnalyzerConfig({ sampleSize: 256, waveformSamples: 1400 }).settings(),
    visualization: {
      intensity: {
        id: 'intensity',
        name: 'Intensity',
        description: 'How strongly the waveform colours the water, from dark blue to white',
        type: SettingType.NUMBER,
        value: 0.5,
        params: {
          min: 0,
          max: 2,
          step: 0.1,
        },
      },
      pointerSensitivity: {
        id: 'pointerSensitivity',
        name: 'Pointer Sensitivity',
        description: 'Sensitivity of the pointer movement parallax effect',
        type: SettingType.NUMBER,
        value: 1.0,
        params: {
          min: 0.0,
          max: 2.0,
          step: 0.1,
        },
      },
    },
  },
  spotifyUri: 'spotify:album:2UJcKiJxNryhL050F5Z1Fk',
};

export default nevermind;
