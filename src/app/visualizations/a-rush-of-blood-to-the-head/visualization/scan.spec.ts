import fs from 'fs';
import path from 'path';
import { createSpikes, edgesOf, pitchOf, seen, wayToEdge } from './scan';

/** The points and triangles of figure.glb. */
const readFigure = () => {
  const file = fs.readFileSync(path.join(__dirname, 'figure.glb'));
  const length = file.readUInt32LE(12);
  const { accessors, bufferViews } = JSON.parse(file.toString('utf8', 20, 20 + length));
  const partOf = (accessor: number) => {
    const { byteOffset, byteLength } = bufferViews[accessors[accessor].bufferView];
    const start = file.byteOffset + 28 + length + byteOffset;
    return file.buffer.slice(start, start + byteLength);
  };
  return { points: new Float32Array(partOf(0)), triangles: new Uint16Array(partOf(2)) };
};

describe('scan', () => {
  const { points, triangles } = readFigure();
  const count = points.length / 3;

  it('is a mesh of the points it has', () => {
    expect(count).toBeGreaterThan(5000);
    expect(triangles.reduce((most, point) => Math.max(most, point), 0)).toBe(count - 1);
  });

  it('hears the lowest tones at the bottom and the highest ones at the top', () => {
    const heights = Array.from(seen(points)).filter((_, i) => i % 2 === 1);
    expect(pitchOf(Math.min(...heights))).toBeLessThan(0.01);
    expect(pitchOf(Math.max(...heights))).toBeGreaterThan(0.97);
    expect(pitchOf(100)).toBeGreaterThan(pitchOf(-100));
    const { spike, heard } = createSpikes(points);
    heights.forEach((y, i) => {
      // more than a point can be drawn along with its neighbour
      if (spike[3 * i] > 60) expect(heard[2 * i]).toBeCloseTo(pitchOf(y));
    });
  });

  it('has spikes only on its right side', () => {
    const { spike, heard } = createSpikes(points);
    const way = wayToEdge(seen(points));
    let loose = 0;
    for (let i = 0; i < count; i++) {
      expect(spike[3 * i]).toBeGreaterThanOrEqual(0);
      expect(heard[2 * i]).toBeGreaterThanOrEqual(0);
      expect(heard[2 * i]).toBeLessThanOrEqual(1);
      if (way[i] > 60) expect(spike[3 * i]).toBe(0);
      if (spike[3 * i] > 60) loose++;
    }
    expect(loose).toBeGreaterThan(40);
  });

  it('draws an edge between two triangles once', () => {
    expect(edgesOf([0, 1, 2, 2, 1, 3])).toHaveLength(5 * 2);
  });
});
