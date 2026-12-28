import {
  DepthTexture,
  HalfFloatType,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

const fragmentShader = `
  #include <packing>
  uniform sampler2D scene;
  uniform sampler2D depth;
  uniform vec2 size;
  uniform float near;
  uniform float far;
  uniform float focus;
  uniform float blur;
  varying vec2 vUv;

  /** How much out of focus a point is, as the radius of its blur in pixels. */
  float blurAt(vec2 uv) {
    float distance = -perspectiveDepthToViewZ(texture2D(depth, uv).x, near, far);
    return max(0., abs(distance - focus) / distance - SHARP) * blur * min(size.x, size.y) / 1080.;
  }

  void main() {
    float radius = blurAt(vUv);
    vec3 light = texture2D(scene, vUv).rgb;
    float total = 1.;
    if (radius > .3) {
      for (int i = 0; i < TAPS; i++) {
        // a disc of taps in a sunflower pattern
        float reach = sqrt((float(i) + .5) / float(TAPS));
        float angle = float(i) * 2.39996;
        vec2 uv = vUv + reach * radius * vec2(cos(angle), sin(angle)) / size;
        // sharp things in front do not bleed into the blur behind them
        float weight = smoothstep(.5, 1., blurAt(uv) / (reach * radius + .001));
        light += weight * texture2D(scene, uv).rgb;
        total += weight;
      }
    }
    gl_FragColor = vec4(light / total, 1.);
    #include <colorspace_fragment>
  }
`;

const size = new Vector2();

/** A lens focused on the band: what lies further behind or in front is blurred. */
export class Focus {
  /** The blurred picture: it fills the screen, whatever camera shows it. */
  readonly picture = new Scene();
  private target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: 4,
    depthTexture: new DepthTexture(1, 1),
  });
  private material = new ShaderMaterial({
    defines: { TAPS: 32, SHARP: '.025' },
    uniforms: {
      scene: { value: this.target.texture },
      depth: { value: this.target.depthTexture },
      size: { value: size },
      near: { value: 1 },
      far: { value: 100 },
      focus: { value: 50 },
      blur: { value: 1 },
    },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  constructor() {
    const screen = new Mesh(new PlaneGeometry(2, 2), this.material);
    screen.frustumCulled = false;
    this.picture.add(screen);
  }

  /** Takes the scene through the lens, focused at `focus` from the camera; `blur` is the blur at 1080 pixels. */
  take(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, focus: number, blur: number) {
    gl.getDrawingBufferSize(size);
    this.target.setSize(size.x, size.y);
    gl.setRenderTarget(this.target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    const { uniforms } = this.material;
    uniforms.near.value = camera.near;
    uniforms.far.value = camera.far;
    uniforms.focus.value = focus;
    uniforms.blur.value = blur;
  }

  dispose() {
    this.target.dispose();
    this.target.depthTexture?.dispose();
    this.material.dispose();
    (this.picture.children[0] as Mesh).geometry.dispose();
  }
}
