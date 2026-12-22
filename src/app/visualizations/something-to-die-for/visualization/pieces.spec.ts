import { Shape, ShapeGeometry, Vector2 } from 'three';
import { PIECES } from './pieces';

const pointsOf = (outline: number[]) =>
  Array.from({ length: outline.length / 2 }, (_, i) => new Vector2(outline[i * 2], outline[i * 2 + 1]));

const contains = (outline: number[], x: number, y: number) => {
  const points = pointsOf(outline);
  let inside = false;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  });
  return inside;
};

describe('cover pieces', () => {
  it('triangulates every complete outline without losing any of its filled area', () => {
    PIECES.forEach(piece => {
      // ShapeGeometry stores positions as Float32, including fractional corners.
      const points = pointsOf(piece.outline.map(Math.fround));
      const area =
        Math.abs(
          points.reduce((sum, a, i) => {
            const b = points[(i + 1) % points.length];
            return sum + a.x * b.y - b.x * a.y;
          }, 0)
        ) / 2;
      const geometry = new ShapeGeometry(new Shape(points));
      const index = geometry.getIndex()!;
      const positions = geometry.getAttribute('position');
      let filled = 0;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        filled +=
          Math.abs(
            (positions.getX(b) - positions.getX(a)) * (positions.getY(c) - positions.getY(a)) -
              (positions.getX(c) - positions.getX(a)) * (positions.getY(b) - positions.getY(a))
          ) / 2;
      }
      geometry.dispose();
      expect(area).toBeGreaterThan(0);
      expect(filled).toBeCloseTo(area, 3);
      expect('holes' in piece).toBe(false);
    });
  });

  it('keeps the top magenta field filled beneath the black patch and beside the yellow diagonal', () => {
    const magenta = PIECES.find(piece => piece.color === 0 && contains(piece.outline, 600, 350))!;

    expect(contains(magenta.outline, 560, 250)).toBe(true);
    expect(contains(magenta.outline, 715, 335)).toBe(true);
  });
});
