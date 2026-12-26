import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { FloppyDisk } from './FloppyDisk';

const SIZE_RATIO = 0.9;

export interface BlueMondayProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  coverOpacity?: number;
  dataStartAngle?: number;
}

export const BlueMonday = ({ sampleProvider, canvas, coverOpacity, dataStartAngle }: BlueMondayProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <FloppyDisk
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        coverOpacity={coverOpacity}
        dataStartAngle={dataStartAngle}
      />
    </div>
  );
};
