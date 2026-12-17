import { Settings } from '../../../settings/Setting';
import { SpectrumAnalyzerConfig } from './SpectrumAnalyzerConfigs';

const visible = (settings: Settings) => Object.keys(settings).filter(id => settings[id].isVisible?.(settings) ?? true);

describe('SpectrumAnalyzerConfig', () => {
  it('offers the note smoothing with chromatic scale, and the spectral contrast boost without', () => {
    const bands = visible(new SpectrumAnalyzerConfig().settings());
    const notes = visible(new SpectrumAnalyzerConfig({ chromaticScale: true }).settings());

    expect(bands).toContain('spectralContrastBoost');
    expect(bands).not.toContain('noteSmoothing');
    expect(notes).toContain('noteSmoothing');
    expect(notes).not.toContain('spectralContrastBoost');
    ['frequencyBands', 'minFrequency', 'maxFrequency', 'chromaticScale'].forEach(id => {
      expect(bands).toContain(id);
      expect(notes).toContain(id);
    });
  });

  it('follows the switch between bands and notes', () => {
    const settings = new SpectrumAnalyzerConfig().settings();

    settings.chromaticScale.value = true;

    expect(visible(settings)).toContain('noteSmoothing');
    expect(visible(settings)).not.toContain('spectralContrastBoost');
  });

  it('shows none of the spectrum settings for another analyzer', () => {
    const settings = new SpectrumAnalyzerConfig({ chromaticScale: true }).settings();

    settings.audioAnalyser.value = 'waveform';

    ['frequencyBands', 'chromaticScale', 'noteSmoothing', 'spectralContrastBoost'].forEach(id => {
      expect(visible(settings)).not.toContain(id);
    });
  });

  it('has medium note smoothing unless told otherwise', () => {
    expect(new SpectrumAnalyzerConfig().noteSmoothing).toBe(0.5);
    expect(new SpectrumAnalyzerConfig({ noteSmoothing: 0.8 }).noteSmoothing).toBe(0.8);
  });

  it('has no settings for the loudness of notes: a key shows the volume of its note as it is', () => {
    const settings = new SpectrumAnalyzerConfig({ chromaticScale: true }).settings();

    expect(Object.keys(settings).filter(id => id.startsWith('note'))).toEqual(['noteSmoothing']);
  });
});
