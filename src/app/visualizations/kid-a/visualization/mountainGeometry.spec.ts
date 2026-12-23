import { createMountainProfile, paintMountain } from './mountainGeometry';
import { mountainMesh, mountainSurface, paintMountainFaces } from './mountainMesh';

const testContext = () => {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('Missing canvas context');
  context.createLinearGradient = jest.fn(() => ({ addColorStop: jest.fn() }) as unknown as CanvasGradient);
  return context;
};

const notes = (...bands: number[]): Float32Array => {
  const frame = new Float32Array(96);
  bands.forEach(band => (frame[band] = 0.8));
  return frame;
};
const summit = (profile: number[]) => profile.indexOf(Math.max(...profile));

it('generates distinct contours for nearby frequencies instead of selecting among a few silhouettes', () => {
  const profiles = [5, 6, 7, 8, 9, 10].map(band => createMountainProfile(notes(band)));
  expect(new Set(profiles.map(profile => JSON.stringify(profile))).size).toBe(6);
  expect(summit(profiles[5])).toBeGreaterThan(summit(profiles[0]));
  profiles.forEach(profile => {
    expect(profile[0]).toBe(0);
    expect(profile[profile.length - 1]).toBe(0);
    expect(Math.max(...profile)).toBeCloseTo(1);
    expect(profile.every(value => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
  });
});

it('captures multiple frequency peaks and excludes the sustained tones behind the beat', () => {
  const bass = createMountainProfile(notes(0));
  const treble = createMountainProfile(notes(70));
  const chord = createMountainProfile(notes(0, 70));
  expect(chord[summit(bass)]).toBeGreaterThan(treble[summit(bass)]);
  expect(chord[summit(treble)]).toBeGreaterThan(bass[summit(treble)]);
  expect(createMountainProfile(notes(0, 70), notes(0))).toEqual(treble);
});

it('returns no beat ridge from silence or an unchanged spectrum and handles different band counts', () => {
  expect(createMountainProfile(new Float32Array(96))).toEqual(new Array(65).fill(0));
  expect(createMountainProfile(notes(0, 70), notes(0, 70))).toEqual(new Array(65).fill(0));
  for (const count of [1, 8, 128, 4096]) {
    const profile = createMountainProfile(new Float32Array(count).fill(0.6));
    expect(profile).toHaveLength(65);
    expect(Math.max(...profile)).toBeCloseTo(1);
  }
});

it('maps intact snowy rock patches onto textured triangular faces', () => {
  const context = testContext();
  const getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const draw = jest.spyOn(context, 'drawImage');
  const transform = jest.spyOn(context, 'transform');
  const source = document.createElement('canvas');
  source.width = 640;
  source.height = 640;
  const material = { image: source, ridge: new Array(640).fill(200) };
  paintMountain(createMountainProfile(notes(10)), material);
  const originals = draw.mock.calls.filter(call => call[0] === source);
  expect(originals).toHaveLength(1);
  expect(originals[0].slice(1)).toEqual([0, 208, 640, 432, 0, 0, 640, 432]);
  expect(draw.mock.calls.some(call => Number(call.length) === 3 && call[0] !== source)).toBe(true);
  expect(transform.mock.calls.length).toBeGreaterThan(2);
  expect(transform.mock.calls.every(matrix => matrix.every(Number.isFinite))).toBe(true);
  draw.mockRestore();
  transform.mockRestore();
  getContext.mockRestore();
});

it('fills a continuous ridge down to its base even when both edge heights are above zero', () => {
  const context = testContext();
  const getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const line = jest.spyOn(context, 'lineTo');
  const mountain = paintMountain([0.37, 0.71, 0.42], null);
  expect(line).toHaveBeenCalledWith(mountain.image.width, mountain.image.height);
  expect(line).toHaveBeenCalledWith(0, mountain.image.height);
  line.mockRestore();
  getContext.mockRestore();
});

it('moves the material independently of the silhouette and mirrors its continuation at the cover edge', () => {
  const context = testContext();
  const getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const transform = jest.spyOn(context, 'transform');
  const mirror = jest.spyOn(context, 'scale');
  const source = document.createElement('canvas');
  source.width = 640;
  source.height = 640;
  const material = { image: source, ridge: new Array(640).fill(200) };
  const first = paintMountain([0.6, 0.6], material, [0.2, 0.4]);
  const original = JSON.stringify(transform.mock.calls);
  expect(mirror).toHaveBeenCalledWith(-1, 1);
  transform.mockClear();
  const moved = paintMountain([0.6, 0.6], material, [1.2, 1.4]);
  expect(moved).not.toBe(first);
  expect(JSON.stringify(transform.mock.calls)).not.toBe(original);
  transform.mockRestore();
  mirror.mockRestore();
  getContext.mockRestore();
});

it('retains a strong summit while removing small ripples from its straight faces', () => {
  const heights = [0, 0.203, 0.4, 0.6, 0.403, 0.2, 0];
  expect(
    mountainMesh(
      heights,
      heights.map(() => 1)
    )
  ).toEqual([0, 3, 6]);
  expect(mountainMesh([0, 0, 0], [0.72, 0.8, 1.04])).toEqual([0, 1, 2]);
});

it('builds sloping shoulder faces while preserving the waveform skyline and a closed base', () => {
  const profile = [0.2, 0.4, 0.8, 0.4, 0.2],
    base = profile.map(() => 1),
    mesh = [0, 2, 4];
  const surface = mountainSurface(profile, base, mesh, 768);
  expect(surface).toHaveLength(3);
  expect(surface[0][1][0]).toBe(384);
  expect(surface[1][1][0]).toBeGreaterThan(384);
  expect(surface[2][1]).toEqual([384, 768]);
  surface.forEach((row, depth) =>
    row.forEach((point, index) => {
      if (depth === 0) {
        expect(point[0]).toBeGreaterThanOrEqual(0);
        expect(point[0]).toBeLessThanOrEqual(768);
      }
      expect(point[1]).toBeGreaterThanOrEqual(0);
      expect(point[1]).toBeLessThanOrEqual(768 + 1e-9);
      if (index) expect(point[0]).toBeGreaterThan(row[index - 1][0]);
    })
  );
  expect(surface[2][0][0]).toBeLessThan(0);
  expect(surface[2][2][0]).toBeGreaterThan(768);
});

it('fans the painted slopes toward the viewer around the cover vanishing point', () => {
  const profile = new Array(21).fill(0.5),
    base = profile.map(() => 1);
  const surface = mountainSurface(profile, base, [0, 11, 20], 1000, 0.55);
  surface.forEach(row => expect(row[1][0]).toBeCloseTo(550));
  expect(surface[2][0][0]).toBeLessThan(surface[1][0][0]);
  expect(surface[1][0][0]).toBeLessThan(surface[0][0][0]);
  expect(surface[2][2][0]).toBeGreaterThan(surface[1][2][0]);
  expect(surface[1][2][0]).toBeGreaterThan(surface[0][2][0]);
});

it('keeps material subdivisions stable when the silhouette changes', () => {
  const context = testContext();
  const transform = jest.spyOn(context, 'transform');
  const source = document.createElement('canvas');
  source.width = source.height = 640;
  const material = { image: source, ridge: new Array(640).fill(200) };
  const profile = new Array(257).fill(0.4),
    base = profile.map(() => 1.04),
    texture = profile.map((_, index) => 0.2 + index / 256);
  paintMountainFaces(context, profile, base, texture, material, 768);
  const faces = transform.mock.calls.length;
  transform.mockClear();
  paintMountainFaces(
    context,
    profile.map((_, index) => 0.3 + Math.sin(index / 8) * 0.2),
    base,
    texture,
    material,
    768
  );
  expect(faces).toBe(256);
  expect(transform).toHaveBeenCalledTimes(faces);
  transform.mockRestore();
});

it('retains a small nearby summit when an unrelated louder peak enters the view', () => {
  const profile = new Array(25).fill(0);
  profile[2] = 0.025;
  const base = profile.map(() => 1.04);
  expect(mountainMesh(profile, base)).toContain(2);
  profile[20] = 0.9;
  expect(mountainMesh(profile, base)).toContain(2);
});

it('keeps the brush strokes in the painting proportions instead of stretching them down the slopes', () => {
  const context = testContext();
  const transform = jest.spyOn(context, 'transform');
  const source = document.createElement('canvas');
  source.width = 2000;
  source.height = 700;
  const material = { image: source, ridge: new Array(2000).fill(300) };
  const profile = new Array(257).fill(0.3),
    base = profile.map(() => 1.04),
    texture = profile.map((_, index) => 0.2 + index / 256);
  paintMountainFaces(context, profile, base, texture, material, 1200, 0.5, 800);
  expect(transform.mock.calls.length).toBe(256);
  // The vertical scale from painting to screen (d) equals the horizontal scale along the skyline (a of
  // the first face); only the fanned-out foot is wider.
  const skyline = transform.mock.calls[0][0];
  transform.mock.calls.forEach(([, , , d]) => expect(d / skyline).toBeCloseTo(1, 2));
  transform.mockRestore();
});

it('paints the segment where the two mirrored halves of the ridge meet, without smearing one column', () => {
  const context = testContext();
  const transform = jest.spyOn(context, 'transform');
  const source = document.createElement('canvas');
  source.width = 2000;
  source.height = 700;
  const material = { image: source, ridge: new Array(2000).fill(300) };
  const profile = new Array(257).fill(0.3),
    base = profile.map(() => 1.04),
    // Mirrored between two mesh columns (128 and 132), so one segment carries a quarter of the usual material.
    texture = profile.map((_, index) => 1 - Math.abs(index - 130.5) / 256);
  paintMountainFaces(context, profile, base, texture, material, 1200, 0.5, 800);
  // Every face is painted: none is left as a plain strip because its two corners share one painted column.
  expect(transform).toHaveBeenCalledTimes(256);
  const scales = transform.mock.calls.map(([a, b]) => Math.hypot(a, b));
  expect(Math.max(...scales)).toBeLessThan(Math.min(...scales) * 3);
  transform.mockRestore();
});
