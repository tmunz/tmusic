import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useMusic } from '../../../sampleProvider/useMusic';
import { Filings, VALUES } from './filings';
import { CENTER, Magnet } from './magnet';
import { usePointer } from './usePointer';

export interface IronFilingsProps {
  sampleProvider: SampleProvider;
  intensity: number;
  /** How strong the magnet at the pointer is. */
  pointer: number;
}

/** Without music the filings settle within this many samples; then they lie still. */
const SETTLE = 260;
/** Seconds in which the magnet at the pointer comes and goes. */
const COME = 0.15;
/** So many samples can pass at once when the pictures are slow. */
const MOST = 3;

const VERTEX_SHADER = `
  precision highp float;
  attribute vec4 filing;
  attribute vec2 halfSize;
  uniform float pixel;
  varying vec2 vAt;
  varying vec2 vHalf;
  varying float vChance;

  void main() {
    vHalf = halfSize;
    vAt = position.xy * 2. * (vHalf + pixel);
    vChance = filing.w;
    vec2 along = vec2(cos(filing.z), sin(filing.z));
    vec2 point = filing.xy + along * vAt.x + vec2(-along.y, along.x) * vAt.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 0., 1.);
  }`;

const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 vAt;
  varying vec2 vHalf;
  varying float vChance;
  uniform float pixel;

  float chance(float at) {
    return fract(sin(at * 78.233 + vChance * 311.7) * 43758.5453);
  }

  float rough(float at) {
    float i = floor(at);
    float f = at - i;
    return mix(chance(i), chance(i + 1.), f * f * (3. - 2. * f));
  }

  void main() {
    float along = abs(vAt.x) / vHalf.x;
    float side = step(0., vAt.y);
    float wide = vHalf.y * sqrt(max(1. - along * along * along, 0.)) * (.7 + .6 * rough(vAt.x * .45 + side * 40.));
    float shown = clamp((wide - abs(vAt.y)) / pixel + .5, 0., 1.);
    if (shown <= 0.) discard;
    gl_FragColor = vec4(mix(vec3(.11, .08, .07), vec3(.38, .32, .29), rough(vAt.x * .3 + 90.) * .7), shown);
  }`;

export const IronFilings = ({ sampleProvider, intensity, pointer }: IronFilingsProps) => {
  const readMusic = useMusic(sampleProvider);
  const { gl, size, viewport } = useThree();
  const hand = usePointer(gl.domElement);
  // a pixel of the page in pixels of the cover
  const scale = 1250 / Math.min(size.width, size.height);

  const magnet = useMemo(() => new Magnet(), []);
  const { filings, geometry, buffer } = useMemo(() => {
    const width = Math.min(size.width * scale + 40, 3000);
    const height = Math.min(size.height * scale + 40, 3000);
    const strewn = new Filings({ x: 500 - width / 2, y: CENTER.y - height / 2, width, height });
    const interleaved = new InstancedInterleavedBuffer(strewn.values, VALUES);
    interleaved.setUsage(DynamicDrawUsage);
    const plane = new PlaneGeometry();
    const instanced = new InstancedBufferGeometry();
    instanced.index = plane.index;
    instanced.setAttribute('position', plane.getAttribute('position'));
    instanced.setAttribute('filing', new InterleavedBufferAttribute(interleaved, 4, 0));
    instanced.setAttribute('halfSize', new InterleavedBufferAttribute(interleaved, 2, 4));
    instanced.instanceCount = strewn.count;
    return { filings: strewn, geometry: instanced, buffer: interleaved };
  }, [size.width, size.height]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { pixel: { value: 1 } },
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
      }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);

  const settling = useRef(0);
  useEffect(() => {
    settling.current = SETTLE;
  }, [filings]);
  const lastPosition = useRef<number | undefined>(undefined);

  useFrame((_, delta) => {
    material.uniforms.pixel.value = scale / viewport.dpr;
    const { music, lag } = readMusic();
    const position = sampleProvider.active ? sampleProvider.position() : undefined;
    let passed = 1;
    if (position !== undefined) passed = Math.min(Math.max(position - (lastPosition.current ?? position), 0), MOST);
    lastPosition.current = position;

    const held = magnet.pointer;
    const { current: at } = hand;
    const x = 500 + at.x * scale;
    const y = 500 + at.y * scale;
    const strength = at.over ? pointer : 0;
    const isMoving = Math.abs(strength - held.strength) > 0.005 || (strength > 0 && (x !== held.x || y !== held.y));
    if (at.over) {
      held.x = x;
      held.y = y;
    }
    held.strength = isMoving ? strength + (held.strength - strength) * Math.exp(-delta / COME) : strength;

    if (music > 0 || isMoving) settling.current = SETTLE;
    else if (settling.current > 0) settling.current -= passed;
    if (settling.current <= 0 || passed === 0) return;

    magnet.strength = music;
    if (sampleProvider.active) magnet.hear(sampleProvider, lag, intensity);
    for (let left = passed; left > 0; left--) filings.step(magnet, Math.min(left, 1));
    buffer.needsUpdate = true;
  });

  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={0} />;
};
