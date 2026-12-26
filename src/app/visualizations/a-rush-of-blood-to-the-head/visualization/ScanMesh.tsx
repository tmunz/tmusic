import { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, DoubleSide, IUniform, Mesh, ShaderMaterial } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useMusic } from '../../../sampleProvider/useMusic';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { Importance } from './importance';
import { createSpikes, edgesOf } from './scan';

export interface ScanMeshProps {
  sampleProvider: SampleProvider;
  intensity: number;
}

const VERTEX_SHADER = `
  precision highp float;
  attribute vec3 spike;
  attribute vec2 heard;
  attribute float light;
  uniform sampler2D importance;
  uniform float bands;
  uniform float intensity;
  uniform float music;
  varying vec3 vPlace;
  varying float vLight;
  varying float vOff;

  // the sound moves the edge itself a little, too
  const float SWELL = 8.;

  float importanceOf(float band) {
    return texture2D(importance, vec2((band + .5) / bands, .5)).r;
  }

  float importanceAt(float place) {
    float band = clamp(place * bands - .5, 0., bands - 1.);
    float low = floor(band);
    return mix(importanceOf(low), importanceOf(min(low + 1., bands - 1.)), band - low);
  }

  void main() {
    vOff = spike.x * importanceAt(heard.x) + spike.z * SWELL * importanceAt(heard.y);
    vOff *= intensity * smoothstep(0., 1., music);
    vec4 place = modelViewMatrix * vec4(position + vOff * vec3(1., spike.y, 0.), 1.);
    vPlace = place.xyz;
    vLight = light;
    gl_Position = projectionMatrix * place;
  }`;

const PAPER_SHADER = `
  precision highp float;
  varying vec3 vPlace;
  varying float vLight;
  varying float vOff;

  void main() {
    // each triangle is flat
    vec3 normal = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
    normal *= normal.z < 0. ? -1. : 1.;
    float lit = smoothstep(-.55, .5, dot(normal, normalize(vec3(-.65, .2, .73))));
    float tone = lit * (.45 + .55 * smoothstep(.1, .7, vLight));
    // the inside of the scan
    tone *= gl_FrontFacing || vOff > 1. ? 1. : .6;
    gl_FragColor = vec4(mix(vec3(.32, .3, .29), vec3(.985, .985, .975), tone), 1.);
  }`;

const LINE_SHADER = `
  precision highp float;
  varying float vOff;
  uniform float strength;

  void main() {
    gl_FragColor = vec4(.3, .29, .285, strength * mix(.45, .75, smoothstep(2., 14., vOff)));
  }`;

/** The figure as a scan without mistakes; the music throws the points on its right edge off. */
export const ScanMesh = ({ sampleProvider, intensity }: ScanMeshProps) => {
  const readMusic = useMusic(sampleProvider);
  const { size, viewport } = useThree();
  const { scene } = useGLTF(require('./figure.glb') as string);
  const [paper, lines] = useMemo(() => {
    const { attributes, index } = (scene.getObjectByName('figure') as Mesh).geometry;
    const triangles = index!.array;
    const { spike, heard } = createSpikes(attributes.position.array);
    const wire = new BufferGeometry();
    wire.setAttribute('position', attributes.position);
    wire.setAttribute('light', attributes._light);
    wire.setAttribute('spike', new BufferAttribute(spike, 3));
    wire.setAttribute('heard', new BufferAttribute(heard, 2));
    const filled = wire.clone();
    wire.setIndex(edgesOf(triangles));
    filled.setIndex(index);
    return [filled, wire];
  }, [scene]);
  useEffect(
    () => () => {
      paper.dispose();
      lines.dispose();
    },
    [paper, lines]
  );

  const importance = useMemo(() => new Importance(), []);
  const [texture, updateTexture] = useSampleProviderTexture(
    sampleProvider,
    () => importance.shown,
    undefined,
    () => 1
  );
  const uniforms = useMemo<Record<string, IUniform>>(
    () => ({
      importance: { value: texture },
      bands: { value: 1 },
      music: { value: 0 },
      intensity: { value: 1 },
      strength: { value: 1 },
    }),
    []
  );
  const [paperMaterial, lineMaterial] = useMemo(
    () => [
      new ShaderMaterial({
        side: DoubleSide,
        // the lines lie on the paper
        polygonOffset: true,
        polygonOffsetFactor: 1.5,
        polygonOffsetUnits: 2,
        uniforms,
        vertexShader: VERTEX_SHADER,
        fragmentShader: PAPER_SHADER,
      }),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms,
        vertexShader: VERTEX_SHADER,
        fragmentShader: LINE_SHADER,
      }),
    ],
    [uniforms]
  );
  useEffect(
    () => () => {
      paperMaterial.dispose();
      lineMaterial.dispose();
    },
    [paperMaterial, lineMaterial]
  );

  useFrame(() => {
    const { music, lag } = readMusic();
    if (sampleProvider.active) {
      importance.hear(sampleProvider, lag);
      updateTexture();
    }
    uniforms.importance.value = texture;
    uniforms.bands.value = texture.image.width;
    uniforms.music.value = music;
    uniforms.intensity.value = intensity;
    // lines are always a pixel wide: on a small page they have to be fainter to look as thin as on a large one
    uniforms.strength.value = Math.min((Math.min(size.width, size.height) * viewport.dpr) / 1250, 1);
  });

  return (
    <>
      <mesh geometry={paper} material={paperMaterial} frustumCulled={false} renderOrder={0} />
      <lineSegments geometry={lines} material={lineMaterial} frustumCulled={false} renderOrder={1} />
    </>
  );
};
