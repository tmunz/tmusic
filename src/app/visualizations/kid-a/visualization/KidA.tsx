import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { KidALandscape } from './KidALandscape';
import './KidA.css';

interface KidAProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  lineIndicator?: number;
  sampleContrast?: number;
  sampleThreshold?: number;
}

export const KidA = ({
  sampleProvider,
  canvas,
  lineIndicator = 1,
  sampleContrast = 1,
  sampleThreshold = 0.2,
}: KidAProps) => {
  return (
    <div className="kid-a" role="img" aria-label="Kid A mountain landscape responding to sound">
      {canvas.width > 0 && canvas.height > 0 && (
        <KidALandscape
          sampleProvider={sampleProvider}
          width={canvas.width}
          height={canvas.height}
          lineIndicator={lineIndicator}
          sampleContrast={sampleContrast}
          sampleThreshold={sampleThreshold}
        />
      )}
    </div>
  );
};
