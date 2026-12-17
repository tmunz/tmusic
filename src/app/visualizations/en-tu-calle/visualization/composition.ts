export const WHITE = 0;
export const BLUE = 1;
export const RED = 2;
export const YELLOW = 3;
export const LINE = 4;

export interface Tile {
  color: number;
  split?: Split;
}

/** A tile divided by lines that cross at a point, as a click does it in the Mondrian generator. */
export interface Split {
  /** where the lines cross, as shares of the tile */
  x: number;
  y: number;
  /** a vertical line: tiles left and right of it */
  columns: boolean;
  /** a horizontal line: tiles above and below it */
  rows: boolean;
  /** row by row */
  tiles: Tile[];
  /** how far the lines have grown out of the crossing: 0 to 1 */
  open: number;
  closing: boolean;
  born: number;
}

export interface Painting {
  root: Tile;
  /** without music, the composition of the cover is shown */
  resting: boolean;
  splits: number;
}

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** a place on the canvas, as shares of its width and its height */
export interface Place {
  x: number;
  y: number;
}

export interface Box extends Area {
  color: number;
}

// with more tiles than that, the oldest lines are taken back, as soon as they stand still
const MAX_TILES = 12;
// the smallest side of a new tile, as a share of the smaller side of the canvas
const MIN_SIZE = 0.09;
const CROSS = 0.6;
const DURATION = 0.4;
// the colors of the lows, the mids and the highs
const PART_COLORS = [BLUE, RED, YELLOW];

const columns = (x: number, tiles: Tile[], open: number): Tile => ({
  color: WHITE,
  split: { x, y: 0, columns: true, rows: false, tiles, open, closing: false, born: 0 },
});

const rows = (y: number, tiles: Tile[], open: number): Tile => ({
  color: WHITE,
  split: { x: 0, y, columns: false, rows: true, tiles, open, closing: false, born: 0 },
});

const cross = (x: number, y: number, tiles: Tile[], open: number): Tile => ({
  color: WHITE,
  split: { x, y, columns: true, rows: true, tiles, open, closing: false, born: 0 },
});

const tile = (color: number = WHITE): Tile => ({ color });

/** the composition of the cover of 'En tu calle' */
const cover = (open: number = 1): Tile =>
  columns(
    0.715,
    [
      cross(
        0.373,
        0.567,
        [
          rows(0.618, [tile(BLUE), tile()], open),
          columns(0.316, [tile(), rows(0.507, [tile(YELLOW), tile()], open)], open),
          columns(0.306, [rows(0.2, [tile(BLUE), tile(YELLOW)], open), tile()], open),
          tile(RED),
        ],
        open
      ),
      rows(0.2375, [tile(BLUE), tile()], open),
    ],
    open
  );

export const createPainting = (): Painting => ({ root: cover(), resting: true, splits: 0 });

const fold = (tile?: Tile): boolean => {
  if (!tile?.split) {
    return false;
  }
  tile.color = WHITE;
  tile.split.closing = true;
  return true;
};

const grow = (split: Split, area: Area) => {
  const grown = 1 - (1 - split.open) ** 3;
  const x = area.left + split.x * (area.right - area.left);
  const y = area.top + split.y * (area.bottom - area.top);
  return {
    x,
    y,
    left: x + (area.left - x) * grown,
    top: y + (area.top - y) * grown,
    right: x + (area.right - x) * grown,
    bottom: y + (area.bottom - y) * grown,
  };
};

const walk = (
  tile: Tile,
  area: Area,
  visit: (tile: Tile, area: Area, settled: boolean) => void,
  settled: boolean = true
) => {
  visit(tile, area, settled);
  const split = tile.split;
  if (!split) {
    return;
  }
  const { x, y, left, top, right, bottom } = grow(split, area);
  const xs = split.columns ? [left, x, right] : [left, right];
  const ys = split.rows ? [top, y, bottom] : [top, bottom];
  const settledInside = settled && split.open === 1 && !split.closing;
  split.tiles.forEach((child, i) => {
    const column = i % (xs.length - 1);
    const row = Math.floor(i / (xs.length - 1));
    walk(child, { left: xs[column], top: ys[row], right: xs[column + 1], bottom: ys[row + 1] }, visit, settledInside);
  });
};

/** What is to be painted, one over the other: the tiles, then the lines. */
export const draw = (root: Tile, width: number, height: number, lineWidth: number): Box[] => {
  const tiles: Box[] = [];
  const lines: Box[] = [];
  const half = lineWidth / 2;
  walk(root, { left: 0, top: 0, right: width, bottom: height }, (tile, area) => {
    const split = tile.split;
    if (!split || split.open < 1) {
      tiles.push({ ...area, color: tile.color });
    }
    if (split) {
      const { x, y, left, top, right, bottom } = grow(split, area);
      if (split.columns) {
        lines.push({ left: x - half, top, right: x + half, bottom, color: LINE });
      }
      if (split.rows) {
        lines.push({ left, top: y - half, right, bottom: y + half, color: LINE });
      }
    }
  });
  return [...tiles, ...lines];
};

export const countTiles = (tile: Tile): number =>
  !tile.split || tile.split.closing ? 1 : tile.split.tiles.reduce((sum, child) => sum + countTiles(child), 0);

const splitTile = (
  painting: Painting,
  width: number,
  height: number,
  color: number,
  random: () => number,
  place?: Place
): Split | undefined => {
  const smallest = MIN_SIZE * Math.min(width, height);
  const candidates: { tile: Tile; area: Area; width: number; height: number }[] = [];
  walk(painting.root, { left: 0, top: 0, right: width, bottom: height }, (tile, area, settled) => {
    const size = { width: area.right - area.left, height: area.bottom - area.top };
    if (!tile.split && settled && (size.width >= 2 * smallest || size.height >= 2 * smallest)) {
      candidates.push({ tile, area, ...size });
    }
  });
  if (candidates.length === 0) {
    return undefined;
  }

  // the tile at the place that is asked for, or the nearest one that can be split; without a place any tile
  const point = place && { x: place.x * width, y: place.y * height };
  const away = ({ area }: { area: Area }) =>
    point
      ? Math.hypot(
          Math.max(area.left - point.x, 0, point.x - area.right),
          Math.max(area.top - point.y, 0, point.y - area.bottom)
        )
      : 0;
  let pick = random() * candidates.reduce((sum, candidate) => sum + candidate.width * candidate.height, 0);
  const chosen = point
    ? candidates.reduce((nearest, candidate) => (away(candidate) < away(nearest) ? candidate : nearest))
    : (candidates.find(candidate => (pick -= candidate.width * candidate.height) < 0) ??
      candidates[candidates.length - 1]);

  const wide = chosen.width >= 2 * smallest;
  const high = chosen.height >= 2 * smallest;
  const both = wide && high && random() < CROSS;
  const vertical = both || (wide && (!high || random() < chosen.width / (chosen.width + chosen.height)));
  const horizontal = both || !vertical;
  // a line is drawn through the place, as near to it as the tiles stay large enough; a single line starts at an edge
  const lineAt = (size: number, cut: boolean, wanted?: number) => {
    if (wanted === undefined) {
      return cut ? (smallest + random() * (size - 2 * smallest)) / size : Math.round(random());
    }
    return cut
      ? Math.min(Math.max(wanted, smallest), size - smallest) / size
      : Math.round(Math.min(Math.max(wanted / size, 0), 1));
  };

  const x = lineAt(chosen.width, vertical, point && point.x - chosen.area.left);
  const y = lineAt(chosen.height, horizontal, point && point.y - chosen.area.top);
  const widths = vertical ? [x, 1 - x] : [1];
  const heights = horizontal ? [y, 1 - y] : [1];
  const tiles = heights.flatMap(() => widths.map(() => tile()));
  // the smaller a tile, the more likely it is the one with the color
  const shares = heights.flatMap(h => widths.map(w => 1 / Math.sqrt(w * h)));
  let colored = random() * shares.reduce((sum, share) => sum + share, 0);
  tiles[
    Math.max(
      0,
      shares.findIndex(share => (colored -= share) < 0)
    )
  ].color = color;
  chosen.tile.split = {
    x,
    y,
    columns: vertical,
    rows: horizontal,
    tiles,
    open: 0,
    closing: false,
    born: ++painting.splits,
  };
  return chosen.tile.split;
};

const closeOldest = (root: Tile, except: Split): boolean => {
  let oldest: Tile | undefined;
  let born = Infinity;
  walk(root, { left: 0, top: 0, right: 1, bottom: 1 }, (tile, _area, settled) => {
    const split = tile.split;
    // the outermost lines stay: without them the canvas would be empty
    const closable = tile !== root && split && split !== except && settled && split.open === 1 && !split.closing;
    if (closable && split.born < born && split.tiles.every(t => !t.split)) {
      oldest = tile;
      born = split.born;
    }
  });
  return fold(oldest);
};

/**
 * An onset of the music does what a click does in the Mondrian generator: it splits a tile. With a place, it is the
 * tile there, and the lines cross there. The music goes on with the painting that is there, the cover at first.
 */
export const click = (
  painting: Painting,
  width: number,
  height: number,
  onset: { part: number } & Partial<Place>,
  random: () => number = Math.random
) => {
  painting.resting = false;
  const place = onset.x !== undefined && onset.y !== undefined ? { x: onset.x, y: onset.y } : undefined;
  const split = splitTile(painting, width, height, PART_COLORS[onset.part] ?? RED, random, place);
  if (split) {
    while (countTiles(painting.root) > MAX_TILES && closeOldest(painting.root, split));
  }
};

/** Without music the painting folds up and the composition of the cover is drawn. */
export const rest = (painting: Painting) => {
  if (!painting.resting) {
    painting.resting = true;
    fold(painting.root);
  }
  if (!painting.root.split) {
    painting.root = cover(0);
  }
};

export const advance = (tile: Tile, seconds: number, steady: boolean = true) => {
  const split = tile.split;
  if (!split) {
    return;
  }
  const step = seconds / DURATION;
  if (split.closing) {
    split.open = Math.max(0, split.open - step);
    if (split.open === 0) {
      tile.split = undefined;
    }
    return;
  }
  if (steady) {
    split.open = Math.min(1, split.open + step);
  }
  split.tiles.forEach(child => advance(child, seconds, steady && split.open === 1));
};
