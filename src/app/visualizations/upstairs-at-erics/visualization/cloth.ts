/** The dummies' clothes as cloth: an even net of particles for each piece, which gravity pulls down, threads hold together,
 * the body carries along, and nothing gets through. Positions are in metres in the room, y up. */

/** One end of a limb: a ball on a bone, where the model has it. */
export interface Ball {
  bone: number;
  at: [number, number, number];
  radius: number;
}
/** What the cloth goes around. Some of it belongs to the other half of the body, and only counts once that is joined. */
interface Body {
  joined?: boolean;
}
/** A limb or a part of it: all between two balls. */
export interface Limb extends Body {
  ends: [Ball, Ball];
  /** outside of the piece, as an arm of a vest, and not in it */
  outside?: boolean;
}

/** A trunk about an upright axis: its radii on rings from its lowest to its highest, each ring once around from x to z. */
export interface Trunk extends Body {
  bone: number;
  axis: [number, number];
  from: number;
  to: number;
  rings: number[][];
}

/** Something in the room: from where to where in x, y and z. */
export type Box = [[number, number], [number, number], [number, number]];

/** A piece of clothing as the model has it. */
export interface Garment {
  /** three numbers per particle */
  rest: Float32Array;
  /** the same when it is gathered up, for a body without its other half that stands on something */
  gathered?: Float32Array;
  triangles: ArrayLike<number>;
  /** four bones per particle that carry it along, and how much each of them does */
  bones: ArrayLike<number>;
  weights: ArrayLike<number>;
  /** two numbers per particle: how far it may get from where the bones carry it, and how far of that towards the body */
  free: ArrayLike<number>;
  limbs: Limb[];
  trunks: Trunk[];
  /** how much it resists a fold, from 0 to 1 */
  stiffness: number;
  /** How heavy it is: light cloth swings on when the body stops, heavy one goes along with it and stops with it. It loses
   * what it moves other than the body does that many times a second. */
  weight?: number;
}

export interface Cloth {
  garment: Garment;
  /** where the particles are, and the ways the cloth faces there */
  at: Float32Array;
  normals: Float32Array;
  /** where they were before the last small step, and how long that was, in seconds */
  before: Float32Array;
  stepped: number;
  /** where the bones carry them, and which way is out, now and before the last picture */
  carried: Float32Array;
  carriedBefore: Float32Array;
  outwards: Float32Array;
  restNormals: Float32Array;
  moves: Float32Array;
  movesBefore: Float32Array;
  /** pairs of particles with a thread between them, its length, and how firm it is when pulled and when pushed */
  pairs: Uint16Array;
  lengths: Float32Array;
  /** the lengths let down and gathered up, and how much of the latter they are now */
  long: Float32Array;
  short: Float32Array;
  gathered: number;
  pulled: Float32Array;
  pushed: Float32Array;
  /** the particles near each limb */
  near: Uint16Array[];
  nearby: Int32Array;
  started: boolean;
  asleep: boolean;
  /** for how long the body has not moved, in seconds */
  still: number;
}

/** Small steps are what keeps threads from stretching: that many seconds each, but not more than MOST of them a picture. */
const STEP = 1 / 300;
const MOST = 8;
const LONGEST = 0.04;
const GRAVITY = 9.81;
/** how much of its speed cloth loses to the air in a second: flat against it, and edgewise */
const AIR = { flat: 9, along: 1.6 };
/** how much of a push along itself a thread withstands: cloth crumples */
const CRUMPLES = 0.35;
/** The least there is left of its length, or of the way across a fold: shorter than that it gets as firm as when pulled, as
 * cloth does not fold back onto itself. */
const SHORTEST = 0.7;
/** how close the cloth gets to what is under it: half of its folds have to fit in between */
const GAP = 0.007;
/** A trunk ends rounded, over that way: at an edge the cloth would not know which side to rest on. */
const ROUND = 0.05;
/** how much of its way over a body or a table the cloth is held back by */
const GRIP = { body: 0.12, table: 0.25 };
/** slower than that (metres a small step) it lies still */
const STILL = 1.5e-5;
/** Around a body that does not move it swings out for that many seconds, the last of its way as in something thick. */
const SWINGS = 2.5;
const THICK = 12;
/** when the bones carry the cloth further than that in one picture, it is put there instead */
const JUMP = 0.4;
/** how far cloth that is kept close gets from where the bones carry it */
const CLOSE = 0.02;
/** What faces forward more than that comes down on the lap, while the rest goes over the hips: it is not kept close, and
 * the legs hold it up before the halves are joined. */
const LAP = 0.4;
/** how high above a table the cloth on it is crumpled, before it settles */
const CRUMPLED = 0.12;
/** What it is pushed out of a body by, more than that at once, does not make it any faster; nor does anything else make it
 * faster than FASTEST, in metres a second. */
const SUDDEN = 0.01;
const FASTEST = 7;

const normalsOf = (at: Float32Array, triangles: ArrayLike<number>, normals: Float32Array) => {
  normals.fill(0);
  for (let i = 0; i < triangles.length; i += 3) {
    const a = 3 * triangles[i];
    const b = 3 * triangles[i + 1];
    const c = 3 * triangles[i + 2];
    const ux = at[b] - at[a];
    const uy = at[b + 1] - at[a + 1];
    const uz = at[b + 2] - at[a + 2];
    const vx = at[c] - at[a];
    const vy = at[c + 1] - at[a + 1];
    const vz = at[c + 2] - at[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    normals[a] += x;
    normals[a + 1] += y;
    normals[a + 2] += z;
    normals[b] += x;
    normals[b + 1] += y;
    normals[b + 2] += z;
    normals[c] += x;
    normals[c + 1] += y;
    normals[c + 2] += z;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.sqrt(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2) || 1;
    normals[i] /= length;
    normals[i + 1] /= length;
    normals[i + 2] /= length;
  }
};

/** Threads along the edges of the triangles, and across each edge between the two corners opposite to it, against folds. */
const threadsOf = ({ rest, gathered = rest, triangles, stiffness }: Garment) => {
  const count = rest.length / 3;
  const opposite = new Map<number, number[]>();
  for (let i = 0; i < triangles.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[i + k];
      const b = triangles[i + ((k + 1) % 3)];
      const edge = Math.min(a, b) * count + Math.max(a, b);
      const corners = opposite.get(edge) ?? [];
      corners.push(triangles[i + ((k + 2) % 3)]);
      opposite.set(edge, corners);
    }
  }
  const edges = [...opposite.keys()].map(edge => [Math.floor(edge / count), edge % count]);
  const across = [...opposite.values()].filter(({ length }) => length === 2);
  const all = [...edges, ...across];
  const lengthsIn = (at: Float32Array) =>
    Float32Array.from(all, ([a, b]) =>
      Math.hypot(at[3 * a] - at[3 * b], at[3 * a + 1] - at[3 * b + 1], at[3 * a + 2] - at[3 * b + 2])
    );
  const long = lengthsIn(rest);
  return {
    pairs: Uint16Array.from(all.flat()),
    lengths: long.slice(),
    long,
    short: lengthsIn(gathered),
    gathered: 0,
    pulled: Float32Array.from(all, (_, i) => (i < edges.length ? 0.5 : 0.25 * stiffness)),
    pushed: Float32Array.from(all, (_, i) => (i < edges.length ? 0.5 * CRUMPLES : 0.5 * stiffness)),
  };
};

export const createCloth = (garment: Garment): Cloth => {
  const size = garment.rest.length;
  const restNormals = new Float32Array(size);
  normalsOf(garment.rest, garment.triangles, restNormals);
  return {
    garment,
    ...threadsOf(garment),
    at: garment.rest.slice(),
    normals: restNormals.slice(),
    before: garment.rest.slice(),
    stepped: STEP,
    carried: garment.rest.slice(),
    carriedBefore: garment.rest.slice(),
    outwards: restNormals.slice(),
    restNormals,
    moves: new Float32Array(0),
    movesBefore: new Float32Array(0),
    near: garment.limbs.map(() => new Uint16Array(size / 3)),
    nearby: new Int32Array(garment.limbs.length),
    started: false,
    asleep: false,
    still: 0,
  };
};

/** Where the bones carry all particles, and which way is out there. */
const carry = ({ garment, carried, outwards, restNormals, moves }: Cloth) => {
  const { rest, bones, weights } = garment;
  for (let i = 0, k = 0; i < rest.length; i += 3, k += 4) {
    for (let row = 0; row < 3; row++) {
      let to = 0;
      let out = 0;
      for (let j = k; j < k + 4; j++) {
        if (weights[j] === 0) continue;
        const m = 12 * bones[j] + 4 * row;
        const x = moves[m];
        const y = moves[m + 1];
        const z = moves[m + 2];
        to += weights[j] * (x * rest[i] + y * rest[i + 1] + z * rest[i + 2] + moves[m + 3]);
        out += weights[j] * (x * restNormals[i] + y * restNormals[i + 1] + z * restNormals[i + 2]);
      }
      carried[i + row] = to;
      outwards[i + row] = out;
    }
  }
};

/** Crumples what would hang through a table so that it lies on it. */
const lay = (at: Float32Array, [[left, right], [, top], [back, front]]: Box) => {
  let lowest = Infinity;
  for (let i = 1; i < at.length; i += 3) lowest = Math.min(lowest, at[i]);
  const table = top + GAP;
  if (lowest >= table) return;
  const less = CRUMPLED / (CRUMPLED + table - lowest);
  for (let i = 0; i < at.length; i += 3) {
    if (at[i] < left || at[i] > right || at[i + 2] < back || at[i + 2] > front) continue;
    if (at[i + 1] < table + CRUMPLED) at[i + 1] = table + (at[i + 1] - lowest) * less;
  }
};

const ends = new Float32Array(16);
/** where the two balls of a limb are at a moment between two pictures (0 to 1) */
const reach = (limb: Limb, from: Float32Array, to: Float32Array, moment: number, offset: number) => {
  for (let end = 0; end < 2; end++) {
    const { bone, at } = limb.ends[end];
    for (let row = 0; row < 3; row++) {
      const m = 12 * bone + 4 * row;
      const a = from[m] * at[0] + from[m + 1] * at[1] + from[m + 2] * at[2] + from[m + 3];
      const b = to[m] * at[0] + to[m + 1] * at[1] + to[m + 2] * at[2] + to[m + 3];
      ends[offset + 3 * end + row] = a + (b - a) * moment;
    }
  }
};

/** Which particles a limb may touch until the next picture. */
const look = (cloth: Cloth, joined: boolean) => {
  const { garment, at, near, nearby, moves, movesBefore, restNormals } = cloth;
  garment.limbs.forEach((limb, l) => {
    const onlyLap = limb.joined && !joined;
    reach(limb, movesBefore, moves, 0, 0);
    reach(limb, movesBefore, moves, 1, 6);
    const margin =
      0.05 +
      Math.max(limb.ends[0].radius, limb.ends[1].radius) +
      Math.max(
        Math.hypot(ends[6] - ends[0], ends[7] - ends[1], ends[8] - ends[2]),
        Math.hypot(ends[9] - ends[3], ends[10] - ends[4], ends[11] - ends[5])
      );
    const [ax, ay, az] = [ends[6], ends[7], ends[8]];
    const [bx, by, bz] = [ends[9] - ax, ends[10] - ay, ends[11] - az];
    const square = bx * bx + by * by + bz * bz || 1;
    let count = 0;
    for (let i = 0; i < at.length; i += 3) {
      if (onlyLap && restNormals[i + 2] < LAP) continue;
      const x = at[i] - ax;
      const y = at[i + 1] - ay;
      const z = at[i + 2] - az;
      const t = Math.min(1, Math.max(0, (x * bx + y * by + z * bz) / square));
      if ((x - t * bx) ** 2 + (y - t * by) ** 2 + (z - t * bz) ** 2 < margin * margin) near[l][count++] = i / 3;
    }
    nearby[l] = count;
  });
};

const pull = ({ at, pairs, lengths, pulled, pushed }: Cloth) => {
  for (let i = 0, p = 0; i < lengths.length; i++, p += 2) {
    const a = 3 * pairs[p];
    const b = 3 * pairs[p + 1];
    const x = at[b] - at[a];
    const y = at[b + 1] - at[a + 1];
    const z = at[b + 2] - at[a + 2];
    const length = Math.sqrt(x * x + y * y + z * z);
    const change = length - lengths[i];
    const by =
      (change > 0 ? pulled[i] * change : pushed[i] * change + Math.min(0, 0.4 * (length - SHORTEST * lengths[i]))) /
      (length + 1e-9);
    at[a] += by * x;
    at[a + 1] += by * y;
    at[a + 2] += by * z;
    at[b] -= by * x;
    at[b + 1] -= by * y;
    at[b + 2] -= by * z;
  }
};

/** Keeps the particles within reach of where the bones carry them, and out of what is right under them. */
const hold = ({ garment, at, carried, carriedBefore, outwards, restNormals }: Cloth, moment: number, close: number) => {
  const { free } = garment;
  const most = close > 0 ? CLOSE / close : Infinity;
  for (let i = 0, k = 0; i < at.length; i += 3, k += 2) {
    const cx = carriedBefore[i] + (carried[i] - carriedBefore[i]) * moment;
    const cy = carriedBefore[i + 1] + (carried[i + 1] - carriedBefore[i + 1]) * moment;
    const cz = carriedBefore[i + 2] + (carried[i + 2] - carriedBefore[i + 2]) * moment;
    let x = at[i] - cx;
    let y = at[i + 1] - cy;
    let z = at[i + 2] - cz;
    const inwards = -(x * outwards[i] + y * outwards[i + 1] + z * outwards[i + 2]) - free[k + 1];
    if (inwards > 0) {
      x += inwards * outwards[i];
      y += inwards * outwards[i + 1];
      z += inwards * outwards[i + 2];
    }
    const away = Math.sqrt(x * x + y * y + z * z);
    const reach = restNormals[i + 2] < LAP ? Math.min(free[k], most) : free[k];
    const back = away > reach ? reach / away : 1;
    if (inwards <= 0 && back === 1) continue;
    at[i] = cx + back * x;
    at[i + 1] = cy + back * y;
    at[i + 2] = cz + back * z;
  }
};

/** Pushes a particle out along a direction, and lets what it lies on take it along a little. */
const push = (
  { at, before }: Cloth,
  i: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  grip: number,
  mx: number,
  my: number,
  mz: number
) => {
  at[i] += depth * x;
  at[i + 1] += depth * y;
  at[i + 2] += depth * z;
  if (depth > SUDDEN) {
    before[i] += (depth - SUDDEN) * x;
    before[i + 1] += (depth - SUDDEN) * y;
    before[i + 2] += (depth - SUDDEN) * z;
  }
  const dx = at[i] - before[i] - mx;
  const dy = at[i + 1] - before[i + 1] - my;
  const dz = at[i + 2] - before[i + 2] - mz;
  const off = dx * x + dy * y + dz * z;
  at[i] -= grip * (dx - off * x);
  at[i + 1] -= grip * (dy - off * y);
  at[i + 2] -= grip * (dz - off * z);
};

const aroundLimbs = (cloth: Cloth, moment: number, part: number) => {
  const { garment, at, outwards, near, nearby, moves, movesBefore } = cloth;
  for (let l = 0; l < garment.limbs.length; l++) {
    if (nearby[l] === 0) continue;
    const limb = garment.limbs[l];
    reach(limb, movesBefore, moves, moment, 0);
    reach(limb, movesBefore, moves, moment - part, 6);
    const [ax, ay, az] = ends;
    const bx = ends[3] - ax;
    const by = ends[4] - ay;
    const bz = ends[5] - az;
    const square = bx * bx + by * by + bz * bz || 1;
    const ra = limb.ends[0].radius + GAP;
    const rb = limb.ends[1].radius + GAP;
    for (let n = 0; n < nearby[l]; n++) {
      const i = 3 * near[l][n];
      let x = at[i] - ax;
      let y = at[i + 1] - ay;
      let z = at[i + 2] - az;
      const t = Math.min(1, Math.max(0, (x * bx + y * by + z * bz) / square));
      x -= t * bx;
      y -= t * by;
      z -= t * bz;
      const radius = ra + (rb - ra) * t;
      const distance = x * x + y * y + z * z;
      if (distance >= radius * radius) continue;
      const length = Math.sqrt(distance) || 1e-6;
      let depth = radius - length;
      x /= length;
      y /= length;
      z /= length;
      const beyond = limb.outside ? x * outwards[i] + y * outwards[i + 1] + z * outwards[i + 2] : 0;
      if (beyond > 0.25) {
        // the limb is on the wrong side of the cloth: across to the other one
        const [px, py, pz] = [x * length, y * length, z * length];
        const back = 2 * beyond;
        x = (x - back * outwards[i]) * radius - px;
        y = (y - back * outwards[i + 1]) * radius - py;
        z = (z - back * outwards[i + 2]) * radius - pz;
        depth = Math.sqrt(x * x + y * y + z * z) || 1e-6;
        x /= depth;
        y /= depth;
        z /= depth;
      }
      push(
        cloth,
        i,
        depth,
        x,
        y,
        z,
        GRIP.body,
        ends[0] - ends[6] + t * (ends[3] - ends[9] - ends[0] + ends[6]),
        ends[1] - ends[7] + t * (ends[4] - ends[10] - ends[1] + ends[7]),
        ends[2] - ends[8] + t * (ends[5] - ends[11] - ends[2] + ends[8])
      );
    }
  }
};

const now = new Float32Array(12);
const lately = new Float32Array(12);
const aroundTrunks = (cloth: Cloth, moment: number, part: number, joined: boolean) => {
  const { garment, at, moves, movesBefore } = cloth;
  garment.trunks.forEach(({ bone, axis, from, to, rings, joined: other }) => {
    if (other && !joined) return;
    for (let k = 0; k < 12; k++) {
      const a = movesBefore[12 * bone + k];
      const b = moves[12 * bone + k];
      now[k] = a + (b - a) * moment;
      lately[k] = a + (b - a) * (moment - part);
    }
    const count = rings[0].length;
    for (let i = 0; i < at.length; i += 3) {
      const x = at[i] - now[3];
      const y = at[i + 1] - now[7];
      const z = at[i + 2] - now[11];
      const up = now[1] * x + now[5] * y + now[9] * z;
      const past = Math.max(from - up, up - to, 0) / ROUND;
      if (past >= 1) continue;
      const px = now[0] * x + now[4] * y + now[8] * z - axis[0];
      const pz = now[2] * x + now[6] * y + now[10] * z - axis[1];
      const distance = Math.sqrt(px * px + pz * pz) || 1e-6;
      if (distance > 0.24) continue;
      const height = Math.min(1, Math.max(0, (up - from) / (to - from))) * (rings.length - 1);
      const around = ((Math.atan2(pz, px) / (2 * Math.PI) + 1) % 1) * count;
      const h = Math.min(rings.length - 2, Math.floor(height));
      const a = Math.floor(around) % count;
      const b = (a + 1) % count;
      const s = around - Math.floor(around);
      const low = rings[h][a] + (rings[h][b] - rings[h][a]) * s;
      const high = rings[h + 1][a] + (rings[h + 1][b] - rings[h + 1][a]) * s;
      const depth = (low + (high - low) * (height - h) + GAP) * Math.sqrt(1 - past * past) - distance;
      if (depth <= 0) continue;
      const ox = px / distance;
      const oz = pz / distance;
      // the same spot of the body a small step ago
      const qx = px + axis[0];
      const qz = pz + axis[1];
      push(
        cloth,
        i,
        depth,
        now[0] * ox + now[2] * oz,
        now[4] * ox + now[6] * oz,
        now[8] * ox + now[10] * oz,
        GRIP.body,
        (now[0] - lately[0]) * qx + (now[1] - lately[1]) * up + (now[2] - lately[2]) * qz + now[3] - lately[3],
        (now[4] - lately[4]) * qx + (now[5] - lately[5]) * up + (now[6] - lately[6]) * qz + now[7] - lately[7],
        (now[8] - lately[8]) * qx + (now[9] - lately[9]) * up + (now[10] - lately[10]) * qz + now[11] - lately[11]
      );
    }
  });
};

/** Out of a box by the shortest way, but never down. */
const outOf = (cloth: Cloth, [[left, right], [bottom, top], [back, front]]: Box) => {
  const { at } = cloth;
  for (let i = 0; i < at.length; i += 3) {
    const up = top + GAP - at[i + 1];
    if (up <= 0 || at[i + 1] < bottom) continue;
    const toLeft = at[i] - left + GAP;
    const toRight = right + GAP - at[i];
    const toFront = front + GAP - at[i + 2];
    if (toLeft <= 0 || toRight <= 0 || toFront <= 0 || at[i + 2] < back) continue;
    const least = Math.min(up, toLeft, toRight, toFront);
    if (least === up) push(cloth, i, up, 0, 1, 0, GRIP.table, 0, 0, 0);
    else if (least === toLeft) push(cloth, i, toLeft, -1, 0, 0, GRIP.table, 0, 0, 0);
    else if (least === toRight) push(cloth, i, toRight, 1, 0, 0, GRIP.table, 0, 0, 0);
    else push(cloth, i, toFront, 0, 0, 1, GRIP.table, 0, 0, 0);
  }
};

/** What there is around the body: things in the room, whether its two halves are one, and how much (0 to 1) the cloth is
 * gathered up, and kept close to where the bones carry it. */
export interface Surroundings {
  boxes: Box[];
  joined: boolean;
  gathered: number;
  close: number;
}

/** One small step at a moment between two pictures; returns the furthest way of a particle. */
const step = (
  cloth: Cloth,
  dt: number,
  moment: number,
  part: number,
  { boxes, joined, close }: Surroundings,
  damping: number
) => {
  const { at, before, normals, carried, carriedBefore } = cloth;
  // steps are not all as long as the last one
  const longer = dt / cloth.stepped;
  cloth.stepped = dt;
  const flat = longer * Math.exp(-AIR.flat * damping * dt);
  const along = longer * Math.exp(-AIR.along * damping * dt);
  const most = (FASTEST * dt) ** 2 / longer ** 2;
  const heavy = 1 - Math.exp(-(cloth.garment.weight ?? 0) * dt);
  let furthest = 0;
  for (let i = 0; i < at.length; i += 3) {
    let x = at[i] - before[i];
    let y = at[i + 1] - before[i + 1];
    let z = at[i + 2] - before[i + 2];
    const way = x * x + y * y + z * z;
    furthest = Math.max(furthest, way);
    if (way > most) {
      const less = Math.sqrt(most / way);
      x *= less;
      y *= less;
      z *= less;
    }
    const against = (x * normals[i] + y * normals[i + 1] + z * normals[i + 2]) * (flat - along);
    x = along * x + against * normals[i];
    y = along * y + against * normals[i + 1];
    z = along * z + against * normals[i + 2];
    if (heavy > 0) {
      x += heavy * (part * (carried[i] - carriedBefore[i]) - x);
      y += heavy * (part * (carried[i + 1] - carriedBefore[i + 1]) - y);
      z += heavy * (part * (carried[i + 2] - carriedBefore[i + 2]) - z);
    }
    before[i] = at[i];
    before[i + 1] = at[i + 1];
    before[i + 2] = at[i + 2];
    at[i] += x;
    at[i + 1] += y - GRAVITY * dt * dt;
    at[i + 2] += z;
  }
  pull(cloth);
  hold(cloth, moment, close);
  aroundLimbs(cloth, moment, part);
  aroundTrunks(cloth, moment, part, joined);
  for (let b = 0; b < boxes.length; b++) outOf(cloth, boxes[b]);
  return Math.sqrt(furthest);
};

/** Puts the cloth where the bones are now, and lets it settle. */
const start = (cloth: Cloth, surroundings: Surroundings) => {
  const { at, before, carried, carriedBefore, moves, movesBefore, garment } = cloth;
  carriedBefore.set(carried);
  movesBefore.set(moves);
  at.set(carried);
  if (garment.gathered) {
    // up along the body, whose bone carries all of it
    const m = 12 * garment.bones[0];
    for (let i = 0; i < at.length; i += 3) {
      const up = surroundings.gathered * (garment.gathered[i + 1] - garment.rest[i + 1]);
      for (let row = 0; row < 3; row++) at[i + row] += up * moves[m + 4 * row + 1];
    }
  }
  surroundings.boxes.forEach(box => lay(at, box));
  before.set(at);
  for (let i = 0; i < 150; i++) {
    if (i % 10 === 0) {
      normalsOf(at, garment.triangles, cloth.normals);
      look(cloth, surroundings.joined);
    }
    step(cloth, STEP, 1, 0, surroundings, i < 100 ? 6 : 2);
  }
  cloth.started = true;
};

/** Goes on by that many seconds, in which the bones have moved to where `moves` has them now (three rows of four numbers
 * for each, from where the model has it). Returns whether the cloth has moved at all. */
export const advanceCloth = (
  cloth: Cloth,
  moves: Float32Array,
  seconds: number,
  surroundings: Surroundings
): boolean => {
  if (seconds <= 0 && cloth.started) return false;
  const { joined, gathered } = surroundings;
  if (cloth.moves.length !== moves.length) {
    cloth.moves = moves.slice();
    cloth.movesBefore = moves.slice();
  }
  let carriedOn = false;
  for (let i = 0; i < moves.length; i++) if (moves[i] !== cloth.moves[i]) carriedOn = true;
  if (cloth.started && cloth.asleep && !carriedOn && gathered === cloth.gathered) return false;

  cloth.still = carriedOn || gathered !== cloth.gathered ? 0 : cloth.still + seconds;
  if (gathered !== cloth.gathered) {
    cloth.gathered = gathered;
    cloth.lengths.forEach((_, i) => (cloth.lengths[i] = cloth.long[i] + (cloth.short[i] - cloth.long[i]) * gathered));
  }
  [cloth.moves, cloth.movesBefore] = [cloth.movesBefore, cloth.moves];
  cloth.moves.set(moves);
  [cloth.carried, cloth.carriedBefore] = [cloth.carriedBefore, cloth.carried];
  carry(cloth);
  let jump = 0;
  for (let i = 0; i < cloth.carried.length; i += 3) {
    jump = Math.max(jump, Math.abs(cloth.carried[i] - cloth.carriedBefore[i]));
  }
  if (!cloth.started || jump > JUMP) {
    start(cloth, surroundings);
    carriedOn = true;
  }

  const time = Math.min(seconds, LONGEST);
  const steps = Math.min(MOST, Math.max(1, Math.round(time / STEP)));
  look(cloth, joined);
  const damping = 1 + THICK * Math.min(1, cloth.still / SWINGS) ** 2;
  let furthest = 0;
  for (let i = 1; i <= steps; i++) {
    furthest = Math.max(furthest, step(cloth, time / steps, i / steps, 1 / steps, surroundings, damping));
  }
  normalsOf(cloth.at, cloth.garment.triangles, cloth.normals);
  cloth.asleep = !carriedOn && (furthest < STILL || cloth.still > SWINGS);
  return true;
};
