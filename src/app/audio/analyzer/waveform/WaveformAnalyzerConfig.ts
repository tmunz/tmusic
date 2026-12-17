import { Setting, Settings, SettingType } from '../../../settings/Setting';
import { getAnalyzerModeSetting } from '../AnalyzerModeSetting';
import { BaseAnalyzerConfig, BaseAnalyzerSettingTypes } from '../AnalyzerConfig';

export interface WaveformAnalyzerSettingTypes extends BaseAnalyzerSettingTypes {
  waveformSamples?: number;
  waveformStabilize?: boolean;
}

const DEFAULT_WAVEFORM_ANALYZER_CONFIG: WaveformAnalyzerSettingTypes = {
  waveformSamples: 735, // 60 samples at 44.1kHz
  waveformStabilize: false,
};

export class WaveformAnalyzerConfig extends BaseAnalyzerConfig {
  constructor(settings: Partial<WaveformAnalyzerSettingTypes> = {}) {
    super({ ...DEFAULT_WAVEFORM_ANALYZER_CONFIG, ...settings });
  }

  get audioAnalyser(): string {
    return 'waveform';
  }

  get frameSize(): number {
    return this.waveformSamples;
  }

  get waveformSamples(): number {
    return this.config.waveformSamples;
  }

  get stabilize(): boolean {
    return this.config.waveformStabilize;
  }

  settings(): Settings {
    const analyzerModeSetting = getAnalyzerModeSetting(this.audioAnalyser);
    const waveformSettings: Settings = {
      waveformSamples: {
        id: 'waveformSamples',
        name: 'Waveform Samples',
        description: 'The number of waveform samples per frame',
        type: SettingType.NUMBER,
        params: {
          min: 1,
          max: 4096,
          step: 1,
        },
        value: this.config.waveformSamples,
      },
      waveformStabilize: {
        id: 'waveformStabilize',
        name: 'Stabilize Waveform',
        description:
          'Aligns each frame with the previous one (like the trigger of an oscilloscope), so that sustained sounds stay in place instead of jumping between phases.',
        type: SettingType.BOOLEAN,
        value: this.config.waveformStabilize,
      },
    };

    Object.values(waveformSettings).forEach((setting: Setting<any>) => {
      setting.isVisible = settings => settings.audioAnalyser?.value === this.audioAnalyser;
    });

    return {
      ...this.commonSettings,
      ...analyzerModeSetting,
      ...waveformSettings,
    };
  }
}
