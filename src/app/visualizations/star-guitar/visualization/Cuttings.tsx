import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  TextureLoader,
  Vector2,
} from 'three';
import { Kind, Ride } from './ride';
import { Cutting, CUTTINGS, Part, PICTURE, SMOKE } from './stills';

const MOST = 12288;
/** Tones that are shorter (in seconds) leave no smoke. */
const PUFF = 0.15;
/** The slices of a body follow each other so closely that what is seen between them is this part of the window's height. */
const STEP = 1 / 640;
const MOST_SLICES = 100;
/** How far the shadow of a body reaches over the ground, in heights. */
const SHADE = 0.45;
/** How a cutting is set up. */
enum Setting {
  /** upright towards the window */
  FACING,
  /** upright along the track */
  ALONG,
  /** the same, but coloured like the side of its body */
  SLICE,
  /** the right edge of a slice, all that can be seen of it when it is upright */
  EDGE,
  /** round, on the ground */
  SHADOW,
  /** beside a body, on the ground */
  SHADE,
}

/** Each cutting is widened by the way it moves while a picture is exposed, except where another one is joined to it. */
const VERTEX_SHADER = `
  attribute vec3 place;
  attribute vec2 size;
  attribute vec4 part;
  attribute vec4 side;
  // the setting, the strength, and whether its left and right end are free
  attribute vec4 look;
  uniform float smear;
  uniform float pixel;
  varying vec2 vCorner;
  varying vec4 vPart;
  varying vec4 vSide;
  varying vec4 vLook;
  varying float vSmear;
  varying float vHaze;
  void main() {
    vec2 corner = position.xy + .5;
    vPart = part;
    vSide = side;
    vLook = look;
    vSmear = 0.;
    vec4 spot = viewMatrix * vec4(place, 1.);
    if (look.x > ${Setting.EDGE}.5) {
      vec3 right = vec3(1., 0., 0.), back = vec3(0., 0., -1.);
      if (look.x < ${Setting.SHADOW}.5) {
        right = vec3(viewMatrix[0].x, 0., viewMatrix[2].x);
        back = -vec3(viewMatrix[0].z, 0., viewMatrix[2].z);
      }
      spot = viewMatrix * vec4(place + right * corner.x * size.x + back * (corner.y - .5) * size.y, 1.);
    } else {
      bool facing = look.x < .5;
      float away = max(facing ? -spot.z : -(viewMatrix * vec4(place.x + corner.x * size.x, place.yz, 1.)).z, 1.);
      float moved = smear;
      if (facing) {
        vec3 drift = mat3(viewMatrix) * vec3(-smear, 0., 0.);
        moved = abs(drift.x + (spot.x + size.x * .5) * drift.z / away);
      }
      vSmear = moved / size.x;
      // a pixel more on all free sides, over which they fade out
      vec2 more = vec2(facing ? 1. : max(away / -place.z, 1.), 1.) * pixel * away / size;
      corner.x = mix(-(.5 * vSmear + more.x) * look.z, 1. + (.5 * vSmear + more.x) * look.w, corner.x);
      corner.y = mix(-more.y, 1. + more.y, corner.y);
      if (facing) spot.xy += corner * size;
      else spot = viewMatrix * vec4(place + vec3(corner * size, 0.), 1.);
    }
    vCorner = corner;
    vHaze = 1. - exp(spot.z / 700.);
    gl_Position = projectionMatrix * spot;
  }`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D stills;
  varying vec2 vCorner;
  varying vec4 vPart;
  varying vec4 vSide;
  varying vec4 vLook;
  varying float vSmear;
  varying float vHaze;

  float cover(float x, float wide) {
    float left = vLook.z > .5 ? clamp(x / wide + .5, 0., 1.) : 1.;
    return vLook.w > .5 ? left * clamp((1. - x) / wide + .5, 0., 1.) : left;
  }

  void main() {
    if (vLook.x > ${Setting.SHADOW}.5) {
      vec2 fade = smoothstep(vec2(0.), vec2(.12, .1), vCorner) * smoothstep(vec2(1.), vec2(.55, .8), vCorner);
      gl_FragColor = vec4(.1, .12, .1, 1.) * fade.x * fade.y * vLook.y;
      return;
    }
    if (vLook.x > ${Setting.EDGE}.5) {
      gl_FragColor = vec4(.1, .12, .1, 1.) * (1. - smoothstep(.1, 1., length(vCorner * 2. - 1.)));
      return;
    }
    vec2 pixel = fwidth(vCorner);
    float y = clamp(vCorner.y, 0., 1.);
    vec4 sum = vec4(0.);
    if (vLook.x > ${Setting.SLICE}.5) sum.a = cover(vCorner.x, max(vSmear, pixel.x));
    else {
      float steps = clamp(ceil(vSmear / pixel.x / 4.), 1., 14.);
      float wide = max(vSmear / steps, pixel.x);
      vec2 across = vec2(wide * vPart.z, 0.);
      vec2 up = vec2(0., pixel.y * vPart.w);
      for (float i = .5; i < steps; i++) {
        float x = vCorner.x + (i / steps - .5) * vSmear;
        float covered = cover(x, wide);
        if (covered <= 0.) continue;
        vec4 cutting = textureGrad(stills, vPart.xy + vec2(clamp(x, 0., 1.), y) * vPart.zw, across, up);
        sum += vec4(cutting.rgb * cutting.a, cutting.a) * covered;
      }
      sum /= steps;
    }
    if (vLook.x > ${Setting.ALONG}.5) {
      vec2 up = vec2(0., pixel.y * vSide.z);
      sum.rgb = textureGrad(stills, vSide.xy + vec2(0., y * vSide.z), vec2(vSide.w, 0.), up).rgb * sum.a;
    }
    sum *= clamp(min(vCorner.y, 1. - vCorner.y) / pixel.y + .5, 0., 1.);
    sum.rgb = mix(sum.rgb, vec3(.86, .93, .93) * sum.a, vHaze);
    gl_FragColor = sum * vLook.y;
  }`;

/** Everything the music has put beside the track, from far to near. */
export const Cuttings = ({ ride }: { ride: Ride }) => {
  const picture = useLoader(TextureLoader, require('./stills.png') as string);
  const mesh = useMemo(() => {
    const texture = picture.clone();
    Object.assign(texture, { minFilter: LinearMipmapLinearFilter, anisotropy: 4 });
    texture.needsUpdate = true;
    const geometry = new InstancedBufferGeometry();
    const { index, attributes } = new PlaneGeometry(1, 1);
    geometry.setIndex(index);
    geometry.setAttribute('position', attributes.position);
    Object.entries({ place: 3, size: 2, part: 4, side: 4, look: 4 }).forEach(([name, values]) =>
      geometry.setAttribute(
        name,
        new InstancedBufferAttribute(new Float32Array(MOST * values), values).setUsage(DynamicDrawUsage)
      )
    );
    const material = new ShaderMaterial({
      uniforms: { stills: { value: texture }, smear: { value: 0 }, pixel: { value: 0 } },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
    const made = new Mesh(geometry, material);
    made.frustumCulled = false;
    return made;
  }, [picture]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.uniforms.stills.value.dispose();
      mesh.material.dispose();
    },
    [mesh]
  );

  const buffer = useMemo(() => new Vector2(), []);
  useFrame(({ camera, gl }) => {
    const { place, size, part, side, look } = mesh.geometry.attributes as Record<string, BufferAttribute>;
    /** How large a metre is at a distance of one, in heights of the window. */
    const focus = camera.projectionMatrix.elements[5] / 2;
    const pixel = 1 / (focus * gl.getDrawingBufferSize(buffer).y);
    const cos = camera.matrixWorld.elements[0];
    const sin = -camera.matrixWorld.elements[2];
    const { smear, travelled } = ride;
    let count = 0;

    const put = (
      setting: Setting,
      x: number,
      up: number,
      distance: number,
      wide: number,
      high: number,
      strength: number = 1,
      left: boolean = true,
      right: boolean = true
    ) => {
      if (count >= MOST) return;
      place.setXYZ(count, x, up, -distance);
      size.setXY(count, wide, high);
      look.setXYZW(count++, setting, strength, left ? 1 : 0, right ? 1 : 0);
    };
    /** All of a cutting, or only a band of it, from and to in parts of its height. */
    const show = ({ x, y, width, height, mirrored }: Cutting, from: number = 0, to: number = 1) =>
      part.setXYZW(
        count,
        (mirrored ? x + width : x) / PICTURE.width,
        1 - (y + height * (1 - from)) / PICTURE.height,
        (mirrored ? -width : width) / PICTURE.width,
        (height * (to - from)) / PICTURE.height
      );
    /** Where something is seen, in heights of the window to the right. */
    const seen = (x: number, distance: number) => (focus * (x * cos + distance * sin)) / (distance * cos - x * sin);

    const stack = (body: Part, x: number, up: number, distance: number, wide: number, high: number, depth: number) => {
      const end = x + wide;
      // what is not yet to the left of the eyes shows no side
      if (!body.side || end >= 0) return;
      const { x: first, y, width, height } = body.side;
      const slices = Math.min(Math.ceil((seen(end, distance + depth) - seen(end, distance)) / STEP), MOST_SLICES);
      const [from, to] = body.outline ?? [0, 0];
      for (let i = slices; i > 0; i--) {
        const away = distance + (depth * i) / slices;
        const colour = (low: number, top: number) =>
          side.setXYZW(
            count,
            (first + (width * (i - 0.5)) / slices) / PICTURE.width,
            1 - (y + height * (1 - low)) / PICTURE.height,
            (height * (top - low)) / PICTURE.height,
            width / slices / PICTURE.width
          );
        if (to > from) {
          colour(from, to);
          show(body, from, to);
          put(Setting.SLICE, x, up + from * high, away, wide, (to - from) * high);
        }
        const round = (2 * (i - 0.5)) / slices - 1;
        const roof = body.arch ? 1 - (body.arch * (1 - Math.sqrt(1 - round * round))) / body.metres : 1;
        const [low, top] = to === 1 ? [0, from] : [to, roof];
        if (top > low) {
          const shown = (-end * depth) / slices / (away - depth / slices) + smear + 4 * pixel * (away - end);
          const edge = Math.min(shown, wide);
          colour(low, top);
          put(Setting.EDGE, end - edge, up + low * high, away, edge, (top - low) * high, 1, false);
        }
      }
    };

    ride.farToNear().forEach(({ kind, model, x: start, distance, size: scale, smoke }) => {
      const models = CUTTINGS[kind];
      const carriage = kind === Kind.CARRIAGE;
      const parts = models[model % models.length];
      parts.forEach(one => {
        if (!one.depth || one.up) return;
        const [wide, deep] = [((one.metres * one.width) / one.height) * scale, one.depth * scale];
        const reach = wide + one.metres * scale * SHADE;
        const middle = distance + (one.behind ?? 0) * scale + deep / 2;
        put(Setting.SHADE, start - travelled + (one.along ?? 0) * scale, 0, middle, reach, deep * 1.25, 0.8);
      });
      parts.forEach(one => {
        const high = one.metres * scale;
        const wide = (high * one.width) / one.height;
        const x = start - travelled + (one.along ?? 0) * scale;
        const up = (one.up ?? 0) * scale;
        const away = distance + (one.behind ?? 0) * scale;
        if (one.depth === undefined) {
          const before = wide * 0.15;
          put(Setting.SHADOW, x - cos * before, 0, away - sin * before, wide * 1.6 + 0.5, wide * 0.9 + 0.5);
          show(one);
          put(Setting.FACING, x, 0, away, wide, high);
          return;
        }
        stack(one, x, up, away, wide, high, one.depth * scale);
        show(one);
        const last = models.length - 1;
        put(Setting.ALONG, x, up, away, wide, high, 1, !carriage || model === 0, !carriage || model === last);
      });
      if (smoke > PUFF) {
        const [{ metres, width, height }] = parts;
        const plume = SMOKE[Math.abs(Math.round(start)) % SMOKE.length];
        const long = 2 + 18 * smoke;
        const from = (metres * scale * width * 0.8) / height - long;
        show(plume);
        put(
          Setting.FACING,
          start - travelled + cos * from,
          metres * scale - 0.4,
          distance + sin * from,
          long,
          (long * plume.height) / plume.width,
          Math.min((smoke - PUFF) * 2, 0.9)
        );
      }
    });
    mesh.material.uniforms.smear.value = smear;
    mesh.material.uniforms.pixel.value = pixel;
    mesh.geometry.instanceCount = count;
    [place, size, part, side, look].forEach(attribute => {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    });
  });

  return <primitive object={mesh} />;
};
