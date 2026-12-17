// Volumetric cloudscape after Gerald Coulson's cover painting: a dark storm tower to the left of where the flight
// starts, a carpet of cumulus running towards a low, veiled sun, and the sound raising the cloud tops.
//
// Coordinates are "field space": relative to the reference object (the airplane) in x/z, absolute in y.
// The airplane flies towards -z.

const glsl = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : value.toString());
const rotation = (angle: number) =>
  `mat2(${[Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle)].map(glsl).join(', ')})`;

// World size of one noise tile for the large, the medium and the small billows.
// The medium and small ones are rotated (around y) against the large ones, so that their patterns do not line up.
export const SHAPE_TILE = 420;
export const DETAIL_TILE = 84;
export const DETAIL_ROTATION = 0.63;
export const FINE_TILE = 23;
export const FINE_ROTATION = 2.17;
export const MACRO_TILE = 2600;
// resolution of the 3D noise texture
export const NOISE_SIZE = 48;

// clouds closer than this are not told apart when they are looked up in the previous frame
const PARALLAX = 40;

// The sound texture holds the sound four times, each time blurred this much further along the time axis.
export const SOUND_BLUR_RATIO = 2.4;
// where the storm tower stands in the world: to the left of where the flight starts
export const TOWER_POSITION: [number, number] = [-2880, -467];

// direction towards the sun: ahead and a little to the right, just above the horizon
const SUN_AZIMUTH = -0.15;
const SUN_ELEVATION = 0.1;
export const SUN_DIRECTION: [number, number, number] = [
  -Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  Math.sin(SUN_ELEVATION),
  -Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
];
// The clouds are lit from the side of the sun, but from higher up than it stands, otherwise every billow would lie
// in a long shadow.
const LIGHT_AZIMUTH = -0.3;
const LIGHT_ELEVATION = 0.45;
const LIGHT_DIRECTION = [
  -Math.sin(LIGHT_AZIMUTH) * Math.cos(LIGHT_ELEVATION),
  Math.sin(LIGHT_ELEVATION),
  -Math.cos(LIGHT_AZIMUTH) * Math.cos(LIGHT_ELEVATION),
];

// The thin layers of cloud high above the flight: how far their pattern is stretched across and along the flight
// direction, and how high they are, which decides how fast the flight passes under them.
const SKY_LAYER_SCALE = [0.021, 0.17];
const SKY_LAYER_HEIGHT = 3000;

const fraction = (value: number) => value - Math.floor(value);

// value for the uniform uStreakOffset: where the pattern of the layers is, seen from a position at a time
export const skyLayerOffset = (x: number, z: number, time: number): [number, number] => [
  fraction((x / SKY_LAYER_HEIGHT) * SKY_LAYER_SCALE[0] + time * 0.0004),
  fraction((z / SKY_LAYER_HEIGHT) * SKY_LAYER_SCALE[1]),
];

export const fullscreenVertexShader = `
  out vec2 vNdc;

  void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

// The sky: the glow of the veiled sun and thin layers of high cloud. Shared by everything that shows it.
// Needs the uniforms uNoise and uStreakOffset.
const sky = `
  const vec3 SUN_DIRECTION = vec3(${SUN_DIRECTION.map(glsl).join(', ')});
  const vec3 SUN_COLOR = vec3(1.0, 0.88, 0.56);

  vec3 skyColor(vec3 rd) {
    vec3 dir = normalize(vec3(rd.x, max(rd.y, 0.0), rd.z));
    float sun = max(dot(dir, SUN_DIRECTION), 0.0);
    // the glow of the veiled sun spreads further to the sides than upwards
    vec3 squeeze = vec3(1.0, 2.4, 1.0);
    float around = max(dot(normalize(dir * squeeze), normalize(SUN_DIRECTION * squeeze)), 0.0);

    // thin, high layers of cloud, stretched across the flight direction
    float layers = 0.0;
    if (dir.y > 0.002) {
      vec2 plane = dir.xz / (dir.y + 0.07);
      vec2 uv = plane * vec2(${SKY_LAYER_SCALE.map(glsl).join(', ')}) + uStreakOffset;
      float lod = clamp(1.5 - dir.y * 8.0, 0.0, 2.0);
      float streaks = textureLod(uNoise, vec3(uv.x, 0.73, uv.y), lod).a;
      streaks += 0.5 * textureLod(uNoise, vec3(uv.x * 2.3, 0.17, uv.y * 2.9), lod).a;
      layers = smoothstep(0.55, 0.95, streaks) * smoothstep(0.0, 0.05, dir.y);
    }

    // blue-grey overhead and away from the sun, golden around it: the sun stands behind thin cloud
    vec3 zenith = vec3(0.2, 0.3, 0.42);
    vec3 golden = vec3(0.86, 0.74, 0.42);
    vec3 horizon = mix(vec3(0.4, 0.49, 0.56), golden, pow(sun, 9.0));
    vec3 color = mix(horizon, zenith, 1.0 - exp(-dir.y * 5.0));
    color = mix(color, golden, 0.3 * pow(sun, 30.0));
    // the layers are grey where the sun is far and catch its glow where it is near
    color = mix(color, mix(vec3(0.33, 0.38, 0.44), vec3(0.8, 0.68, 0.42), pow(sun, 14.0)), layers * 0.55);
    // wide and pale around the sun, golden only close to it
    float glow = 0.3 * pow(around, 20.0) + 0.5 * pow(around, 120.0);
    vec3 light = vec3(0.9, 0.9, 0.86) * 0.13 * pow(sun, 4.0) + SUN_COLOR * glow;
    return color + light * (0.72 + 0.7 * layers);
  }

  vec3 toDisplay(vec3 color) {
    // soft shoulder for the highlights, then gamma
    vec3 high = 0.6 + 0.4 * (1.0 - exp(-(color - 0.6) / 0.4));
    color = mix(color, high, step(0.6, color));
    return pow(max(color, 0.0), vec3(1.0 / 2.2));
  }
`;

const viewRay = `
  vec3 viewRay(vec2 ndc) {
    vec4 view = uProjectionInverse * vec4(ndc, 1.0, 1.0);
    return normalize((uCameraWorld * vec4(view.xyz / view.w, 0.0)).xyz);
  }
`;

// the sky alone, for clouds that are drawn on top of it as ordinary objects of the scene
export const skyFragmentShader = `
  precision highp sampler3D;

  in vec2 vNdc;

  uniform sampler3D uNoise;
  uniform vec2 uStreakOffset;
  uniform mat4 uCameraWorld;
  uniform mat4 uProjectionInverse;

  ${sky}
  ${viewRay}

  void main() {
    vec3 rd = viewRay(vNdc);
    // below the horizon lies haze
    vec3 color = mix(skyColor(rd), skyColor(vec3(rd.x, 0.012, rd.z)), 1.0 - smoothstep(-0.03, 0.0, rd.y));
    // a little noise hides the banding of the soft gradients
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor = vec4(toDisplay(color) + noise / 255.0, 1.0);
  }
`;

export const cloudScapeFragmentShader = `
  precision highp float;
  precision highp sampler3D;

  layout(location = 0) out highp vec4 outBackground;
  layout(location = 1) out highp vec4 outForeground;

  in vec2 vNdc;

  uniform sampler3D uNoise;
  uniform sampler2D uSound;
  uniform vec2 uSoundSize;
  uniform float uSoundScroll;
  uniform float uSoundBlur; // how far the first channel of uSound is blurred along the time axis
  uniform mat4 uCameraWorld;
  uniform mat4 uProjectionInverse;
  uniform vec3 uCameraPos;
  uniform vec3 uShapeOffset;
  uniform vec3 uDetailOffset;
  uniform vec3 uFineOffset;
  uniform vec2 uMacroOffset;
  uniform vec2 uStreakOffset;
  uniform vec4 uField; // centre x, centre z, width (frequency), depth (time)
  uniform float uSoundHeight;
  uniform float uDeck;
  uniform float uSplit;
  uniform vec2 uTower; // centre of the storm tower

  #define MAX_STEPS 200

  const float FAR = 9000.0;
  const float MIN_STEP = 1.0;
  const float PARALLAX = ${glsl(PARALLAX)};
  const float HAZE_DISTANCE = 5500.0;
  // how far away the rims of the clouds still glow against the sun
  const float LINING_DISTANCE = 1500.0;

  // A cloud is not solid: the further the view runs through it, the less is seen of what lies behind.
  // Optical depth per unit of length in dense cloud ...
  const float EXTINCTION = 0.07;
  // ... and per step of the ray in the distance, where the steps are longer than a cloud needs to become opaque
  const float STEP_OPTICAL_DEPTH = 1.2;
  // how deep below its surface (in units of the cloud field) a cloud is dense, close by, and in steps of the ray
  const float SOFTNESS = 0.12;
  const float SOFTNESS_STEPS = 0.25;

  const float SHAPE_TILE = ${glsl(SHAPE_TILE)};
  const float DETAIL_TILE = ${glsl(DETAIL_TILE)};
  const float FINE_TILE = ${glsl(FINE_TILE)};
  const float MACRO_TILE = ${glsl(MACRO_TILE)};
  const float NOISE_SIZE = ${glsl(NOISE_SIZE)};
  const mat2 DETAIL_ROTATION = ${rotation(DETAIL_ROTATION)};
  const mat2 FINE_ROTATION = ${rotation(FINE_ROTATION)};
  const float SOUND_BLUR_RATIO = ${glsl(SOUND_BLUR_RATIO)};
  // how far the sound is blurred along the time axis, relative to the distance
  const float SOUND_CALM = 0.12;

  // how far the billows swell out of the nominal cloud surface, and how much further per unit the sound lifts it
  const float BILLOW = 80.0;
  const float GROWTH = 0.005;
  // how far away clouds the sound has raised still throw a shadow (and three times as far, more softly)
  const float SHADOW_REACH = 110.0;

  // the storm tower: a huge round cloud mass left of where the flight starts
  const float TOWER_RADIUS = 2500.0;
  const float TOWER_WIDTH = 700.0;
  const float TOWER_HEIGHT = 1400.0;
  // the cloud deck rises towards the tower
  const float FOOT_WIDTH = 1200.0;
  const float FOOT_HEIGHT = 70.0;
  // large variations: how far they move the flank of the tower and lift the cloud surface (the noise is within +-0.5)
  const float MACRO_TOWER = 260.0;
  const float MACRO_HEIGHT = 70.0;
  // further from the tower than this, there is only the cloud deck, and still further, the deck no longer rises
  const float TOWER_MARGIN = MACRO_TOWER * 0.5 + BILLOW;
  const float FOOT_MARGIN = MACRO_TOWER * 0.5 + FOOT_WIDTH;

  ${sky}

  const vec3 LIGHT_DIRECTION = vec3(${LIGHT_DIRECTION.map(glsl).join(', ')});
  const vec3 SUN_BOUNCE = vec3(0.24, 0.125, 0.055);
  const vec3 AMBIENT_SKY = vec3(0.072, 0.098, 0.135);
  const vec3 AMBIENT_SHADOW = vec3(0.012, 0.019, 0.03);
  // 1 where the view runs towards the sun, 0 well to the side of it: shadows are warm there and blue here
  float gWarmth = 1.0;
  // from the bright part of the sky, around the sun
  const vec3 GLOW_COLOR = vec3(0.06, 0.064, 0.064);

  // Length of a step through cloud at a distance: the steps grow with it, and faster far away, where the haze
  // hides what they miss.
  float stepAt(float t) {
    return max(MIN_STEP, t * (0.03 + 0.04 * smoothstep(400.0, 2500.0, t)));
  }

  // How much is left of the light of a cloud at a distance: little haze close by, where the storm is to stay dark,
  // and everything dissolves in it before the ray gives up.
  float clearAt(float t) {
    return exp(-t * t / (HAZE_DISTANCE * HAZE_DISTANCE)) * (1.0 - smoothstep(FAR * 0.7, FAR, t));
  }

  // The clouds as a medium, where the ray takes steps of a length.
  // x: optical depth per unit of length in dense cloud, y: how deep into a cloud (in units of the cloud field) it is dense
  vec2 mediumAt(float stepLength) {
    return vec2(min(EXTINCTION, STEP_OPTICAL_DEPTH / stepLength), max(SOFTNESS, SOFTNESS_STEPS * stepLength / BILLOW));
  }

  // Which of the channels of uSound to read at a distance, where the ray takes steps of a length.
  // The sound runs through the clouds much faster than the flight goes: far away, where it arrives, only its slow
  // swell lifts the clouds, or they would flicker, and the closer it comes, the more of its detail shows.
  float soundLevelAt(float t, float stepLength) {
    float blur = max(stepLength * 0.7, t * SOUND_CALM);
    return clamp(log2(max(blur / uSoundBlur, 1.0)) / log2(SOUND_BLUR_RATIO), 0.0, 3.0);
  }

  // Height the sound lifts the clouds at a position of the field: frequency from left to right, the latest sound
  // furthest away. swell: the same without the quick and the narrow changes.
  float sound(vec2 xz, float level, out float swell) {
    vec2 uv = (xz - uField.xy) / uField.zw + 0.5;
    // the sound sets in softly at the borders of the field
    vec2 edge = smoothstep(vec2(0.0), vec2(0.12, 0.1), uv) * smoothstep(vec2(0.0), vec2(0.1, 0.06), 1.0 - uv);
    // Most of the music happens in the lower frequencies: give them more room.
    // Smoothed interpolation between the bands, so that they blend into rounded mounds instead of facets.
    float texel = uv.x * uv.x * uSoundSize.x - 0.5;
    float fraction = fract(texel);
    fraction = fraction * fraction * (3.0 - 2.0 * fraction);
    vec2 smoothed = vec2((floor(texel) + fraction + 0.5) / uSoundSize.x, uv.y + uSoundScroll);
    vec4 levels = textureLod(uSound, smoothed, 0.0);
    float value = level < 1.0
      ? mix(levels.r, levels.g, level)
      : level < 2.0 ? mix(levels.g, levels.b, level - 1.0) : mix(levels.b, levels.a, level - 2.0);
    float height = edge.x * edge.y * uSoundHeight;
    swell = levels.a * height;
    return value * height;
  }

  float macroNoise(vec2 xz) {
    vec2 uv = xz / MACRO_TILE + uMacroOffset;
    return textureLod(uNoise, vec3(uv.x, 0.31, uv.y), 0.0).a - 0.5;
  }

  // What changes slowly along a ray, x: the large variations, y: the channel of the sound.
  vec2 coarseAt(vec2 xz, float t, float stepLength) {
    return vec2(macroNoise(xz), soundLevelAt(t, stepLength));
  }

  // distance into the storm tower, negative outside of it
  float towerDistance(vec2 xz) {
    return TOWER_RADIUS - length(xz - uTower);
  }

  // Distance along a ray to where it comes as close to the storm tower as a margin.
  // 0 if the ray starts there, -1 if it never gets there.
  float towerEntry(vec2 origin, vec2 direction, float margin) {
    float radius = TOWER_RADIUS + margin;
    vec2 offset = origin - uTower;
    float a = dot(direction, direction);
    float b = dot(offset, direction);
    float c = dot(offset, offset) - radius * radius;
    if (c <= 0.0) return 0.0;
    float discriminant = b * b - a * c;
    if (b >= 0.0 || discriminant <= 0.0) return -1.0;
    return (-b - sqrt(discriminant)) / a;
  }

  // Height of the nominal cloud surface (before the billows), how far the billows swell out of it there,
  // and how far the billows are carried up by the sound.
  float cloudTop(vec2 xz, vec2 coarse, out float reach, out float carried) {
    float inside = towerDistance(xz) + coarse.x * MACRO_TOWER;
    float foot = smoothstep(-FOOT_WIDTH, 0.0, inside);
    float wall = clamp(inside / TOWER_WIDTH, 0.0, 1.0);
    float steepness = TOWER_HEIGHT / TOWER_WIDTH * 6.0 * wall * (1.0 - wall);
    wall = wall * wall * (3.0 - 2.0 * wall);
    float lift = sound(xz, coarse.y, carried);
    // on a steep flank, the billows swell out sideways, and the higher the sound piles up the clouds, the more
    // they billow: a smooth hill would not look like a cloud
    reach = BILLOW * sqrt(1.0 + steepness * steepness) * (1.0 + lift * GROWTH);
    return uDeck + FOOT_HEIGHT * foot * foot + TOWER_HEIGHT * wall + coarse.x * MACRO_HEIGHT + lift;
  }

  // Noise at a level of detail. Up close, the linear interpolation between the voxels of the texture would show
  // as kinks in the outline of the clouds: ease between the voxels instead.
  vec3 noiseAt(vec3 uvw, float lod) {
    vec3 voxel = uvw * NOISE_SIZE - 0.5;
    vec3 fraction = fract(voxel);
    vec3 eased = (floor(voxel) + fraction * fraction * (3.0 - 2.0 * fraction) + 0.5) / NOISE_SIZE;
    return textureLod(uNoise, mix(eased, uvw, clamp(lod, 0.0, 1.0)), lod).rgb;
  }

  // signed cloud field: > 0 inside the cloud, < 0 roughly the (scaled) distance to it
  // resolution: size of the smallest billows that are taken into account
  // form: x the noise of the large billows, y what the smaller ones add to the field
  float cloudField(vec3 p, float top, float reach, float carried, float resolution, bool detailed, out vec2 form) {
    float depth = (top - p.y) / reach;
    // The billows ride on the swell of the sound. If they stayed where they are, the sound would cut new ones out
    // of the noise wherever it lifts the clouds, and they would seethe. Riding on its quick and narrow changes,
    // they would be torn apart.
    p.y -= carried;
    float lod = log2(max(resolution / (SHAPE_TILE / NOISE_SIZE), 1.0));
    // the smallest cells of the noise are only a few voxels wide and show them as facets: keep their share small
    float shape = dot(noiseAt(p / SHAPE_TILE + uShapeOffset, lod), vec3(0.48, 0.38, 0.14));
    float field = depth + (shape - 0.69) * 2.2;
    float small = 0.0;

    float detailLod = log2(max(resolution / (DETAIL_TILE / NOISE_SIZE), 1.0));
    // the smaller billows only matter near the surface of the cloud, where they decide how dense it is
    if (detailed && detailLod < 4.5 && field > -0.5 && field < 1.2) {
      vec3 q = vec3(DETAIL_ROTATION * p.xz, p.y).xzy;
      small = (dot(noiseAt(q / DETAIL_TILE + uDetailOffset, detailLod), vec3(0.46, 0.38, 0.16)) - 0.69) * 1.2;

      float fineLod = log2(max(resolution / (FINE_TILE / NOISE_SIZE), 1.0));
      if (fineLod < 3.5) {
        q = vec3(FINE_ROTATION * p.xz, p.y).xzy;
        small += (dot(noiseAt(q / FINE_TILE + uFineOffset, fineLod), vec3(0.5, 0.35, 0.15)) - 0.69) * 0.4;
      }
    }
    form = vec2(shape, small);
    return field + small;
  }

  float cloudFieldAt(vec3 p, vec2 coarse, float resolution, bool detailed, out vec2 form) {
    float reach;
    float carried;
    float top = cloudTop(p.xz, coarse, reach, carried);
    return cloudField(p, top, reach, carried, resolution, detailed, form);
  }

  // Light a point inside a cloud sends towards the camera.
  // field, form: the cloud field at the point; reach: how far the billows swell out there
  vec3 lightAt(vec3 p, vec2 coarse, float stepLength, vec2 medium, float field, vec2 form, float reach) {
    float unused;
    float carried;
    vec2 unusedForm;
    // Towards the light, a few samples of the cloud field tell how much cloud lies in between ...
    float len = max(stepLength, 14.0);
    float ahead = cloudFieldAt(p + LIGHT_DIRECTION * len * 0.5, coarse, len * 0.5, true, unusedForm);
    vec3 further = vec3(
      ahead,
      cloudFieldAt(p + LIGHT_DIRECTION * len * 2.0, coarse, len, false, unusedForm),
      cloudFieldAt(p + LIGHT_DIRECTION * len * 5.5, coarse, len * 2.5, false, unusedForm)
    );
    float depth = medium.x * len * dot(clamp(further / medium.y, 0.0, 1.0), vec3(1.0, 2.0, 5.0));
    // ... and further away, whether the clouds the sound has raised stand in its way
    vec3 q = p + LIGHT_DIRECTION * SHADOW_REACH;
    float shadow = smoothstep(-20.0, 50.0, cloudTop(q.xz, vec2(coarse.x, max(coarse.y, 1.0)), unused, carried) - q.y);
    q = p + LIGHT_DIRECTION * SHADOW_REACH * 3.0;
    shadow = max(shadow, smoothstep(-20.0, 50.0, cloudTop(q.xz, vec2(coarse.x, max(coarse.y, 2.0)), unused, carried) - q.y));

    // red travels furthest through the cloud, which warms up the half shadows
    vec3 through = exp(-depth * vec3(0.42, 0.62, 0.92));
    // 1 on top of a small billow, 0 in the creases between them: this is what gives the clouds their texture
    float relief = smoothstep(-0.3, 0.2, form.y);
    // how fast the cloud thins out towards the light tells which way its surface faces
    float facing = smoothstep(-0.25, 0.85, (field - ahead) / (len * 0.5) * reach) * mix(0.5, 1.0, relief);
    // the storm tower keeps the sun off the clouds around it: the flight starts in its shadow
    float tower = towerDistance(p.xz);
    float shade = smoothstep(-1000.0, -330.0, tower);
    float sunlit = (1.0 - 0.97 * shade) * (1.0 - 0.8 * shadow);
    // along the edge of the shadow, the sun that still gets past the storm has turned red
    vec3 sun = SUN_COLOR * mix(vec3(1.0), vec3(1.0, 0.62, 0.4), 4.0 * shade * (1.0 - shade));
    vec3 light = through * sun * facing * 1.5 * sunlit;

    // the creases between the billows and the inside of the cloud see less of the sky
    float open = smoothstep(0.42, 0.88, form.x) * mix(0.25, 1.0, relief);
    float skyward = exp(-max(field, 0.0) * 1.5);
    // where the sun shines, the light scattered between the clouds fills their shadows with a warm glow
    light += SUN_BOUNCE * mix(0.2, 1.0, gWarmth) * sunlit * (0.3 + 0.7 * open) * (0.05 + 0.95 * exp(-depth * 0.7));
    // little light reaches the flank of the storm and the clouds in its shadow
    float gloom = (1.0 - 0.5 * smoothstep(-200.0, 250.0, tower)) * (1.0 - 0.35 * shade);
    // the bright sky around the sun still shows which way a cloud faces where the sun itself does not reach it
    // in the shadow of the storm the light of the sky is all there is: there it has to model the billows alone
    vec3 ambient = mix(AMBIENT_SHADOW * mix(1.0, 0.35, shade), AMBIENT_SKY * mix(1.0, 0.36, shade), open * (0.3 + 0.7 * skyward));
    // the storm is dark, but the bright sky beside it lights the sides of its billows that are turned to it
    ambient += GLOW_COLOR * open * skyward * (0.4 + 1.2 * facing) * mix(1.0, 0.35, shade);
    ambient += vec3(0.065, 0.078, 0.092) * shade * facing * mix(0.35, 1.0, relief);
    // on the cover the storm is a blue-grey
    ambient *= mix(vec3(1.0), vec3(0.86, 1.0, 1.13), shade);
    // the tops of the small billows stand out of the dark
    light += gloom * ambient * mix(0.45, 1.7, relief) * mix(1.35, 0.9, gWarmth);
    // On the cover the billows have white tops: the crest of a billow lies close under the surface of the cloud
    // and high on it. In the shadow of the storm the tops are only a lighter blue-grey.
    float height = field - (form.x - 0.69) * 2.2 - form.y;
    float crest = (1.0 - smoothstep(0.0, 0.16, field)) * (1.0 - smoothstep(-0.15, 0.45, height));
    light += mix(vec3(0.07, 0.08, 0.09), vec3(0.62, 0.62, 0.6), sunlit) * crest;
    // the cover is richer in contrast and colour than light alone makes the clouds
    float brightness = dot(light, vec3(0.3, 0.59, 0.11));
    light = mix(vec3(brightness), light, 1.3) * mix(0.72, 1.12, smoothstep(0.03, 0.5, brightness));
    return max(light, 0.0);
  }

  ${viewRay}

  void main() {
    vec3 rd = viewRay(vNdc);
    vec3 ro = uCameraPos;

    vec3 sky = skyColor(rd);
    // the haze the clouds dissolve in is the sky just above the horizon, a little warmer
    vec3 haze = skyColor(vec3(rd.x, 0.012, rd.z)) * vec3(0.96, 0.91, 0.8);
    float sunAmount = max(dot(rd, SUN_DIRECTION), 0.0);
    gWarmth = 1.0 - smoothstep(0.08, 0.6, acos(clamp(dot(normalize(rd.xz), normalize(SUN_DIRECTION.xz)), -1.0, 1.0)));

    vec3 color = vec3(0.0);
    float transmittance = 1.0;
    vec3 foregroundColor = vec3(0.0);
    float foregroundTransmittance = 1.0;
    bool split = false;
    // light of the cloud at the previous step, if the ray was in a cloud there and has looked
    vec3 previousLight = vec3(0.0);
    bool lit = false;
    // what the ray sees of the clouds, times the distance
    float range = 0.0;
    // what the ray sees of the clouds that are close enough for their rims to glow
    float lining = 0.0;

    float t = 0.5;
    bool inside = false;
    float previousField = -1.0;
    float previousDensity = 0.0;
    float previousStep = 0.0;
    // nothing but the tower is higher than this
    float deckCeiling = uDeck + FOOT_HEIGHT + MACRO_HEIGHT * 0.5 + uSoundHeight + BILLOW * 1.05 * (1.0 + uSoundHeight * GROWTH);
    // and away from the tower, where the sound does not lift the clouds, nothing is higher than this
    float flatCeiling = uDeck + MACRO_HEIGHT * 0.5 + BILLOW * 1.05;
    // how far along the ray the field of the sound is left behind, and whether the foot of the tower is still to come
    vec2 direction = mix(rd.xz, vec2(1e-6), lessThan(abs(rd.xz), vec2(1e-6)));
    vec2 one = (uField.xy - 0.5 * uField.zw - ro.xz) / direction;
    vec2 other = (uField.xy + 0.5 * uField.zw - ro.xz) / direction;
    vec2 leaves = max(one, other);
    vec2 enters = min(one, other);
    float fieldExit = max(enters.x, enters.y) < min(leaves.x, leaves.y) ? min(leaves.x, leaves.y) : 0.0;
    bool footAhead = towerEntry(ro.xz, rd.xz, FOOT_MARGIN) >= 0.0;
    vec2 coarse = vec2(0.0);
    float coarseDistance = -1000.0;

    for (int i = 0; i < MAX_STEPS; i++) {
      if (t > FAR || transmittance < 0.015) break;
      if (!split && t > uSplit) {
        // from here on, the clouds are behind the airplane
        foregroundColor = color;
        foregroundTransmittance = transmittance;
        split = true;
      }

      vec3 p = ro + rd * t;
      float stepLength = stepAt(t);
      vec2 medium = mediumAt(stepLength);
      // the large variations change slowly along the ray
      if (t - coarseDistance > 24.0) {
        coarse = coarseAt(p.xz, t, stepLength);
        coarseDistance = t;
      }
      float reach;
      float carried;
      float top = cloudTop(p.xz, coarse, reach, carried);
      // above this, the billows cannot reach
      float clearance = (p.y - top) / reach - 1.05;
      vec2 form;
      float resolution = max(stepLength * 0.6, inside ? previousStep * 0.5 : 0.0);
      float field = clearance > 0.0 ? -1.0 : cloudField(p, top, reach, carried, resolution, true, form);
      float nextStep;

      if (field <= 0.0) {
        if (inside) {
          // the ray has left the cloud since the previous step
          float part = clearance > 0.0 ? 0.5 : previousField / max(previousField - field, 1e-6);
          float alpha = 1.0 - exp(-medium.x * 0.5 * previousDensity * previousStep * part);
          color += transmittance * alpha * mix(haze, previousLight, lit ? clearAt(t) : 0.0);
          range += transmittance * alpha * t;
          lining += transmittance * alpha * exp(-t / LINING_DISTANCE);
          transmittance *= 1.0 - alpha;
          inside = false;
        }
        if (clearance > 0.0) {
          // clear air: the sound can raise the clouds steeply, so the ray is more careful above the field
          vec2 uv = abs((p.xz - uField.xy) / uField.zw);
          nextStep = max(stepLength, clearance * reach * (max(uv.x, uv.y) < 0.5 ? 0.25 : 0.5));
          if (rd.y > 0.0) {
            // rising above the flat cloud deck, with neither the sound nor the tower ahead: nothing is left to see
            if (p.y > flatCeiling && t > fieldExit && !footAhead) break;
            if (p.y > deckCeiling) {
              // rising above everything the sound can raise: only the tower can still be in the way
              float entry = towerEntry(p.xz, rd.xz, TOWER_MARGIN);
              if (entry < 0.0 || p.y + rd.y * entry > deckCeiling + TOWER_HEIGHT) break;
              nextStep = max(nextStep, entry);
            }
          }
        } else {
          // approach the surface with steps proportional to the distance left; further out, the field leaves out
          // the smaller billows and changes more slowly, which allows longer steps
          nextStep = max(stepLength * (0.4 + 0.6 * smoothstep(400.0, 2500.0, t)), -field * (field < -0.5 ? 20.0 : 14.0));
        }
      } else {
        if (!inside) {
          inside = true;
          lit = false;
          if (previousStep > 0.0 && previousField < 0.0) {
            // Stepped into a cloud: find where exactly, so that what is seen of it does not depend on where the
            // steps fall.
            float outside = t - previousStep;
            float outsideField = previousField;
            float within = t;
            for (int j = 0; j < 3; j++) {
              float middle = mix(outside, within, clamp(outsideField / (outsideField - field), 0.15, 0.85));
              float middleField = cloudFieldAt(ro + rd * middle, coarse, resolution, true, form);
              if (middleField > 0.0) {
                within = middle;
                field = middleField;
              } else {
                outside = middle;
                outsideField = middleField;
              }
            }
            t = mix(outside, within, outsideField / (outsideField - field));
            field = 0.0;
          }
          previousDensity = clamp(field / medium.y, 0.0, 1.0);
        } else {
          // the stretch of cloud since the previous step hides some of what lies behind it
          float density = clamp(field / medium.y, 0.0, 1.0);
          float alpha = 1.0 - exp(-medium.x * 0.5 * (previousDensity + density) * previousStep);
          float weight = transmittance * alpha;
          // what is hardly seen takes the light of the step before
          vec3 light = weight > 0.004 || !lit
            ? lightAt(p, coarse, stepLength, medium, field, form, reach)
            : previousLight;
          color += weight * mix(haze, lit ? 0.5 * (previousLight + light) : light, clearAt(t));
          range += weight * t;
          lining += weight * exp(-t / LINING_DISTANCE);
          transmittance *= 1.0 - alpha;
          previousDensity = density;
          previousLight = light;
          lit = true;
        }
        // the less is seen of what follows, the longer the steps
        nextStep = max(stepLength * 0.35, 0.3 / medium.x) * (2.5 - 1.5 * transmittance);
      }

      // Where the sound piles the clouds up to the height of the flight, the ray is close to them all the way and
      // takes short steps. It must not run out of steps before it has reached the cloud deck in the distance, which
      // would vanish: the fewer steps are left, the longer they get at least.
      nextStep = max(nextStep, t * (exp(log(FAR / t) / float(MAX_STEPS - i)) - 1.0));

      previousField = field;
      if (!split && t < uSplit && t + nextStep > uSplit) {
        // one step ends at the airplane, where the clouds are divided into those in front of it and those behind
        previousStep = uSplit - t;
        t = uSplit;
      } else {
        previousStep = nextStep;
        t += nextStep;
      }
    }

    if (!split) {
      foregroundColor = color;
      foregroundTransmittance = transmittance;
    }
    // Strong forward scattering: cloud that is thin enough to see through glows where the view runs towards the sun.
    // Not in the distance: how much the ray sees through the far end of the cloud deck changes from frame to frame,
    // and with this glow on top, the horizon would flicker.
    color += SUN_COLOR * (0.3 * pow(sunAmount, 6.0) + 3.0 * pow(sunAmount, 18.0)) * transmittance * lining;

    // what lies beyond the airplane, as seen without the clouds in front of it
    vec3 beyond = mix(sky, haze, 1.0 - smoothstep(-0.03, 0.0, rd.y));
    vec3 behind = (color - foregroundColor + transmittance * beyond) / max(foregroundTransmittance, 0.001);

    // along with the colour: how close the clouds are, for finding them again in the next frame
    float seen = 1.0 - transmittance;
    outBackground = vec4(toDisplay(behind), seen > 0.01 ? min(1.0, PARALLAX * seen / range) : 0.0);
    // premultiplied, in display space like the canvas it is blended into
    float foregroundAlpha = 1.0 - foregroundTransmittance;
    outForeground = vec4(toDisplay(foregroundColor / max(foregroundAlpha, 0.001)) * foregroundAlpha, foregroundAlpha);
  }
`;

// What is left of the flicker of the clouds is taken out over time: every frame is blended with the ones before.
// Each pixel looks up where its clouds were in the previous frame, and what it finds there may not differ more from
// the new frame than its neighbours do, so that nothing trails behind the clouds the sound moves.
export const resolveFragmentShader = `
  precision highp float;

  layout(location = 0) out highp vec4 outColor;

  in vec2 vNdc;

  uniform sampler2D uCurrent;
  uniform sampler2D uHistory;
  uniform vec2 uTexel;
  uniform mat4 uCameraWorld;
  uniform mat4 uProjectionInverse;
  uniform mat4 uPreviousProjection;
  uniform mat3 uPreviousView;
  uniform vec3 uCameraMove; // how far the camera has moved since the previous frame

  // share of the frames before in the picture
  const float HISTORY = 0.75;

  ${viewRay}

  void main() {
    vec2 uv = vNdc * 0.5 + 0.5;
    vec4 current = textureLod(uCurrent, uv, 0.0);
    vec3 low = current.rgb;
    vec3 high = current.rgb;
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        vec3 neighbour = textureLod(uCurrent, uv + vec2(float(x), float(y)) * uTexel, 0.0).rgb;
        low = min(low, neighbour);
        high = max(high, neighbour);
      }
    }

    // the direction in which the previous camera saw the clouds of this pixel
    vec3 direction = uPreviousView * (viewRay(vNdc) + uCameraMove * current.a / ${glsl(PARALLAX)});
    vec4 clip = uPreviousProjection * vec4(direction, 1.0);
    vec2 previous = clip.xy / clip.w * 0.5 + 0.5;
    bool known = clip.w > 0.0 && all(greaterThan(previous, vec2(0.0))) && all(lessThan(previous, vec2(1.0)));
    vec4 before = textureLod(uHistory, previous, 0.0);
    vec3 history = clamp(before.rgb, low, high);
    // the distance of the clouds is calmed as well, where it is still that of the same cloud
    float parallax = mix(current.a, clamp(before.a, current.a * 0.97, current.a * 1.03), known ? 0.5 : 0.0);
    outColor = vec4(mix(current.rgb, history, known ? HISTORY : 0.0), parallax);
  }
`;

// The cover is a painting: the clouds are set down in dabs of a brush, each of one tone, with soft borders between
// them. This filter turns the rendered clouds into such dabs: every pixel looks around in eight directions and takes
// the tone of the directions in which the picture is calmest, which flattens the areas and keeps their borders.
const BRUSH_SECTORS = 8;
// where a sector looks, in units of the brush radius; the sector points along x
const BRUSH_SAMPLES = [
  [0.3, 0],
  [0.62, -0.15],
  [0.62, 0.15],
  [0.95, -0.3],
  [0.95, 0],
  [0.95, 0.3],
];
// radius of the brush, relative to the height of the picture
export const BRUSH_SIZE = 0.008;

export const paintFragmentShader = `
  precision highp float;

  layout(location = 0) out highp vec4 outBackground;
  layout(location = 1) out highp vec4 outForeground;

  in vec2 vNdc;

  uniform sampler2D uBackground;
  uniform sampler2D uForeground;
  uniform vec2 uTexel;
  uniform float uBrush; // radius of the brush in pixels

  const int SECTORS = ${BRUSH_SECTORS};
  const int SAMPLES = ${BRUSH_SAMPLES.length};
  const mat2 TURNS[SECTORS] = mat2[SECTORS](
    ${Array.from({ length: BRUSH_SECTORS }, (_, i) => rotation((i * 2 * Math.PI) / BRUSH_SECTORS)).join(',\n    ')}
  );
  const vec2 OFFSETS[SAMPLES] = vec2[SAMPLES](
    ${BRUSH_SAMPLES.map(([x, y]) => `vec2(${glsl(x)}, ${glsl(y)})`).join(', ')}
  );
  // how uneven a direction may be before the brush avoids it
  const float CALM = 0.0006;
  // how much the dabs are set off against their surroundings
  const float CONTRAST = 0.35;

  // tone of the dab of paint at a place; around: the tone of its surroundings
  vec4 dab(sampler2D layer, vec2 uv, vec4 centre, out vec4 around) {
    vec4 tone = vec4(0.0);
    float weights = 0.0;
    around = vec4(0.0);
    for (int i = 0; i < SECTORS; i++) {
      vec4 mean = centre;
      vec4 squares = centre * centre;
      for (int j = 0; j < SAMPLES; j++) {
        vec4 color = textureLod(layer, uv + TURNS[i] * OFFSETS[j] * uBrush * uTexel, 0.0);
        mean += color;
        squares += color * color;
      }
      mean /= float(SAMPLES + 1);
      vec4 spread = max(squares / float(SAMPLES + 1) - mean * mean, 0.0);
      float uneven = (spread.r + spread.g + spread.b + spread.a) / CALM;
      float weight = 1.0 / (1.0 + uneven * uneven * uneven);
      tone += mean * weight;
      weights += weight;
      around += mean;
    }
    around /= float(SECTORS);
    return tone / weights;
  }

  void main() {
    vec2 uv = vNdc * 0.5 + 0.5;
    vec4 around;
    vec4 background = textureLod(uBackground, uv, 0.0);
    vec4 dabbed = dab(uBackground, uv, background, around);
    vec3 tone = dabbed.rgb;
    // alpha: how close the clouds are, for the strokes of the pencil
    outBackground = vec4(tone + (tone - around.rgb) * CONTRAST, dabbed.a);

    // the clouds in front of the airplane, if there are any here
    vec4 foreground = textureLod(uForeground, uv, 0.0);
    outForeground = foreground.a > 0.004 ? dab(uForeground, uv, foreground, around) : foreground;
  }
`;

// the tooth of the canvas: makes a colour a little lighter or darker from pixel to pixel
const canvasGrain = `
  float canvasGrain() {
    vec2 pixel = floor(gl_FragCoord.xy);
    float tooth = fract(sin(dot(pixel, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    float weave = sin(pixel.x * 2.1) * sin(pixel.y * 2.1);
    return 1.0 + 0.028 * tooth + 0.01 * weave;
  }
`;

// The strokes of the pencil the cover was worked over with. They are drawn on the clouds, not on the picture:
// a stroke is where planes in the world cut the surface of a cloud, so it stays on the cloud as the flight goes on.
// Two sets of planes, the second for the strokes across the first where it is darkest. Each: the direction
// across the strokes, and one that changes along them, on the flanks of the clouds as well as on top of them.
export const STROKE_AXES: [number, number, number][] = [
  [0.82, 0.57, 0],
  [-0.47, 0.67, 0.57],
  [0.34, 0.94, 0],
  [-0.77, 0.28, 0.57],
];
// distance between the finest strokes, which are drawn on clouds at STROKE_DISTANCE: further away they are
// twice, four times, ... as far apart, so that they are everywhere as dense in the picture
export const STROKE_UNIT = 0.1;
const STROKE_DISTANCE = 56;
// the position of the camera is passed on in units of the finest strokes, modulo this many of them
export const STROKE_PERIOD = 4096;

const pencil = `
  uniform mat4 uCameraWorld;
  uniform mat4 uProjectionInverse;
  // where the camera is along the four STROKE_AXES
  uniform vec4 uStrokeOrigin;

  ${viewRay}

  // across, along: position in units of the distance between two strokes, which repeat after period strokes
  float strokes(float across, float along, float period, float seed) {
    float line = mod(floor(across), period);
    float random = fract(sin((line + seed) * 91.7) * 43758.5453);
    // a stroke wavers a little and ends after a while; some lines carry none
    float waver = 0.18 * sin(6.2831853 * (along / 32.0 + random));
    float core = 1.0 - smoothstep(0.06, 0.26, abs(fract(across + waver) - 0.5));
    float piece = fract(along / exp2(2.0 + floor(random * 3.0)) + random * 5.0);
    float drawn = smoothstep(0.0, 0.15, piece) * (1.0 - smoothstep(0.5, 0.72, piece)) * step(0.3, fract(random * 17.0));
    return core * drawn;
  }

  // parallax: how close the cloud is, as the clouds are rendered with; calm: the same, averaged around the pixel
  float pencil(vec3 color, float parallax, float calm) {
    // no strokes on the sky, nor where the outline of a cloud blends into it
    float cloud = smoothstep(0.004, 0.012, parallax) * (1.0 - smoothstep(0.08, 0.3, fwidth(parallax) / max(parallax, 0.001)));
    if (cloud <= 0.0) return 1.0;
    // the strokes follow the large forms of a cloud, not every ripple of its surface
    float away = ${glsl(PARALLAX)} / (abs(calm - parallax) < 0.15 * parallax ? calm : parallax);
    vec3 position = viewRay(vNdc) * away / ${glsl(STROKE_UNIT)};
    vec4 across = uStrokeOrigin + vec4(
      dot(position, vec3(${STROKE_AXES[0].map(glsl).join(', ')})),
      dot(position, vec3(${STROKE_AXES[1].map(glsl).join(', ')})),
      dot(position, vec3(${STROKE_AXES[2].map(glsl).join(', ')})),
      dot(position, vec3(${STROKE_AXES[3].map(glsl).join(', ')}))
    );

    // the light parts of the clouds are left to the airbrush
    float dark = 1.0 - smoothstep(0.2, 0.62, dot(color, vec3(0.3, 0.59, 0.11)));
    float level = clamp(log2(away / ${glsl(STROKE_DISTANCE)}), 0.0, 7.0);
    float blend = smoothstep(0.3, 0.7, fract(level));
    float drawn = 0.0;
    for (int i = 0; i < 2; i++) {
      float scale = exp2(floor(level) + float(i));
      float period = ${glsl(STROKE_PERIOD)} / scale;
      float weight = i == 0 ? 1.0 - blend : blend;
      drawn += weight * strokes(across.x / scale, across.y / scale, period, 0.0) * dark;
      drawn += weight * strokes(across.z / scale, across.w / scale, period, 37.0) * smoothstep(0.6, 1.0, dark);
    }
    // far away they dissolve in the haze
    cloud *= 1.0 - smoothstep(2200.0, 4400.0, away);
    return 1.0 - 0.15 * min(drawn, 1.4) * cloud;
  }
`;

// The clouds are rendered smaller than the canvas. Enlarging them with a cubic B-spline instead of linearly
// smooths the steps this leaves along their outlines.
const cubicTexture = `
  vec4 cubicWeights(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x;
    float y = s.y - 4.0 * s.x;
    float z = s.z - 4.0 * s.y + 6.0 * s.x;
    return vec4(x, y, z, 6.0 - x - y - z) / 6.0;
  }

  vec4 cubicTexture(sampler2D sampler, vec2 uv, vec2 size) {
    vec2 texel = uv * size - 0.5;
    vec2 fraction = fract(texel);
    texel -= fraction;
    vec4 xWeights = cubicWeights(fraction.x);
    vec4 yWeights = cubicWeights(fraction.y);
    vec4 sums = vec4(xWeights.xz + xWeights.yw, yWeights.xz + yWeights.yw);
    vec4 offset = (texel.xxyy + vec2(-0.5, 1.5).xyxy + vec4(xWeights.yw, yWeights.yw) / sums) / size.xxyy;
    float sx = sums.x / (sums.x + sums.y);
    float sy = sums.z / (sums.z + sums.w);
    return mix(
      mix(texture(sampler, offset.yw), texture(sampler, offset.xw), sx),
      mix(texture(sampler, offset.yz), texture(sampler, offset.xz), sx),
      sy
    );
  }
`;

export const backgroundFragmentShader = `
  uniform sampler2D uTexture;
  uniform vec2 uTextureSize;
  in vec2 vNdc;

  ${cubicTexture}
  ${canvasGrain}
  ${pencil}

  void main() {
    vec2 uv = vNdc * 0.5 + 0.5;
    vec4 color = cubicTexture(uTexture, uv, uTextureSize);
    vec2 around = 9.0 / uTextureSize;
    float calm =
      0.25 *
      (texture(uTexture, uv + around).a +
        texture(uTexture, uv - around).a +
        texture(uTexture, uv + vec2(around.x, -around.y)).a +
        texture(uTexture, uv + vec2(-around.x, around.y)).a);
    gl_FragColor = vec4(color.rgb * canvasGrain() * pencil(color.rgb, color.a, calm), 1.0);
  }
`;

export const foregroundFragmentShader = `
  uniform sampler2D uTexture;
  uniform vec2 uTextureSize;
  in vec2 vNdc;

  ${cubicTexture}
  ${canvasGrain}

  void main() {
    vec4 color = cubicTexture(uTexture, vNdc * 0.5 + 0.5, uTextureSize);
    gl_FragColor = vec4(color.rgb * canvasGrain(), color.a);
  }
`;
