import {
  Color,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearMipmapLinearFilter,
  Mesh,
  ShaderMaterial,
  Texture,
} from 'three';
import { Place, RED } from './pieces';
import { Pose } from './pose';

const VERTEX = `
  attribute vec4 place;
  attribute vec4 part;
  attribute vec4 turned;
  attribute vec3 moved;
  varying vec2 vUv;
  varying float vFaded;
  void main() {
    vUv = part.xy + part.zw * position.xy;
    vFaded = moved.z;
    vec2 from = place.xy + place.zw * position.xy - turned.zw;
    vec2 at = turned.zw + mat2(turned.x, turned.y, -turned.y, turned.x) * from + moved.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4(at.x, -at.y, 0., 1.);
  }
`;

const FRAGMENT = `
  uniform sampler2D picture;
  uniform vec3 paper;
  varying vec2 vUv;
  varying float vFaded;
  void main() {
    vec4 color = texture2D(picture, vUv);
    gl_FragColor = vec4(mix(color.rgb, paper, vFaded), color.a);
  }
`;

const WHOLE = [0, 0, 1, 1];

/** Pieces of paper cut out of one picture. The ones that are laid later lie on top. */
export class Cutouts {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(
    picture: Texture,
    order: number,
    private most: number
  ) {
    picture.flipY = false;
    picture.minFilter = LinearMipmapLinearFilter;
    picture.anisotropy = 4;
    picture.needsUpdate = true;
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
    geometry.setIndex([0, 2, 1, 2, 3, 1]);
    Object.entries({ place: 4, part: 4, turned: 4, moved: 3 }).forEach(([name, size]) =>
      geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(most * size), size))
    );
    geometry.instanceCount = 0;
    const paper = new Color().setStyle(RED, '');
    const material = new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { picture: { value: picture }, paper: { value: paper } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  clear() {
    this.mesh.geometry.instanceCount = 0;
  }

  /** `part` is the piece's place in the picture (left, top, width, height as shares of it). */
  lay(place: Place, { around, angle, shift }: Pose, faded: number = 0, part: number[] = WHOLE) {
    const { geometry } = this.mesh;
    const i = geometry.instanceCount;
    if (i >= this.most) return;
    const set = (name: string, values: number[]) => {
      const attribute = geometry.getAttribute(name) as InstancedBufferAttribute;
      attribute.set(values, i * attribute.itemSize);
      attribute.needsUpdate = true;
    };
    set('place', [place.left, place.top, place.width, place.height]);
    set('part', part);
    set('turned', [Math.cos(angle), Math.sin(angle), ...around]);
    set('moved', [...shift, faded]);
    geometry.instanceCount = i + 1;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
