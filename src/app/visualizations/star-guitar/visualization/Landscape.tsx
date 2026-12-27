import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import {
  BackSide,
  ClampToEdgeWrapping,
  LinearMipmapLinearFilter,
  MirroredRepeatWrapping,
  NoBlending,
  RepeatWrapping,
  ShaderMaterial,
  Texture,
  TextureLoader,
  Vector2,
  Wrapping,
} from 'three';
import { BANK, Ride, RIVERS } from './ride';

const PICTURES = [
  require('./sky.jpg') as string,
  require('./hills.png') as string,
  require('./trees.png') as string,
  require('./land.jpg') as string,
  require('./river.jpg') as string,
];

/** How far the ground reaches behind and ahead of the window, and away from it (metres). */
const GROUND = { behind: 2600, ahead: 400, away: 400 };
/**
 * The strips of the ground: their rows go with 1 / distance like in a picture, down to NEAR metres. What is between
 * NEAR * RATIO^n and the next such distance starts again after LONG times this distance.
 */
const NEAR = 3.2;
const RATIO = 1.6;
const LONG = 0.8;
const BANDS = 11;
const lengths = Array.from({ length: BANDS }, (_, i) => LONG * NEAR * Math.pow(RATIO, i));

const VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vSpot;
  void main() {
    vUv = uv;
    vec4 spot = modelMatrix * vec4(position, 1.);
    vSpot = spot.xyz;
    gl_Position = projectionMatrix * viewMatrix * spot;
  }`;

/** The picture shows the sky from 20 to 72 degrees behind the train. */
const SKY_SHADER = `
  precision highp float;
  uniform sampler2D picture;
  varying vec3 vSpot;
  void main() {
    vec3 way = vSpot - cameraPosition;
    float behind = degrees(atan(-way.x, -way.z));
    float up = way.y / length(way.xz);
    gl_FragColor = vec4(texture2D(picture, vec2((behind - 20.) / 52., up / .62)).rgb, 1.);
  }`;

const STRIP_SHADER = `
  precision highp float;
  uniform sampler2D picture;
  uniform float gone;
  uniform float strips;
  uniform vec4 haze;
  varying vec2 vUv;
  void main() {
    vec4 colour = texture2D(picture, vec2(-vUv.x * strips - gone, vUv.y));
    if (colour.a < .02) discard;
    gl_FragColor = vec4(mix(colour.rgb, haze.rgb, haze.a), colour.a);
  }`;

const GROUND_SHADER = `
  precision highp float;
  uniform sampler2D land;
  uniform sampler2D river;
  uniform float gone[${BANDS}];
  uniform vec2 rivers[${RIVERS}];
  uniform float edge;
  uniform float smear;
  varying vec3 vSpot;

  vec3 smeared(sampler2D strip, vec2 at, vec2 across, vec2 up, float wide, float steps) {
    vec3 sum = vec3(0.);
    for (float i = .5; i < steps; i++) sum += textureGrad(strip, at + vec2((i / steps - .5) * wide, 0.), across, up).rgb;
    return sum / steps;
  }

  vec3 ground(sampler2D strip, float band, float row) {
    float length = ${LONG * NEAR} * pow(${RATIO}, band);
    float pixel = fwidth(vSpot.x);
    float steps = clamp(ceil(smear / pixel / 10.), 1., 6.);
    vec2 at = vec2(-vSpot.x / length - gone[int(band)], 1. - row);
    return smeared(strip, at, vec2(max(smear / steps, pixel) / length, 0.), vec2(0., fwidth(row)), smear / length, steps);
  }

  void main() {
    // the stills show nothing nearer, so what is there is mirrored
    float row = ${NEAR} / max(-vSpot.z, .5);
    row = row > 1. ? 1. - min(row - 1., 1.) * .4 : row;
    // each band goes over softly into the next
    float place = clamp(-log(row) / log(${RATIO}), 0., ${BANDS - 1}.);
    float band = floor(place);
    float next = smoothstep(.8, 1., place - band) * step(band, ${BANDS - 2}.5);

    // the banks lie along the right edge of the window, so a river begins and ends there at the moment it is heard
    float reach = vSpot.x + edge * vSpot.z;
    float wet = 0.;
    for (int i = 0; i < ${RIVERS}; i++) {
      wet = max(wet, smoothstep(rivers[i].x, rivers[i].x + ${BANK}., reach) * (1. - smoothstep(rivers[i].y - ${BANK}., rivers[i].y, reach)));
    }
    vec3 colour = vec3(0.);
    if (wet < 1.) {
      vec3 dry = ground(land, band, row);
      if (next > 0.) dry = mix(dry, ground(land, band + 1., row), next);
      colour += dry * (1. - wet);
    }
    if (wet > 0.) {
      vec3 water = ground(river, band, row);
      if (next > 0.) water = mix(water, ground(river, band + 1., row), next);
      colour += water * wet;
    }

    // the rails of the next track shine
    float line = fwidth(vSpot.z);
    for (int i = 0; i < 2; i++) {
      float beside = abs(-vSpot.z - (i == 0 ? 4.85 : 6.3));
      colour *= 1. - .55 * (1. - smoothstep(.05, .16 + line, beside));
      colour = mix(colour, vec3(.86, .85, .8), .85 * (1. - smoothstep(.02, .035 + line, beside)) * min(.07 / line, 1.));
    }
    gl_FragColor = vec4(colour, 1.);
  }`;

/** The wires over the train's own track: one is straight, one hangs between the masts. */
const WIRES_SHADER = `
  precision highp float;
  uniform float gone;
  varying vec3 vSpot;
  void main() {
    float line = fwidth(vSpot.y);
    float along = fract(vSpot.x / 54. + gone) * 2. - 1.;
    float cover = 0.;
    for (int i = 0; i < 3; i++) {
      float high = i == 0 ? 5.75 : i == 1 ? 6.35 + .75 * along * along : 7.9;
      cover = max(cover, (1. - smoothstep(.006, .008 + line, abs(vSpot.y - high))) * min(.024 / line, 1.));
    }
    if (cover < .01) discard;
    gl_FragColor = vec4(.16, .19, .24, cover * .7);
  }`;

/** The strips of hills and trees: how far away they are, what they show in metres, and how far they lie below the ground. */
const STRIPS = [
  { picture: 1, distance: 3700, length: 3604, height: 540, below: 95, ahead: 0.4, haze: 0.6 },
  { picture: 1, distance: 1500, length: 1461, height: 240, below: 42, ahead: 0, haze: 0.2 },
  { picture: 2, distance: 170, length: 193.5, height: 14.45, below: 0.1, ahead: 0, haze: 0 },
];

/** What is there without music, cut out of the stills too: sky, hills, trees, the ground and the river. */
export const Landscape = ({ ride }: { ride: Ride }) => {
  const loaded = useLoader(TextureLoader, PICTURES);
  const [textures, sky, strips, ground, wires] = useMemo(() => {
    const own = (texture: Texture, wrapS: Wrapping) => {
      const copy = texture.clone();
      Object.assign(copy, { wrapS, minFilter: LinearMipmapLinearFilter, anisotropy: 8 });
      copy.needsUpdate = true;
      return copy;
    };
    const [skyMap, hills, trees, land, river] = loaded.map((texture, i) =>
      own(texture, [ClampToEdgeWrapping, MirroredRepeatWrapping, MirroredRepeatWrapping][i] ?? RepeatWrapping)
    );
    const shader = (fragmentShader: string, uniforms: ShaderMaterial['uniforms'], more = {}) =>
      new ShaderMaterial({
        uniforms,
        vertexShader: VERTEX_SHADER,
        fragmentShader,
        // all in one queue, so that the render order counts
        transparent: true,
        depthTest: false,
        depthWrite: false,
        ...more,
      });
    return [
      [skyMap, hills, trees, land, river],
      shader(SKY_SHADER, { picture: { value: skyMap } }, { side: BackSide, blending: NoBlending }),
      STRIPS.map(({ picture, distance, length, haze }) =>
        shader(STRIP_SHADER, {
          picture: { value: [skyMap, hills, trees][picture] },
          gone: { value: 0 },
          strips: { value: (distance * 9) / length },
          haze: { value: [0.84, 0.92, 0.93, haze] },
        })
      ),
      shader(
        GROUND_SHADER,
        {
          land: { value: land },
          river: { value: river },
          gone: { value: lengths.map(() => 0) },
          rivers: { value: Array.from({ length: RIVERS }, () => new Vector2()) },
          edge: { value: 0 },
          smear: { value: 0 },
        },
        { blending: NoBlending }
      ),
      shader(WIRES_SHADER, { gone: { value: 0 } }),
    ] as const;
  }, [loaded]);
  useEffect(
    () => () => [...textures, sky, ...strips, ground, wires].forEach(made => made.dispose()),
    [textures, sky, strips, ground, wires]
  );

  useFrame(() => {
    const { gone, rivers, edge, smear } = ground.uniforms;
    gone.value = lengths.map(length => (ride.travelled / length) % 1);
    edge.value = ride.edge;
    smear.value = ride.smear;
    rivers.value.forEach((river: Vector2, i: number) => {
      const { from, to } = ride.rivers[i] ?? { from: 1e5, to: 1e5 };
      river.set(from - ride.travelled, to - ride.travelled);
    });
    wires.uniforms.gone.value = (ride.travelled / 54) % 1;
    // mirrored strips are the same again after two of them
    STRIPS.forEach(({ length, ahead }, i) => (strips[i].uniforms.gone.value = (ride.travelled / length + ahead) % 2));
  });

  return (
    <>
      <mesh material={sky} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[6000, 32, 16]} />
      </mesh>
      {STRIPS.map(({ distance, height, below }, i) => (
        <mesh
          key={distance}
          material={strips[i]}
          renderOrder={i < 2 ? i - 9 : -1}
          frustumCulled={false}
          position={[-distance * 3.5, height / 2 - below, -distance]}
          scale={[distance * 9, height, 1]}
        >
          <planeGeometry />
        </mesh>
      ))}
      <mesh
        material={ground}
        renderOrder={-2}
        frustumCulled={false}
        rotation-x={-Math.PI / 2}
        position={[(GROUND.ahead - GROUND.behind) / 2, 0, -GROUND.away / 2]}
      >
        <planeGeometry args={[GROUND.behind + GROUND.ahead, GROUND.away]} />
      </mesh>
      <mesh material={wires} renderOrder={1} frustumCulled={false} position={[-250, 7, -4.4]}>
        <planeGeometry args={[560, 3]} />
      </mesh>
    </>
  );
};
