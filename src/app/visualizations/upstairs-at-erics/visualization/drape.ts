import {
  BufferAttribute,
  DataTexture,
  FloatType,
  Mesh,
  MeshDepthMaterial,
  Object3D,
  RGBAFormat,
  WebGLProgramParametersWithUniforms,
} from 'three';
import { Cloth, createCloth, Garment } from './cloth';

// how many numbers of four the texture with the net has in a row: where a particle is, and which way the cloth faces there
const ROW = 64;

/** The fine cloth hangs in the net of particles: each of its vertices is at a spot of a triangle of the net (`_spot`: the
 * shares of its first two corners, and how far above it), rounded towards the way the cloth faces at the corners. Its
 * normal is measured from there, too. */
const DRAPED = `
#include <common>
uniform highp sampler2D net;
attribute vec4 _net;
attribute vec3 _spot;
vec3 netAt(float particle, int what) {
  int i = 2 * int(particle + 0.5) + what;
  return texelFetch(net, ivec2(i % ${ROW}, i / ${ROW}), 0).xyz;
}
vec3 drapedNormal;
vec3 draped() {
  vec3 a = netAt(_net.x, 0), b = netAt(_net.y, 0), c = netAt(_net.z, 0);
  vec3 aOut = netAt(_net.x, 1), bOut = netAt(_net.y, 1), cOut = netAt(_net.z, 1);
  vec3 share = vec3(_spot.xy, 1.0 - _spot.x - _spot.y);
  vec3 flatAt = share.x * a + share.y * b + share.z * c;
  vec3 at = flatAt - 0.75 * (
    share.x * dot(flatAt - a, aOut) * aOut + share.y * dot(flatAt - b, bOut) * bOut + share.z * dot(flatAt - c, cOut) * cOut
  );
  vec3 up = normalize(share.x * aOut + share.y * bOut + share.z * cOut);
  vec3 along = b - a;
  along = normalize(along - dot(along, up) * up);
  drapedNormal = normalize(normal.x * along + normal.y * cross(up, along) + normal.z * up);
  return at + _spot.z * up;
}
`;

/** A piece of clothing: the fine mesh that is drawn, and the cloth it follows. */
export interface Drape {
  mesh: Mesh;
  cloth: Cloth;
  /** shows the cloth as it is now */
  update: () => void;
}

const garmentOf = (net: Mesh): Garment => {
  const { attributes, index } = net.geometry;
  const numbers = (name: string) => (attributes[name] as BufferAttribute | undefined)?.array as Float32Array;
  return {
    rest: numbers('position'),
    gathered: numbers('_gathered'),
    triangles: (index as BufferAttribute).array,
    bones: numbers('skinIndex'),
    weights: numbers('skinWeight'),
    free: numbers('_free'),
    ...(net.userData as Pick<Garment, 'limbs' | 'trunks' | 'stiffness' | 'weight'>),
  };
};

/** Hangs a piece of the model into its net. */
export const drapeOf = (nodes: Record<string, Object3D>, name: string): Drape => {
  const mesh = nodes[name] as Mesh;
  const cloth = createCloth(garmentOf(nodes[`${name}Net`] as Mesh));
  const count = cloth.at.length / 3;
  const rows = Math.ceil((2 * count) / ROW);
  const numbers = new Float32Array(4 * ROW * rows);
  const net = new DataTexture(numbers, ROW, rows, RGBAFormat, FloatType);

  const hang = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.net = { value: net };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', DRAPED)
      .replace('#include <beginnormal_vertex>', 'draped(); vec3 objectNormal = drapedNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = draped();');
  };
  [mesh.material].flat().forEach(material => (material.onBeforeCompile = hang));
  mesh.customDepthMaterial = new MeshDepthMaterial();
  mesh.customDepthMaterial.onBeforeCompile = hang;
  mesh.castShadow = mesh.receiveShadow = true;
  // it is not where its vertices are
  mesh.frustumCulled = false;

  return {
    mesh,
    cloth,
    update: () => {
      const { at, normals } = cloth;
      for (let i = 0; i < count; i++) {
        numbers.set(at.subarray(3 * i, 3 * i + 3), 8 * i);
        numbers.set(normals.subarray(3 * i, 3 * i + 3), 8 * i + 4);
      }
      net.needsUpdate = true;
    },
  };
};
