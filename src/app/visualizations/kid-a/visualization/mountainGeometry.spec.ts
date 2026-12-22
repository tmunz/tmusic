import { createMountainProfile, paintMountain } from './mountainGeometry';
import { mountainMesh } from './mountainMesh';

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
