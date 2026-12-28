import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Bedroom } from './Bedroom';

const SIZE_RATIO = 0.8;

export interface PushTheSkyAwayProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  pointerSensitivity?: number;
}

export const PushTheSkyAway = ({ sampleProvider, canvas, pointerSensitivity = 0.5 }: PushTheSkyAwayProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Bedroom
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        perspectiveEffect={pointerSensitivity * 0.16}
      />
    </div>
  );
};
