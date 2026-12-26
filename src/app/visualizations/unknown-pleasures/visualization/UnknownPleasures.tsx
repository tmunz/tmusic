import { Pulsar } from './Pulsar';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';

const SIZE_RATIO = 0.6;

export interface UnknownPleasuresProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  baseIntensity?: number;
  sampleWeight?: number;
  dominatingWeight?: number;
}

export const UnknownPleasures = ({
  sampleProvider,
  canvas,
  baseIntensity = 0.3,
  sampleWeight = 0.3,
  dominatingWeight = 0.4,
}: UnknownPleasuresProps) => {
  const sideRatio = 7 / 10;
  const width = Math.floor(Math.min(canvas.width, canvas.height * sideRatio) * SIZE_RATIO);
  const height = Math.floor(Math.min(canvas.width / sideRatio, canvas.height) * SIZE_RATIO);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Pulsar
        width={width}
        height={height}
        sampleProvider={sampleProvider}
        intensitySettings={{ baseIntensity, sampleWeight, dominatingWeight }}
      />
    </div>
  );
};
