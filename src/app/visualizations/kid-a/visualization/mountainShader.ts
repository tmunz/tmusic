/**
 * The foreground ridge, per pixel. A camera approaches the terrain: the newest sound stands near the vanishing
 * point and older sound further out, enlarged by the perspective. At the centre the range turns away towards
 * the back and opens a gap. Each pixel finds the moment of the history below it, that moment's height, and the
 * painting at that place, hanging from that moment's summit.
 */
export const mountainShader = `
  precision highp float;

  varying vec2 vUv;
  uniform sampler2D levels;
  uniform float levelCount;
  uniform float pointsPerFrame;
  uniform float historyFrames;
  uniform float historyLag;
  uniform sampler2D painting;
  uniform vec2 paintingSize;
  uniform float paintingShift;
  uniform float windowSpan;
  uniform float ready;
  uniform float fade;
  uniform vec2 vanishingPoint;
  uniform vec2 resolution;

  // How much the nearest (oldest) terrain is enlarged, and how far beyond the view it reaches.
  const float MAGNIFY = 0.55;
  const float WIDEST = 1.0 / (1.0 - MAGNIFY) - 1.0;
  // The magnification at which the painted strokes keep their proportions: mid-distance.
  const float EVEN = 1.3;
  // Summit height above the horizon at the loudest level, in view heights at magnification 1.
  const float HEIGHT = 0.33;
  // Half the gap at the centre and the width over which the range turns away towards it, in the same units as
  // the distance from the centre. At the gap, 1 + TURN times as much terrain shares each pixel. Each half
  // fades out over the outer third of the gap, the middle third is clear.
  const float GAP = 0.03;
  const float BEND = 0.06;
  const float TURN = 2.0;

  float levelAt(float index, float row) {
    if (index < 0.0 || index > levelCount - 1.0) return 0.0;
    float lower = floor(index);
    float a = texture2D(levels, vec2((lower + 0.5) / levelCount, row)).r;
    float b = texture2D(levels, vec2((min(lower + 1.0, levelCount - 1.0) + 0.5) / levelCount, row)).r;
    return mix(a, b, index - lower);
  }

  // Coverage of the side of an edge where amount > 0, antialiased over one pixel.
  float inside(float amount) {
    return clamp(amount / max(length(vec2(dFdx(amount), dFdy(amount))), 0.0001) + 0.5, 0.0, 1.0);
  }

  void main() {
    vec2 pixel = vec2(vUv.x, 1.0 - vUv.y) * resolution;
    vec2 origin = vanishingPoint * resolution;
    float spread = resolution.x * 0.5 + resolution.y * 0.85;
    float outward = abs(pixel.x - origin.x) / spread;
    // From the gap outwards; negative where the range fades out into it. Near the gap the range turns away:
    // the terrain lies further back, more of it shares each pixel (turn), and it stands smaller, by the square
    // root of that, as perspective has it.
    float along = outward - GAP;
    float turn = TURN * exp(-along / BEND);
    float travelled = along + TURN * BEND * (1.0 - exp(-along / BEND));
    float magnification = 1.0 + travelled * WIDEST;
    float size = magnification / sqrt(1.0 + turn);
    // The history position under this pixel: 0 at the gap, 1 for the oldest frame. In the fade the painting
    // runs on and the ridge holds the newest level.
    float progress = (1.0 - 1.0 / magnification) / MAGNIFY;
    float row = pixel.x < origin.x ? 0.25 : 0.75;
    float level = levelAt((max(progress, 0.0) * historyFrames + historyLag) * pointsPerFrame, row);

    float foot = resolution.y * 1.04;
    float summit = origin.y - resolution.y * clamp(level, 0.0, 1.0) * HEIGHT * size;
    float skyline = foot - (foot - summit) * fade;
    float below = pixel.y - skyline;
    float coverage = inside(below) * smoothstep(GAP / 3.0, GAP, outward);

    // Screen pixels per painted pixel. Sideways the painting travels with the terrain, which spreads with the
    // square of its size. Upwards it grows like the summits' height, with the size itself: it hangs from each
    // summit and every stroke keeps its place on its mountain as the mountain approaches, the base right under
    // the top. Growing faster than the summits, the slopes seemed to tip over.
    float upward = spread * MAGNIFY / WIDEST / (paintingSize.x * windowSpan) * size * EVEN;
    vec2 place = vec2(paintingShift - progress * windowSpan, 1.0 - below / upward / paintingSize.y);
    vec4 paint = texture2D(painting, place);
    gl_FragColor = vec4(paint.rgb, coverage * ready * step(0.0001, fade));
  }
`;
