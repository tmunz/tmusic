import { act, render } from '@testing-library/react';
import { RootState } from '@react-three/fiber';
import { DataTexture } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { KidA } from './KidA';
import kidA from '../index';
import { COVER_HORIZON } from './perspective';
import { PANORAMA } from './panorama';
import { landscapeShader } from './landscapeShader';
import { mountainShader } from './mountainShader';

jest.mock('../../../ui/shader-image/ShaderImage', () => ({ ShaderImage: jest.fn(() => null) }));
jest.mock('../../../sampleProvider/useSampleProviderTexture', () => ({ useSampleProviderTexture: jest.fn() }));

const shaderOf = (fragmentShader: string) => {
  const calls = jest.mocked(ShaderImage).mock.calls.filter(([props]) => props.fragmentShader === fragmentShader);
  return calls[calls.length - 1][0];
};
// The grey interference band; the mountains are a second shader below it.
const shader = () => shaderOf(landscapeShader);

const frame = (elapsedTime: number) => {
  const uniforms = shader().getUniforms;
  if (!uniforms) throw new Error('Missing terrain uniforms');
  return uniforms({ clock: { elapsedTime } } as RootState);
};

describe('Kid A landscape integration', () => {
  const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  let samples: SampleProvider;
  let updates: jest.Mock[];
  let preference: MediaQueryList;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    samples = new SampleProvider(128, 60, new Float32Array(96));
    samples.stereo = true;
    updates = [];
    jest.mocked(useSampleProviderTexture).mockImplementation(provider => {
      const update = jest.fn();
      updates.push(update);
      return [new DataTexture(new Float32Array(96 * 128), provider?.frameSize, provider?.sampleSize), update];
    });
    preference = {
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    } as unknown as MediaQueryList;
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: jest.fn(() => preference) });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalMatchMedia) Object.defineProperty(window, 'matchMedia', originalMatchMedia);
    else Reflect.deleteProperty(window, 'matchMedia');
  });

  it('uses waveform samples and offers sample visibility, contrast and threshold controls', () => {
    expect(kidA.settings?.samples?.audioAnalyser.value).toBe('waveform');
    expect(Object.keys(kidA.settings?.visualization ?? {})).toEqual([
      'dynamicMountains',
      'dynamicGround',
      'lineIndicator',
      'sampleContrast',
      'sampleThreshold',
    ]);
  });

  it('switches the dynamic mountains and the dynamic ground on by default and offers the sample controls only with the dynamic ground', () => {
    const settings = kidA.settings?.visualization ?? {};
    expect(settings.dynamicMountains.value).toBe(true);
    expect(settings.dynamicGround.value).toBe(true);
    for (const id of ['lineIndicator', 'sampleContrast', 'sampleThreshold']) {
      expect(settings[id].isVisible?.(settings)).toBe(true);
      expect(
        settings[id].isVisible?.({ ...settings, dynamicGround: { ...settings.dynamicGround, value: false } })
      ).toBe(false);
    }
  });

  it('shows nothing in place of hidden dynamic mountains', () => {
    const { container } = render(
      <KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} dynamicMountains={false} />
    );
    expect(jest.mocked(ShaderImage).mock.calls.some(([props]) => props.fragmentShader === mountainShader)).toBe(false);
    expect(container.querySelector('.mountain-field')).toBeNull();
    expect(container.querySelector('.kid-a-original-range')).not.toBeNull();
    expect(shader().width).toBe(1200);
  });

  it.each([
    [390, 844],
    [800, 800],
    [1200, 800],
    [2800, 600],
  ])("shows the artwork's grey ground lines in a %i × %i view in place of the dynamic ground", (width, height) => {
    const { container } = render(<KidA sampleProvider={samples} canvas={{ width, height }} dynamicGround={false} />);
    expect(jest.mocked(ShaderImage).mock.calls.some(([props]) => props.fragmentShader === landscapeShader)).toBe(false);
    expect(container.querySelector('.kid-a-interference')).toBeNull();
    const ground = container.querySelector('.kid-a-ground');
    const viewBox = ground?.getAttribute('viewBox') ?? '';
    expect(viewBox).toBe(container.querySelector('.kid-a-diagonals')?.getAttribute('viewBox'));
    // The effects mask's red channel holds the cover's grey ground.
    expect(ground?.querySelector('feColorMatrix')?.getAttribute('values')).toBe(
      '1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 1 0'
    );
    ground?.querySelectorAll('svg > image').forEach(image => {
      expect(image.getAttribute('mask')).toMatch(/^url\(#.+-ground\)$/);
    });
    // Wider than the cover, its outermost complete columns stretch to the view's edges, without mirroring.
    const [left, , span] = viewBox.split(' ').map(Number);
    const parts = [...(ground?.querySelectorAll(':scope > svg') ?? [])].map(part => ({
      x: Number(part.getAttribute('x')),
      width: Number(part.getAttribute('width')),
      source: Number(part.getAttribute('viewBox')?.split(' ')[2]),
      stretched: part.getAttribute('preserveAspectRatio') === 'none',
    }));
    expect(parts.length).toBe(width >= height ? 3 : 1);
    expect(Math.min(...parts.map(part => part.x))).toBeLessThanOrEqual(Math.max(left, 0) + 90);
    if (parts.length === 3) {
      expect(parts.map(part => part.stretched)).toEqual([true, false, true]);
      expect(parts[0].x).toBeCloseTo(left);
      expect(parts[0].source).toBeLessThan(1);
      expect(parts[2].x + parts[2].width).toBeCloseTo(left + span);
      expect(parts[0].x + parts[0].width).toBeCloseTo(parts[1].x);
      expect(parts[1].x + parts[1].width).toBeCloseTo(parts[2].x);
    }
    expect(ground?.innerHTML).not.toContain('scale(-1');
    expect(shaderOf(mountainShader).width).toBe(width);
  });

  it.each([
    [1200, 800],
    [390, 844],
    [1600, 600],
    [1800, 600],
    [2800, 600],
  ])('fills a %i × %i view with artwork and generated mountains', (width, height) => {
    const { container } = render(<KidA sampleProvider={samples} canvas={{ width, height }} />);
    expect(shader().width).toBe(width);
    expect(shader().height).toBe(height);
    expect(shader().objectFit).toBe('fill');
    const diagonals = container.querySelector('.kid-a-diagonals');
    expect(diagonals?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    const [left, , span, coverHeight] = (diagonals?.getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(span / coverHeight).toBeCloseTo(width / height);
    expect(left + span / 2).toBeCloseTo(320);
    // Equal horizontal/vertical artwork scale preserves the reference's black-cut angles.
    expect(width / span).toBeCloseTo(height / coverHeight);
    expect(frame(0).vanishingPoint.value.y).toBe(COVER_HORIZON);
    expect(frame(0).vanishingPoint.value.x).toBeCloseTo(0.5 + (43 / 640) * (height / width));
    const mountains = shaderOf(mountainShader);
    expect(mountains.width).toBe(width);
    expect(mountains.height).toBe(height);
    expect(mountains.objectFit).toBe('fill');
    expect(mountains.getUniforms?.({} as RootState).resolution.value).toEqual({ x: width, y: height });
    expect(container.querySelector('.kid-a-range')?.getAttribute('viewBox')).toBe(`0 0 ${width} ${height}`);
    expect(container.querySelector('.kid-a-range')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    const fragments = container.querySelectorAll('.kid-a-range-fragment');
    expect(fragments.length).toBe(width <= height * 3 ? 1 : 3);
    fragments.forEach(fragment => {
      const transform = fragment.getAttribute('transform') ?? '';
      const scale = transform.match(/scale\(([-\d.]+) ([-\d.]+)\)$/);
      expect(scale).not.toBeNull();
      expect(Math.abs(Number(scale?.[1]))).toBeCloseTo(height / PANORAMA.height);
      expect(Number(scale?.[2])).toBeCloseTo(height / PANORAMA.height);
      expect(transform).toMatch(/translate\([-.\d]+ 0\)/);
    });
  });

  it('gives each shader every uniform it declares', () => {
    render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    samples.push(new Float32Array(96).fill(0.3), new Float32Array(96).fill(0.2));
    for (const source of [landscapeShader, mountainShader]) {
      const declared = [...source.matchAll(/uniform \w+ (\w+);/g)].map(([, name]) => name);
      expect(declared.length).toBeGreaterThan(5);
      const uniforms = shaderOf(source).getUniforms?.({ clock: { elapsedTime: 0 } } as RootState) ?? {};
      expect(Object.keys(uniforms).sort()).toEqual([...declared].sort());
    }
  });

  it('waits for a nonzero viewport before mounting a WebGL canvas', () => {
    render(<KidA sampleProvider={samples} canvas={{ width: 0, height: 0 }} />);
    expect(ShaderImage).not.toHaveBeenCalled();
  });

  it('keeps the extended mountain range and its independently animated fires mounted without samples', () => {
    const { container } = render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    const range = container.querySelector('.kid-a-background');
    expect(range?.querySelector('.kid-a-original-range')).not.toBeNull();
    expect(range?.querySelectorAll('.kid-a-fire')).toHaveLength(2);
    expect(range?.querySelectorAll('feTurbulence animate')).toHaveLength(2);
    const background = range?.outerHTML;
    samples.push(new Float32Array(96).fill(0.8));
    frame(0.1);
    samples.push();
    frame(0.2);
    expect(range?.outerHTML).toBe(background);
  });

  it('keeps the paired grey and black graphic cuts in the foreground through playback and silence', () => {
    const { container } = render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    const diagonals = container.querySelector('.kid-a-diagonals');
    const original = diagonals?.outerHTML;
    expect(diagonals?.tagName).toBe('svg');
    expect(diagonals?.querySelector('[stroke]')).toBeNull();
    expect([...container.querySelectorAll('.kid-a-diagonals g')].map(group => group.getAttribute('fill'))).toEqual([
      '#030403',
    ]);
    // The cover's grey bands, from its own pixels.
    expect([...container.querySelectorAll('.kid-a-diagonals > path')].map(path => path.getAttribute('fill'))).toEqual([
      '#64696c',
      '#989da1',
      '#5f6467',
      '#515558',
    ]);
    expect(container.querySelector('.kid-a')?.lastElementChild).toBe(diagonals);
    samples.push(new Float32Array(96).fill(0.8), new Float32Array(96).fill(0.4));
    frame(0.1);
    samples.push();
    frame(0.2);
    expect(diagonals?.outerHTML).toBe(original);
  });

  it('updates both channel histories during playback and gates stale samples to zero on stop', () => {
    render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    samples.push(new Float32Array(96), new Float32Array(96).fill(0.8));
    const playing = frame(0.1);
    expect(playing.stereo.value).toBe(1);
    expect(playing.sampleActive.value).toBe(1);
    expect(updates[0]).toHaveBeenCalledTimes(1);
    expect(updates[1]).toHaveBeenCalledTimes(1);

    samples.push();
    const stopping = frame(0.2);
    expect(stopping.sampleActive.value).toBe(0);
    expect(updates[0]).toHaveBeenCalledTimes(1);
    expect(updates[1]).toHaveBeenCalledTimes(1);
  });

  it('lets the interference lines glide with the smoothly shown history instead of jumping per sample', () => {
    let now = 1000;
    jest.spyOn(performance, 'now').mockImplementation(() => now);
    render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    const shown: number[] = [];
    for (let draw = 0; draw < 240; draw++) {
      const before = Math.floor((now * 60) / 1000);
      now += 1000 / 144;
      // Samples arrive at 60 Hz, out of step with a 144 Hz screen: some draws get none, some one.
      for (let sample = before; sample < Math.floor((now * 60) / 1000); sample++)
        samples.push(new Float32Array(96).fill(0.5), new Float32Array(96).fill(0.5), ((sample + 1) * 1000) / 60);
      const uniforms = frame(draw / 144);
      expect(uniforms.historyLines.value).toBeGreaterThan(1);
      shown.push(uniforms.historyShown.value);
      // The mountains follow the same clock, never ahead of the newest frame and less than one behind it.
      const mountains = shaderOf(mountainShader).getUniforms?.({ clock: { elapsedTime: draw / 144 } } as RootState);
      expect(mountains?.historyLag.value).toBeGreaterThanOrEqual(0);
      expect(mountains?.historyLag.value).toBeLessThanOrEqual(1);
      expect(samples.received - mountains?.historyLag.value).toBeCloseTo(uniforms.historyShown.value);
    }
    const steps = shown.slice(120).map((value, at) => value - shown[119 + at]);
    expect(Math.min(...steps)).toBeGreaterThan(0.2);
    expect(Math.max(...steps)).toBeLessThan(0.7);
  });

  it('uses the mono history without updating a second channel', () => {
    samples.stereo = false;
    render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    samples.push(new Float32Array(96).fill(0.6));
    expect(frame(0.1).stereo.value).toBe(0);
    expect(updates[0]).toHaveBeenCalledTimes(1);
    expect(updates[1]).not.toHaveBeenCalled();
  });

  it('disables spatial movement for reduced-motion preferences', () => {
    Object.defineProperty(preference, 'matches', { value: true });
    render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    samples.push(new Float32Array(96).fill(0.5), undefined, performance.now() - 8);
    const uniforms = frame(0.1);
    expect(uniforms.motionStrength.value).toBe(0);
    const mountains = shaderOf(mountainShader).getUniforms?.({ clock: { elapsedTime: 0.1 } } as RootState);
    expect(mountains?.historyLag.value).toBe(0);
    expect(mountains?.paintingShift.value).toBe(0);
    expect(document.querySelectorAll('.kid-a-background feTurbulence animate')).toHaveLength(0);
  });

  it('exposes Line Indicator independently of line visibility and passes the input state to the shader', () => {
    const props = { sampleProvider: samples, canvas: { width: 1200, height: 800 } };
    const { rerender } = render(<KidA {...props} lineIndicator={0} />);
    expect(frame(0.1).lineIndicator.value).toBe(0);
    expect(frame(0.2).sampleActive.value).toBe(0);
    samples.push(new Float32Array(96).fill(0.5));
    rerender(<KidA {...props} lineIndicator={0.4} />);
    expect(frame(0.3).lineIndicator.value).toBe(0.4);
    expect(frame(0.4).sampleActive.value).toBe(1);
    rerender(<KidA {...props} lineIndicator={2} />);
    expect(frame(0.5).lineIndicator.value).toBe(1);
    rerender(<KidA {...props} lineIndicator={-1} />);
    expect(frame(0.6).lineIndicator.value).toBe(0);
  });

  it('updates motion preferences and removes its listener on unmount', () => {
    const { unmount } = render(<KidA sampleProvider={samples} canvas={{ width: 1200, height: 800 }} />);
    const listener = jest.mocked(preference.addEventListener).mock.calls[0][1] as () => void;
    Object.defineProperty(preference, 'matches', { value: true });
    act(() => listener());
    expect(frame(0.1).motionStrength.value).toBe(0);
    unmount();
    expect(preference.removeEventListener).toHaveBeenCalledWith('change', listener);
  });

  it('uses the artwork contrast by default and clamps the contrast control to its supported range', () => {
    const props = { sampleProvider: samples, canvas: { width: 1200, height: 800 } };
    const { rerender } = render(<KidA {...props} />);
    expect(frame(0.1).sampleContrast.value).toBe(1);
    rerender(<KidA {...props} sampleContrast={1.5} />);
    expect(frame(0.2).sampleContrast.value).toBe(1.5);
    rerender(<KidA {...props} sampleContrast={-1} />);
    expect(frame(0.3).sampleContrast.value).toBe(0);
    rerender(<KidA {...props} sampleContrast={20} />);
    expect(frame(0.4).sampleContrast.value).toBe(2);
  });

  it('passes the raw sample threshold to the shader and clamps its range', () => {
    const props = { sampleProvider: samples, canvas: { width: 1200, height: 800 } };
    const { rerender } = render(<KidA {...props} />);
    expect(frame(0.1).sampleThreshold.value).toBe(0.2);
    rerender(<KidA {...props} sampleThreshold={0.45} />);
    expect(frame(0.2).sampleThreshold.value).toBe(0.45);
    rerender(<KidA {...props} sampleThreshold={-1} />);
    expect(frame(0.3).sampleThreshold.value).toBe(0);
    rerender(<KidA {...props} sampleThreshold={2} />);
    expect(frame(0.4).sampleThreshold.value).toBe(1);
  });
});
