export const landscapeShader = `
  precision highp float;

  varying vec2 vUv;
  uniform sampler2D sampleData;
  uniform sampler2D rightSampleData;
  uniform vec2 sampleDataSize;
  uniform float stereo;
  uniform float lineIndicator;
  uniform float sampleContrast;
  uniform float sampleThreshold;
  uniform float sampleActive;
  uniform float motionStrength;
  uniform vec2 vanishingPoint;
  uniform float groundEnd;

  float history(sampler2D samples, vec2 uv) {
    vec2 size = max(sampleDataSize, vec2(1.0));
    vec2 position = clamp(uv, 0.0, 1.0) * (size - 1.0);
    vec2 lower = floor(position);
    vec2 upper = min(lower + 1.0, size - 1.0);
    vec2 blend = fract(position);
    float a = texture2D(samples, (lower + 0.5) / size).r;
    float b = texture2D(samples, (vec2(upper.x, lower.y) + 0.5) / size).r;
    float c = texture2D(samples, (vec2(lower.x, upper.y) + 0.5) / size).r;
    float d = texture2D(samples, (upper + 0.5) / size).r;
    return clamp(mix(mix(a, b, blend.x), mix(c, d, blend.x), blend.y), 0.0, 1.0);
  }

  void main() {
    vec2 uv = vUv;
    // Start the sample plane at the cover's vanishing horizon, retaining its wide, flat perspective, and
    // compress the whole history into the band that ends at the upper ends of the foreground cuts.
    float below = 1.0 - uv.y;
    float ground = clamp((below - vanishingPoint.y) / max(0.001, groundEnd - vanishingPoint.y), 0.0, 1.0);
    float historyPosition = ground / (0.18 + 0.82 * ground);
    float halfWidth = mix(0.55 + abs(vanishingPoint.x - 0.5), 3.0, ground);
    float across = (uv.x - vanishingPoint.x) / (2.0 * halfWidth) + 0.5;
    float frequency = stereo > 0.5 ? abs(across * 2.0 - 1.0) : across;
    float age = motionStrength > 0.5 ? historyPosition : 0.0;
    float signal = history(sampleData, vec2(frequency, age));
    if (stereo > 0.5) {
      signal = mix(signal, history(rightSampleData, vec2(frequency, age)), smoothstep(0.45, 0.55, across));
    }
    float edge = smoothstep(0.0, 0.03, across) * (1.0 - smoothstep(0.97, 1.0, across));
    edge *= smoothstep(0.0, 0.035, ground) * (1.0 - step(groundEnd, below));
    // Symmetric contrast preserves silence, the midpoint and full-scale values.
    float contrast = clamp(1. + sampleContrast * 10., 1., 21.);
    float bright = pow(signal, contrast);
    float dark = pow(1.0 - signal, contrast);
    float sampleValue = (bright / max(0.0000000001, bright + dark)) * sampleActive;
    float indicator = (1.0 - lineIndicator) + lineIndicator * sampleValue;
    // Apply the cutoff to the raw sample, including the plane's visibility baseline.
    float gate = sampleThreshold > 0.0 ? step(sampleThreshold, signal) * sampleActive : 1.0;
    float reveal = indicator * gate;
    gl_FragColor = vec4(vec3(0.58), clamp(reveal * edge, 0.0, 1.0));
  }
`;
