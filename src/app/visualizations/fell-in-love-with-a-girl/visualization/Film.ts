import {
  Camera,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { random } from '../../../utils/Random';

/** The grains of the film, in a square of so many pixels that repeats. */
const GRAINS = 512;

/** Grains in three layers (red, green, blue), each a little larger than a pixel. */
const createGrains = () => {
  const noise = Float32Array.from({ length: GRAINS * GRAINS * 3 }, (_, i) => random(i));
  const at = (x: number, y: number, layer: number) =>
    noise[((y & (GRAINS - 1)) * GRAINS + (x & (GRAINS - 1))) * 3 + layer];
  const grains = new Uint8Array(GRAINS * GRAINS * 4).fill(255);
  for (let y = 0; y < GRAINS; y++) {
    for (let x = 0; x < GRAINS; x++) {
      for (let layer = 0; layer < 3; layer++) {
        const sides = at(x - 1, y, layer) + at(x + 1, y, layer) + at(x, y - 1, layer) + at(x, y + 1, layer);
        const corners =
          at(x - 1, y - 1, layer) + at(x + 1, y - 1, layer) + at(x - 1, y + 1, layer) + at(x + 1, y + 1, layer);
        grains[(y * GRAINS + x) * 4 + layer] = ((at(x, y, layer) * 4 + sides * 2 + corners) / 16) * 255;
      }
    }
  }
  const texture = new DataTexture(grains, GRAINS, GRAINS);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

const fragmentShader = `
  uniform sampler2D scene;
  uniform sampler2D grains;
  uniform vec2 size;
  uniform vec2 place;
  uniform float strength;
  varying vec2 vUv;

  void main() {
    // the picture is as sharp and as grainy in a small window as in a large one
    float unit = min(size.x, size.y) / 1080.;
    vec3 light = texture2D(scene, vUv).rgb;
    float total = 1.;
    for (int i = 0; i < 12; i++) {
      float ring = i < 5 ? 1. : 2.1;
      float angle = float(i) * (i < 5 ? 1.2566 : .8976) + ring;
      float weight = i < 5 ? .8 : .45;
      light += weight * texture2D(scene, vUv + ring * unit * strength * vec2(cos(angle), sin(angle)) / size).rgb;
      total += weight;
    }
    vec2 aside = (vUv - .5) * vec2(min(size.x / size.y, 1.6), 1.);
    light *= 1. - .42 * strength * dot(aside, aside);
    vec3 color = sRGBTransferOETF(vec4(light / total, 1.)).rgb;

    // the dyes have faded: they mix, white is no longer white and black no longer black
    color.g = mix(color.g, color.r, .1 * strength);
    color = mix(color, vec3(dot(color, vec3(.2, .55, .25))), .17 * strength);
    color = color * (1. - vec3(.17, .17, .15) * strength) + vec3(.035, .037, .025) * strength;

    vec3 grain = texture2D(grains, gl_FragCoord.xy / unit / 1.2 / ${GRAINS}. + place).rgb - .5;
    grain = mix(vec3(dot(grain, vec3(.577))), grain, .4);
    float middle = dot(color, vec3(.3, .55, .15));
    color += grain * strength * (.14 + .95 * middle * (1. - middle));
    gl_FragColor = vec4(color, 1.);
  }
`;

const size = new Vector2();

/** The film of an old camera: every picture is soft, dull and has grains of its own. */
export class Film {
  private target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  private grains = createGrains();
  private material = new ShaderMaterial({
    uniforms: {
      scene: { value: this.target.texture },
      grains: { value: this.grains },
      size: { value: size },
      place: { value: new Vector2() },
      strength: { value: 1 },
    },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  private screen = new FullScreenQuad(this.material);

  /** Shows the scene on the film's picture with this number. */
  expose(gl: WebGLRenderer, scene: Scene, camera: Camera, picture: number, strength: number) {
    if (strength <= 0) {
      gl.render(scene, camera);
      return;
    }
    gl.getDrawingBufferSize(size);
    this.target.setSize(size.x, size.y);
    gl.setRenderTarget(this.target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    this.material.uniforms.strength.value = strength;
    this.material.uniforms.place.value.set(random(picture * 2), random(picture * 2 + 1));
    this.screen.render(gl);
  }

  dispose() {
    this.target.dispose();
    this.grains.dispose();
    this.material.dispose();
    this.screen.dispose();
  }
}
