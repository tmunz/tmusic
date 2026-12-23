export type Point = readonly [number, number];

// The original cover in its 640 × 640 coordinate space.
export const COVER_RIDGE: Point[] = [
  [0, 260],
  [12, 269],
  [33, 237],
  [51, 208],
  [69, 190],
  [89, 179],
  [110, 172],
  [127, 183],
  [145, 211],
  [160, 240],
  [175, 253],
  [190, 237],
  [204, 225],
  [213, 214],
  [221, 232],
  [239, 255],
  [253, 261],
  [270, 238],
  [279, 225],
  [287, 245],
  [304, 294],
  [317, 307],
  [331, 259],
  [340, 234],
  [349, 212],
  [356, 236],
  [370, 269],
  [385, 246],
  [402, 235],
  [422, 211],
  [434, 227],
  [447, 245],
  [464, 251],
  [480, 230],
  [494, 214],
  [507, 233],
  [519, 210],
  [530, 185],
  [543, 206],
  [554, 229],
  [570, 203],
  [581, 186],
  [590, 188],
  [605, 220],
  [622, 257],
  [640, 288],
];

export const COVER_RIDGE_PATH = `M${COVER_RIDGE.map(point => point.join(' ')).join(' ')}V640H0Z`;

export interface MountainMaterial {
  image: HTMLCanvasElement;
  /** The top of the original painted snow at each source column. */
  ridge: number[];
}

/** Read the generated cutout's own skyline instead of reusing the square cover's hand trace. */
export const panoramaRidge = ({ data, width, height }: ImageData): number[] =>
  Array.from({ length: width }, (_, x) => {
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3] > 220) return y;
    }
    return height - 1;
  });

export const createPanoramaMaterial = (source: HTMLImageElement): MountainMaterial => {
  const image = document.createElement('canvas');
  image.width = source.naturalWidth;
  image.height = source.naturalHeight;
  const context = image.getContext('2d');
  let ridge = new Array(image.width).fill(0);
  if (context) {
    context.drawImage(source, 0, 0);
    ridge = panoramaRidge(context.getImageData(0, 0, image.width, image.height));
  }
  return { image, ridge };
};

/** Exclude the red sky near the traced skyline and repair its remaining colour fringe with snow from below. */
export const removeMountainSkySpill = ({ data, width, height }: ImageData, ridge: number[]): void => {
  const isSky = (at: number) => {
    const red = data[at],
      green = data[at + 1],
      blue = data[at + 2];
    // Include the muted red/brown sky fringe, while retaining the snow's yellow paper tint.
    return (
      (red > green * 1.2 && red > blue * 1.3 && red - green > 10) ||
      (red - green > 3 + Math.max(0, green - blue) * 0.8 && red - blue > 5)
    );
  };
  for (let x = 0; x < width; x++) {
    const top = Math.ceil(ridge[x]);
    // The hand-traced outline misses small notches and sloping edges in the original painting.
    for (let y = top; y < Math.min(height, top + 48); y++) {
      const at = (y * width + x) * 4;
      // Only clear sky moves the outline; a faint warm tint can also occur in dark summit grain.
      if (data[at] > data[at + 1] * 1.2 && data[at] > data[at + 2] * 1.3 && data[at] - data[at + 1] > 10) {
        ridge[x] = y + 2;
      }
    }
    let red = 232,
      green = 233,
      blue = 223;
    for (let y = height - 1; y >= Math.max(0, top - 2); y--) {
      const at = (y * width + x) * 4;
      if (isSky(at)) {
        data[at] = red;
        data[at + 1] = green;
        data[at + 2] = blue;
      } else {
        [red, green, blue] = [data[at], data[at + 1], data[at + 2]];
      }
    }
  }
};

const polygon = (context: CanvasRenderingContext2D, points: Point[]): void => {
  context.beginPath();
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.closePath();
};

// These are graphic foreground cuts, rather than mountain detail. Continue nearby snowy slopes through them.
const GRAPHICS: Point[][] = [
  [
    [486, 466],
    [640, 511],
    [640, 529],
    [486, 493],
  ],
  [
    [0, 575],
    [116, 544],
    [108, 574],
    [0, 611],
  ],
  [
    [232, 640],
    [294, 543],
    [324, 543],
    [284, 640],
  ],
  [
    [326, 542],
    [393, 605],
    [373, 637],
    [353, 617],
    [356, 640],
    [325, 640],
  ],
  [
    [468, 544],
    [520, 544],
    [640, 625],
    [640, 640],
    [602, 640],
  ],
];

/** Retain the original grain and dark blue crags, without a colour threshold that posterizes the painting. */
export const createMountainMaterial = (source: HTMLImageElement): MountainMaterial => {
  let segment = 0;
  const ridge = Array.from({ length: 640 }, (_, x) => {
    while (segment < COVER_RIDGE.length - 2 && COVER_RIDGE[segment + 1][0] < x) segment++;
    const [left, right] = [COVER_RIDGE[segment], COVER_RIDGE[segment + 1]];
    const blend = (x - left[0]) / (right[0] - left[0]);
    return left[1] + (right[1] - left[1]) * blend;
  });
  const image = document.createElement('canvas');
  image.width = 640;
  image.height = 640;
  const context = image.getContext('2d');
  if (context) {
    context.drawImage(source, 0, 0, 640, 640);
    GRAPHICS.forEach(points => {
      context.save();
      context.beginPath();
      points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.closePath();
      context.clip();
      // Continue clean crags from above, repairing the upper cut before it can enter any lower patch.
      context.drawImage(image, 0, 0, 640, 480, 0, 160, 640, 480);
      context.restore();
    });
    const pixels = context.getImageData(0, 0, image.width, image.height);
    removeMountainSkySpill(pixels, ridge);
    context.putImageData(pixels, 0, 0);
    context.globalCompositeOperation = 'destination-in';
    polygon(context, [...ridge.map((y, x): Point => [x, y]), [640, ridge[639]], [640, 640], [0, 640]]);
    context.fill();
    context.globalCompositeOperation = 'source-over';
  }
  return { image, ridge };
};
