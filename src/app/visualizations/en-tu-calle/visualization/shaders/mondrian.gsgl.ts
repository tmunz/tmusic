export const MAX_BOXES = 96;

export const fragmentShader = `
  precision highp float;
  varying vec2 vUv;

  uniform vec2 resolution;
  uniform vec4 boxes[${MAX_BOXES}];
  uniform vec3 colors[${MAX_BOXES}];
  uniform int count;

  void main() {
    vec2 position = vec2(vUv.x, 1.0 - vUv.y) * resolution;
    vec3 color = vec3(1.0);

    for (int i = 0; i < ${MAX_BOXES}; i++) {
      if (i >= count) {
        break;
      }
      vec4 box = boxes[i];
      if (position.x >= box.x && position.y >= box.y && position.x < box.z && position.y < box.w) {
        color = colors[i];
      }
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;
