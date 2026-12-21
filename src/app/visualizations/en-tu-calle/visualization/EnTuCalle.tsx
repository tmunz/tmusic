import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { MondrianVisualization, PaintingName } from './MondrianVisualization';

export interface EnTuCalleProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  painting?: PaintingName;
  borderWidth?: number;
}

export const EnTuCalle = ({ sampleProvider, canvas, painting, borderWidth = 8.0 }: EnTuCalleProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <MondrianVisualization
        width={canvas.width}
        height={canvas.height}
        sampleProvider={sampleProvider}
        painting={painting}
        lineWidth={borderWidth}
      />
    </div>
  );
};
