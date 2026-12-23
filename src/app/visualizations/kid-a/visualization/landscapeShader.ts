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
  uniform float historyLag;
  uniform float historyShown;
  uniform float historyLines;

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

  float revealAt(float frequency, float age, float across) {
    float signal = history(sampleData, vec2(frequency, age));
    if (stereo > 0.5) {
      signal = mix(signal, history(rightSampleData, vec2(frequency, age)), smoothstep(0.45, 0.55, across));
    }
    // Symmetric contrast preserves silence, the midpoint and full-scale values.
    float contrast = clamp(1. + sampleContrast * 10., 1., 21.);
    float bright = pow(signal, contrast);
    float dark = pow(1.0 - signal, contrast);
    float sampleValue = (bright / max(0.0000000001, bright + dark)) * sampleActive;
    float indicator = (1.0 - lineIndicator) + lineIndicator * sampleValue;
    // Apply the cutoff to the raw sample, including the plane's visibility baseline.
    float gate = sampleThreshold > 0.0 ? step(sampleThreshold, signal) * sampleActive : 1.0;
    return indicator * gate;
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
    float rows = max(sampleDataSize.y - 1.0, 1.0);
    // The frame each pixel shows, counted since the start. It runs as smoothly as the mountains' position.
    float frame = historyShown - historyPosition * rows;
    // How many frames and waveform samples this pixel covers (derivatives before any branch).
    float footFrame = fwidth(frame);
    float footFrequency = fwidth(frequency);
    float edge = smoothstep(0.0, 0.03, across) * (1.0 - smoothstep(0.97, 1.0, across));
    edge *= smoothstep(0.0, 0.035, ground) * (1.0 - step(groundEnd, below));
    if (edge <= 0.0) {
      gl_FragColor = vec4(0.0);
      return;
    }
    // Only every few frames forms a line, a few rows tall, that keeps its waveform all the way to the
    // foreground. With every frame a row one row apart, each pixel showed a different waveform with every
    // sample and the band blinked; a line now glides a fraction of its height per frame.
    float lines = max(historyLines, 1.0);
    // Near the horizon one pixel covers many lines; average the visibility over them instead of picking one.
    int taps = int(clamp(ceil(footFrame / lines), 1.0, 8.0));
    int columns = int(clamp(ceil(footFrequency * max(sampleDataSize.x - 1.0, 1.0)), 1.0, 2.0));
    float reveal = 0.0;
    for (int j = 0; j < 8; j++) {
      if (j >= taps) break;
      float line = floor((frame + footFrame * ((float(j) + 0.5) / float(taps) - 0.5)) / lines) * lines;
      float age = motionStrength > 0.5 ? (historyShown + historyLag - line) / rows : 0.0;
      for (int i = 0; i < 2; i++) {
        if (i >= columns) break;
        float f = frequency + footFrequency * ((float(i) + 0.5) / float(columns) - 0.5);
        reveal += revealAt(f, age, across);
      }
    }
    reveal /= float(taps * columns);
    gl_FragColor = vec4(vec3(0.58), clamp(reveal * edge, 0.0, 1.0));
  }
`;
