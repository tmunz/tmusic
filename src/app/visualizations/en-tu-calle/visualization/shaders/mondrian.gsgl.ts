export const fragmentShader = `
  precision highp float;
  varying vec2 vUv;

  // For each cell: the color of the streets, the color of what is drawn over them, whether the line is taking that
  // away (1) or drawing it (0.5), and in the column of the line the color of the streets a round ago.
  uniform sampler2D cells;
  uniform vec2 grid;
  // where the line is at which the music writes, in cells from the left
  uniform float head;
  uniform vec3 colors[6];

  void main() {
    vec2 position = vec2(vUv.x, 1.0 - vUv.y) * grid;
    vec4 cell = texture2D(cells, (floor(position) + 0.5) / grid);
    // in its column the line has written what is left of it; right of it is what was there a round ago
    bool atLine = floor(position.x) == floor(head);
    bool written = position.x < head;
    int street = int((atLine && !written ? cell.a : cell.r) * 255.0 + 0.5);
    int drawn = int(cell.g * 255.0 + 0.5);
    bool going = cell.b > 0.75;
    bool coming = cell.b > 0.25 && !going;
    bool hidden = atLine && (written ? going : coming);
    int color = drawn > 0 && !hidden ? drawn : street;

    gl_FragColor = vec4(colors[color], 1.0);
  }
`;
