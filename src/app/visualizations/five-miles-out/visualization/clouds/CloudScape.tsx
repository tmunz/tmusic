import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  Camera,
  DataTexture,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import { useReferenceObject } from '../../../../utils/ReferenceObjectContext';
import { useWorleyNoise3D } from '../../../../utils/noise/useWorleyNoise3D';
import { SampleProvider } from '../../../../sampleProvider/SampleProvider';
import {
  backgroundFragmentShader,
  BRUSH_SIZE,
  cloudScapeFragmentShader,
  DETAIL_ROTATION,
  DETAIL_TILE,
  FINE_ROTATION,
  FINE_TILE,
  foregroundFragmentShader,
  fullscreenVertexShader,
  MACRO_TILE,
  NOISE_SIZE,
  paintFragmentShader,
  resolveFragmentShader,
  SHAPE_TILE,
  skyLayerOffset,
  SOUND_BLUR_RATIO,
  STROKE_AXES,
  STROKE_PERIOD,
  STROKE_UNIT,
  TOWER_POSITION,
} from './cloudScapeShader';
import { createFullscreenTriangle } from './SkyBackdrop';

export interface CloudScapeProps {
  sampleProvider?: SampleProvider;
  // centre of the area the sound is spread over, relative to the reference object; y is the height of the cloud deck
  position?: [number, number, number];
  // width (frequency axis) and depth (time axis) of that area
  size?: [number, number];
  heightScale?: number;
  // size of the cloud rendering relative to the canvas, reduced further if the frame rate stays low
  resolution?: number;
}

// height the loudest sound lifts the clouds at heightScale 1
const SOUND_HEIGHT = 1500;
// emphasises the peaks of the spectrum
const SOUND_CURVE = 3;
// more frequency bands than this are not told apart by the clouds
const MAX_SOUND_BANDS = 128;
// how far the sound is blurred along the time axis at least: in samples, and in units of the world
const MIN_SOUND_BLUR_ROWS = 1.2;
const MIN_SOUND_BLUR = 18;
// how far the sound, and its swell, are blurred across the frequencies, relative to their number
const BAND_BLUR = 0.035;
const SWELL_BLUR = 0.06;
const MIN_RESOLUTION = 0.25;
const MIN_FPS = 45;
// largest radius of the brush the clouds are painted with, in pixels of their rendering
const MAX_BRUSH = 6;

const fraction = (value: number) => value - Math.floor(value);

// offset of a noise that is rotated around y, in tiles; drift lets it move sideways, rise lets it move up or down
const rotatedOffset = (
  target: Vector3,
  x: number,
  z: number,
  angle: number,
  tile: number,
  drift: number,
  rise: number
) => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return target.set(fraction((cos * x - sin * z) / tile + drift), fraction(rise), fraction((sin * x + cos * z) / tile));
};

// The sound, in each channel blurred further along the time axis than in the one before: the further away the
// clouds are, the less of the changes of the sound they can follow without flickering.
interface SoundTexture {
  texture: DataTexture;
  width: number;
  height: number;
  levels: Float32Array;
  // how far the first channel is blurred, in units of the world
  blur: number;
}

const SOUND_CHANNELS = 4;

const createSoundTexture = (width: number, height: number): SoundTexture => {
  const data = new Uint8Array(width * height * SOUND_CHANNELS);
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, width, height, levels: new Float32Array(width * height), blur: 1 };
};

// how much of every sample a smoothing filter keeps for the next, to blur by a standard deviation when it is run
// forth and back again
const smoothing = (deviation: number) => {
  const variance = deviation * deviation;
  return (variance + 1 - Math.sqrt(2 * variance + 1)) / variance;
};

// Blurs the columns of the values by a standard deviation (in rows).
const blurAlongTime = (values: Float32Array, width: number, height: number, deviation: number) => {
  const keep = smoothing(deviation);
  for (let j = 0; j < width; j++) {
    let value = values[j];
    for (let i = 0; i < height; i++) {
      value = values[i * width + j] += (value - values[i * width + j]) * keep;
    }
    for (let i = height - 1; i >= 0; i--) {
      value = values[i * width + j] += (value - values[i * width + j]) * keep;
    }
  }
};

// Blurs the rows of the values by a standard deviation (in bands).
const blurAcrossBands = (values: Float32Array, width: number, height: number, deviation: number) => {
  const keep = smoothing(deviation);
  for (let i = 0; i < height; i++) {
    const row = i * width;
    let value = values[row];
    for (let j = 0; j < width; j++) {
      value = values[row + j] += (value - values[row + j]) * keep;
    }
    for (let j = width - 1; j >= 0; j--) {
      value = values[row + j] += (value - values[row + j]) * keep;
    }
  }
};

/**
 * Sky and volumetric clouds, raymarched at reduced resolution into two layers:
 * what lies behind the reference object, and the clouds between it and the camera, which are blended over the scene.
 * What lies behind is blended over time, which calms what is left of the flicker, and both are painted over,
 * to look like the brushwork of the cover.
 */
export const CloudScape = ({
  sampleProvider,
  position = [-90, -150, -600],
  size = [1100, 1600],
  heightScale = 0.3,
  resolution = 0.5,
}: CloudScapeProps) => {
  const { referenceObjectRef } = useReferenceObject();
  const noise = useWorleyNoise3D(NOISE_SIZE);
  const soundTexture = useRef<SoundTexture | undefined>(undefined);
  const scroll = useRef({ newest: undefined as Float32Array | undefined, rows: 0, rate: 60 });
  const quality = useRef({ scale: 1, frames: 0, time: 0, pause: 2, fps: 0, inVain: 0, settled: false });

  const pass = useMemo(() => {
    const geometry = createFullscreenTriangle();

    const createTarget = () => {
      const target = new WebGLRenderTarget(1, 1, { count: 2, depthBuffer: false, type: HalfFloatType });
      target.textures.forEach(texture => {
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
      });
      return target;
    };
    const target = createTarget();
    const painted = createTarget();
    const history = [0, 1].map(() => {
      const target = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
      target.texture.minFilter = LinearFilter;
      target.texture.magFilter = LinearFilter;
      target.texture.generateMipmaps = false;
      return target;
    });

    const clouds = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        uNoise: { value: null },
        uSound: { value: null },
        uSoundSize: { value: new Vector2(1, 1) },
        uSoundScroll: { value: 0 },
        uSoundBlur: { value: 1 },
        uCameraWorld: { value: new Matrix4() },
        uProjectionInverse: { value: new Matrix4() },
        uCameraPos: { value: new Vector3() },
        uShapeOffset: { value: new Vector3() },
        uDetailOffset: { value: new Vector3() },
        uFineOffset: { value: new Vector3() },
        uMacroOffset: { value: new Vector2() },
        uStreakOffset: { value: new Vector2() },
        uField: { value: new Vector4(0, 0, 1, 1) },
        uSoundHeight: { value: 0 },
        uDeck: { value: 0 },
        uSplit: { value: 0 },
        uTower: { value: new Vector2() },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: cloudScapeFragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    const resolve = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        uCurrent: { value: target.textures[0] },
        uHistory: { value: null },
        uTexel: { value: new Vector2(1, 1) },
        uCameraWorld: clouds.uniforms.uCameraWorld,
        uProjectionInverse: clouds.uniforms.uProjectionInverse,
        uPreviousProjection: { value: new Matrix4() },
        uPreviousView: { value: new Matrix3() },
        uCameraMove: { value: new Vector3() },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: resolveFragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    const paint = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        uBackground: { value: null },
        uForeground: { value: target.textures[1] },
        uTexel: { value: new Vector2(1, 1) },
        uBrush: { value: 1 },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: paintFragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    const scene = new Scene();
    const mesh = new Mesh<BufferGeometry, ShaderMaterial>(geometry, clouds);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const textureSize = { value: new Vector2(1, 1) };
    const background = new ShaderMaterial({
      uniforms: {
        uTexture: { value: painted.textures[0] },
        uTextureSize: textureSize,
        uCameraWorld: clouds.uniforms.uCameraWorld,
        uProjectionInverse: clouds.uniforms.uProjectionInverse,
        uStrokeOrigin: { value: new Vector4() },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: backgroundFragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    const foreground = new ShaderMaterial({
      uniforms: { uTexture: { value: painted.textures[1] }, uTextureSize: textureSize },
      vertexShader: fullscreenVertexShader,
      fragmentShader: foregroundFragmentShader,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      premultipliedAlpha: true,
    });

    return {
      geometry,
      target,
      history,
      painted,
      textureSize,
      clouds,
      resolve,
      paint,
      scene,
      mesh,
      camera: new Camera(),
      background,
      foreground,
    };
  }, []);

  useEffect(
    () => () => {
      pass.geometry.dispose();
      pass.target.dispose();
      pass.history.forEach(target => target.dispose());
      pass.painted.dispose();
      pass.clouds.dispose();
      pass.resolve.dispose();
      pass.paint.dispose();
      pass.background.dispose();
      pass.foreground.dispose();
      soundTexture.current?.texture.dispose();
      soundTexture.current = undefined;
    },
    [pass]
  );

  const updateSound = (delta: number) => {
    const bands = Math.max(1, sampleProvider?.frameSize ?? 1);
    const width = Math.min(bands, MAX_SOUND_BANDS);
    const height = Math.max(1, sampleProvider?.sampleSize ?? 1);
    let sound = soundTexture.current;
    if (!sound || sound.width !== width || sound.height !== height) {
      sound?.texture.dispose();
      sound = soundTexture.current = createSoundTexture(width, height);
    }
    const { levels } = sound;
    for (let i = 0; i < height; i++) {
      const frame = sampleProvider?.get(i);
      for (let j = 0; j < width; j++) {
        const value = frame?.[Math.floor((j * bands) / width)] ?? 0;
        levels[i * width + j] = Math.min(1, Math.pow(Math.abs(value), SOUND_CURVE)) * 255;
      }
    }
    // A single frequency that sounds on would draw a long narrow ridge through the clouds: let it spread.
    blurAcrossBands(levels, width, height, Math.max(0.5, width * BAND_BLUR));
    // The first channel is blurred just enough for the clouds to rise and sink instead of jumping
    // from one sample to the next.
    const rowDepth = size[1] / height;
    const blur = Math.max(MIN_SOUND_BLUR_ROWS, MIN_SOUND_BLUR / rowDepth);
    const data = sound.texture.image.data as Uint8Array;
    for (let channel = 0; channel < SOUND_CHANNELS; channel++) {
      // blurring what is blurred already: the variances add up
      const before = channel === 0 ? 0 : blur * Math.pow(SOUND_BLUR_RATIO, channel - 1);
      const now = blur * Math.pow(SOUND_BLUR_RATIO, channel);
      blurAlongTime(levels, width, height, Math.sqrt(now * now - before * before));
      // the last channel is the swell of the sound that carries the billows: also blurred across the frequencies
      if (channel === SOUND_CHANNELS - 1) blurAcrossBands(levels, width, height, Math.max(1, width * SWELL_BLUR));
      for (let i = 0; i < levels.length; i++) {
        data[i * SOUND_CHANNELS + channel] = levels[i];
      }
    }
    sound.texture.needsUpdate = true;
    sound.blur = blur * rowDepth;

    // The samples arrive at their own pace, none, one or two per rendered frame, and each moves the sound by a
    // whole row. To let it flow evenly, the rows that came in are scrolled through at the average rate instead.
    const { current } = scroll;
    const frames = sampleProvider?.samples ?? [];
    const arrived = current.newest ? frames.indexOf(current.newest) : -1;
    current.newest = frames[0];
    if (arrived < 0 || delta <= 0 || delta > 0.25) {
      current.rows = 0;
    } else {
      current.rate += (arrived / delta - current.rate) * Math.min(1, delta * 0.5);
      // Keeps a reserve of rows, to have something to scroll through when no sample arrives.
      // It is steered gently: the reserve goes up and down with every frame, and the flow should not follow that.
      const scrolled = current.rate * delta * (1 + 0.12 * (current.rows - 1.5));
      current.rows = Math.min(4, Math.max(0, current.rows + arrived - scrolled));
    }
    return sound;
  };

  // The clouds are costly to render. While the frame rate stays low, they are rendered smaller.
  const adaptResolution = (delta: number) => {
    const { current } = quality;
    // long frames are no animation: the tab was hidden or something had to load
    if (current.settled || delta > 0.25) return;
    if (current.pause > 0) {
      current.pause -= delta;
      return;
    }
    current.frames++;
    current.time += delta;
    if (current.time < 1) return;
    const fps = current.frames / current.time;
    current.frames = 0;
    current.time = 0;

    // if it did not help twice in a row, something else is slow: take it back and leave it
    current.inVain = current.fps > 0 && fps < current.fps * 1.1 ? current.inVain + 1 : 0;
    if (current.inVain >= 2) {
      current.scale /= 0.8 * 0.8;
      current.settled = true;
    } else if (fps < MIN_FPS && resolution * current.scale * 0.8 >= MIN_RESOLUTION) {
      current.scale *= 0.8;
      current.fps = fps;
      current.pause = 0.5;
    } else {
      current.fps = 0;
    }
  };

  const referencePosition = useMemo(() => new Vector3(), []);
  const cameraWorldPosition = useMemo(() => new Vector3(), []);
  // where the camera was in the previous frame, and which of the two history targets holds that frame
  const previousCamera = useRef({
    known: false,
    flip: false,
    position: new Vector3(),
    view: new Matrix3(),
    projection: new Matrix4(),
  });

  useFrame(({ gl, camera, size: canvas, clock }, delta) => {
    referenceObjectRef.current?.getWorldPosition(referencePosition);
    const { x, z } = referencePosition;
    const time = clock.elapsedTime;
    const uniforms = pass.clouds.uniforms;

    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    uniforms.uCameraWorld.value.copy(camera.matrixWorld);
    uniforms.uProjectionInverse.value.copy(camera.projectionMatrixInverse);
    uniforms.uCameraPos.value.setFromMatrixPosition(camera.matrixWorld);
    uniforms.uSplit.value = uniforms.uCameraPos.value.distanceTo(referencePosition);
    uniforms.uCameraPos.value.x -= x;
    uniforms.uCameraPos.value.z -= z;

    // The noise stays where it is in the world while the field follows the reference object.
    // Only the fractions are passed on, so that the precision does not suffer the further the flight goes.
    uniforms.uShapeOffset.value.set(
      fraction(x / SHAPE_TILE + time * 0.0005),
      fraction(-time * 0.0007),
      fraction(z / SHAPE_TILE)
    );
    // the smaller the billows, the faster they well up
    rotatedOffset(uniforms.uDetailOffset.value, x, z, DETAIL_ROTATION, DETAIL_TILE, time * 0.004, -time * 0.012);
    rotatedOffset(uniforms.uFineOffset.value, x, z, FINE_ROTATION, FINE_TILE, time * 0.01, -time * 0.03);
    uniforms.uMacroOffset.value.set(fraction(x / MACRO_TILE), fraction(z / MACRO_TILE));
    uniforms.uStreakOffset.value.set(...skyLayerOffset(x, z, time));

    const sound = updateSound(delta);
    uniforms.uNoise.value = noise;
    uniforms.uSound.value = sound.texture;
    uniforms.uSoundSize.value.set(sound.width, sound.height);
    uniforms.uSoundScroll.value = scroll.current.rows / sound.height;
    uniforms.uSoundBlur.value = sound.blur;
    // the storm tower stays behind where the flight started
    uniforms.uTower.value.set(TOWER_POSITION[0] - x, TOWER_POSITION[1] - z);
    uniforms.uField.value.set(position[0], position[2], size[0], size[1]);
    uniforms.uSoundHeight.value = heightScale * SOUND_HEIGHT;
    uniforms.uDeck.value = position[1];

    adaptResolution(delta);
    const scale = resolution * quality.current.scale;
    const width = Math.max(1, Math.round(canvas.width * scale));
    const height = Math.max(1, Math.round(canvas.height * scale));
    if (pass.target.width !== width || pass.target.height !== height) {
      pass.target.setSize(width, height);
      pass.history.forEach(target => target.setSize(width, height));
      pass.painted.setSize(width, height);
      pass.textureSize.value.set(width, height);
      pass.resolve.uniforms.uTexel.value.set(1 / width, 1 / height);
      pass.paint.uniforms.uTexel.value.set(1 / width, 1 / height);
      // a larger brush would leave gaps between the places it looks at
      pass.paint.uniforms.uBrush.value = Math.min(MAX_BRUSH, BRUSH_SIZE * height);
    }

    const previousTarget = gl.getRenderTarget();
    pass.mesh.material = pass.clouds;
    gl.setRenderTarget(pass.target);
    gl.render(pass.scene, pass.camera);

    // blended with the frames before, seen from where the camera was then
    const { current: before } = previousCamera;
    const [read, write] = before.flip ? pass.history : [pass.history[1], pass.history[0]];
    before.flip = !before.flip;
    const cameraPosition = cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    if (!before.known) {
      before.known = true;
      before.position.copy(cameraPosition);
      before.view.setFromMatrix4(camera.matrixWorldInverse);
      before.projection.copy(camera.projectionMatrix);
    }
    // the strokes of the pencil stay where they are in the world: where the camera is along their axes
    const [a, b, c, d] = STROKE_AXES.map(([ax, ay, az]) => {
      const along = (cameraPosition.x * ax + cameraPosition.y * ay + cameraPosition.z * az) / STROKE_UNIT;
      return ((along % STROKE_PERIOD) + STROKE_PERIOD) % STROKE_PERIOD;
    });
    pass.background.uniforms.uStrokeOrigin.value.set(a, b, c, d);
    pass.resolve.uniforms.uHistory.value = read.texture;
    pass.resolve.uniforms.uCameraMove.value.subVectors(cameraPosition, before.position);
    pass.resolve.uniforms.uPreviousView.value.copy(before.view);
    pass.resolve.uniforms.uPreviousProjection.value.copy(before.projection);
    pass.mesh.material = pass.resolve;
    gl.setRenderTarget(write);
    gl.render(pass.scene, pass.camera);
    before.position.copy(cameraPosition);
    before.view.setFromMatrix4(camera.matrixWorldInverse);
    before.projection.copy(camera.projectionMatrix);

    // and painted
    pass.paint.uniforms.uBackground.value = write.texture;
    pass.mesh.material = pass.paint;
    gl.setRenderTarget(pass.painted);
    gl.render(pass.scene, pass.camera);
    gl.setRenderTarget(previousTarget);
  });

  return (
    <>
      <mesh geometry={pass.geometry} material={pass.background} frustumCulled={false} renderOrder={-1000} />
      <mesh geometry={pass.geometry} material={pass.foreground} frustumCulled={false} renderOrder={1000} />
    </>
  );
};
