import { useCallback, useEffect, useMemo } from 'react';
import { DataTexture, RGBAFormat, UnsignedByteType } from 'three';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { BROADWAY, COMPOSITION, createPainting, play } from './painting';
import { fragmentShader } from './shaders/mondrian.gsgl';

export const PAINTINGS = ['composition', 'broadway-boogie-woogie'] as const;
export type PaintingName = (typeof PAINTINGS)[number];

// white, blue, red, yellow, grey and black
const COLORS = new Float32Array(
  ['#fffffa', '#225095', '#dd0100', '#fac901', '#cdcdc6', '#000000'].flatMap(hex =>
    [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  )
);
// A line is as wide as a cell. With a line width of 8 the canvas is that many cells high, whatever its size: the
// streets of Broadway Boogie Woogie are twice as wide as the lines of a composition.
const STYLES = {
  composition: { style: COMPOSITION, rows: 90 },
  'broadway-boogie-woogie': { style: BROADWAY, rows: 45 },
};
const MIN_ROWS = 15;
const MAX_ROWS = 180;

export interface MondrianVisualizationProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  painting?: PaintingName;
  lineWidth?: number;
}

export const MondrianVisualization = ({
  width,
  height,
  sampleProvider,
  painting = PAINTINGS[0],
  lineWidth = 8,
}: MondrianVisualizationProps) => {
  const state = useMemo(
    () => ({
      painting: createPainting(Date.now(), STYLES[painting].style),
      texture: new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType),
    }),
    [painting]
  );

  useEffect(() => () => state.texture.dispose(), [state]);

  const getUniforms = useCallback(() => {
    const wanted = Math.round((STYLES[painting].rows * 8) / Math.max(lineWidth, 1));
    const rows = Math.min(Math.max(wanted, MIN_ROWS), MAX_ROWS);
    const columns = Math.max(Math.round((width / Math.max(height, 1)) * rows), MIN_ROWS);
    // the line goes once over the canvas in the time the samples last
    const { samples, active, rps } = sampleProvider;
    const across = rps > 0 ? 1 / rps : 1;
    const { cells, head } = play(state.painting, samples, active, performance.now() / 1000, columns, rows, across);
    if (state.texture.image.width !== columns || state.texture.image.height !== rows) {
      state.texture.dispose();
      state.texture = new DataTexture(cells, columns, rows, RGBAFormat, UnsignedByteType);
    }
    state.texture.image.data = cells;
    state.texture.needsUpdate = true;

    return {
      cells: { value: state.texture },
      grid: { value: { x: columns, y: rows } },
      head: { value: head },
      colors: { value: COLORS },
    };
  }, [state, sampleProvider, width, height, painting, lineWidth]);

  return (
    <ShaderImage
      objectFit="contain"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={fragmentShader}
    />
  );
};
