import { useEffect, useState } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { MondrianVisualization, PAINTINGS, PaintingName } from './MondrianVisualization';

// Without music the original painting stands in for the one the music would paint.
const ORIGINALS: Record<PaintingName, string> = {
  composition: require('../mondrian-info/assets/composition-in-red-yellow-blue-and-black.jpg'),
  'broadway-boogie-woogie': require('./assets/broadway-boogie-woogie.jpg'),
};

export interface EnTuCalleProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  painting?: PaintingName;
  borderWidth?: number;
}

export const EnTuCalle = ({ sampleProvider, canvas, painting = PAINTINGS[0], borderWidth = 8.0 }: EnTuCalleProps) => {
  const [active, setActive] = useState(sampleProvider.active);

  useEffect(() => {
    setActive(sampleProvider.active);
    return sampleProvider.onActiveChange(setActive);
  }, [sampleProvider]);

  const size = 0.8 * Math.min(canvas.width, canvas.height);

  return (
    <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      {/* stays mounted, so a pause does not wipe what the music has painted */}
      <div style={{ visibility: active ? 'visible' : 'hidden' }}>
        <MondrianVisualization
          width={canvas.width}
          height={canvas.height}
          sampleProvider={sampleProvider}
          painting={painting}
          lineWidth={borderWidth}
        />
      </div>
      {!active && (
        <img
          src={ORIGINALS[painting] ?? ORIGINALS[PAINTINGS[0]]}
          alt={painting}
          style={{ position: 'absolute', width: size, height: size, objectFit: 'contain' }}
        />
      )}
    </div>
  );
};
