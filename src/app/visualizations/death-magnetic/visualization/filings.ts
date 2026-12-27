import { CENTER, GRAVE, Magnet } from './magnet';

/** What is stored per filing for drawing: place, angle, chance, and half its length and width. */
export const VALUES = 6;

const COUNT = 9000;
/** Filings closer than this are neighbours: they are magnets themselves, and pull and push each other. */
const NEAR = 25;
/** How fast a filing turns into the field, per sample, and the field at which it does so at half its speed. If it were
 * faster, it would turn too far each time and never come to rest. */
const TURN = 0.4;
const HALF = 0.09;
/** How strongly the neighbours of a filing turn it, compared with the field. */
const TOGETHER = 0.25;
/** Without a field a filing turns back to how it fell, a little slower. */
const FALLEN = 0.35;
/** How far the neighbours move a filing per sample (again not too far), the force that the paper's friction stops, and
 * how firmly it is held where it has fallen. */
const MOVE = 0.25;
const FRICTION = 0.05;
const HOLD = 0.012;
/** The distance at which the forces between two filings are 1. */
const CLOSE = 13;
/** How far out from the rim of the grave the filings crowd, as on the cover: closer together, longer and a little thicker. */
const CROWD = 70;

const random = (seed: number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** The way from the rim of the grave to a point, in pixels of the cover; below 0 inside. */
export const wayFromGrave = (x: number, y: number) => {
  // it gets narrower towards the foot
  const beside = Math.abs(x - CENTER.x) - GRAVE.x + 0.118 * Math.min(Math.max(y - 330, 0), 550) + 60;
  const above = Math.abs(y - CENTER.y) - GRAVE.y + 60;
  return Math.hypot(Math.max(beside, 0), Math.max(above, 0)) + Math.min(Math.max(beside, above), 0) - 60;
};

/** The part of the page in which filings are strewn, in pixels of the cover. */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PAGE: Area = { x: -390, y: -485, width: 1800, height: 2000 };

/** Iron filings strewn around the grave. Each one is a small needle that the field turns, while its neighbours, magnets
 * like itself, draw it into line with them and push it away from the next line. */
export class Filings {
  readonly count: number;
  readonly values: Float32Array;
  /** Where each filing has fallen, and at which angle. */
  private readonly homes: Float32Array;
  private readonly pairs: Uint16Array;
  private readonly forces: Float32Array;
  private readonly directions: Float32Array;
  /** How the neighbours of a filing lie: the sum of their directions, in double angles, as both ends count the same. */
  private readonly company: Float32Array;

  constructor(area: Area = PAGE, count: number = COUNT, seed: number = 8) {
    const chance = random(seed);
    const cells: number[][] = [];
    const cellOf = (x: number, y: number) => Math.floor((y + 1200) / NEAR) * 200 + Math.floor((x + 1200) / NEAR);
    const around = (x: number, y: number, visit: (filing: number) => boolean | void) => {
      const cell = cellOf(x, y);
      for (let row = -200; row <= 200; row += 200) {
        for (let k = cell + row - 1; k <= cell + row + 1; k++) if (cells[k]?.some(visit)) return true;
      }
      return false;
    };
    const { x: left, y: top, width, height } = area;
    const strewn: number[] = [];
    for (let tries = 0; tries < count * 60 && strewn.length < count * VALUES; tries++) {
      const x = left + chance() * width;
      const y = top + chance() * height;
      const way = wayFromGrave(x, y);
      if (way < -14 || chance() > Math.exp(-Math.max(way - 90, 0) / 150)) continue;
      const crowded = Math.exp(-Math.max(way, 0) / CROWD);
      const free = (6 - 2.5 * crowded + 0.01 * Math.max(way, 0)) ** 2;
      const isTaken = (at: number) => (strewn[at] - x) ** 2 + (strewn[at + 1] - y) ** 2 < free;
      if (around(x, y, isTaken)) continue;
      const small = 1 - 0.5 * Math.min(Math.max(way, 0) / 480, 1);
      (cells[cellOf(x, y)] ??= []).push(strewn.length);
      strewn.push(x, y, chance() * Math.PI, chance());
      strewn.push((5 + 9 * chance() ** 1.3) * small * (1 + 0.9 * crowded), (0.95 + 1.05 * chance()) * small * (1 + 0.35 * crowded));
    }
    this.values = Float32Array.from(strewn);
    this.count = strewn.length / VALUES;
    this.homes = new Float32Array(this.count * 3);
    this.forces = new Float32Array(this.count * 2);
    this.directions = new Float32Array(this.count * 3);
    this.company = new Float32Array(this.count * 2);
    const pairs: number[] = [];
    for (let i = 0; i < this.count; i++) {
      const x = strewn[i * VALUES];
      const y = strewn[i * VALUES + 1];
      this.homes.set([x, y, strewn[i * VALUES + 2]], i * 3);
      around(x, y, at => {
        if (at > i * VALUES && (strewn[at] - x) ** 2 + (strewn[at + 1] - y) ** 2 < NEAR * NEAR)
          pairs.push(i, at / VALUES);
      });
    }
    this.pairs = Uint16Array.from(pairs);
  }

  /** Lets some samples pass (at most one at a time). Returns how far the filings have turned on average. */
  step(magnet: Magnet, samples: number) {
    const { values, homes, pairs, forces, directions, company, count } = this;
    const field = { x: 0, y: 0 };
    let turned = 0;
    for (let i = 0; i < count; i++) {
      const at = i * VALUES;
      magnet.at(values[at], values[at + 1], field);
      const strength = Math.sqrt(field.x * field.x + field.y * field.y) + 1e-9;
      const fx = field.x / strength;
      const fy = field.y / strength;
      const cos = Math.cos(values[at + 2]);
      const sin = Math.sin(values[at + 2]);
      const along = cos * fx + sin * fy;
      const across = cos * fy - sin * fx;
      const magnetized = strength / (strength + HALF);
      // iron is magnetized by the field itself, so either end will do; no filing lies as loose as another
      let pull = magnetized * 2 * along * across;
      const u = company[2 * i];
      const v = company[2 * i + 1];
      const together = Math.sqrt(u * u + v * v);
      if (together > 0)
        pull += ((v * (cos * cos - sin * sin) - u * 2 * cos * sin) / together) * TOGETHER * Math.min(2 * magnetized, 1);
      pull += Math.sin(2 * (homes[3 * i + 2] - values[at + 2])) * (1 - magnetized) * (1 - magnet.strength) * FALLEN;
      const turn = pull * TURN * (0.5 + values[at + 3]) * samples;
      values[at + 2] += turn;
      turned += Math.abs(turn);
      const end = along < 0 ? -1 : 1;
      directions[3 * i] = cos * end;
      directions[3 * i + 1] = sin * end;
      directions[3 * i + 2] = magnetized;
      forces[2 * i] = 0;
      forces[2 * i + 1] = 0;
      company[2 * i] = 0;
      company[2 * i + 1] = 0;
    }
    for (let p = 0; p < pairs.length; p += 2) {
      const i = pairs[p];
      const j = pairs[p + 1];
      const dx = values[j * VALUES] - values[i * VALUES];
      const dy = values[j * VALUES + 1] - values[i * VALUES + 1];
      const squared = dx * dx + dy * dy + 4;
      if (squared > NEAR * NEAR) continue;
      const mx = directions[3 * i] + directions[3 * j];
      const my = directions[3 * i + 1] + directions[3 * j + 1];
      const distance = Math.sqrt(squared);
      const length = distance * (Math.sqrt(mx * mx + my * my) + 1e-6);
      const c = (dx * mx + dy * my) / length;
      const s = (dy * mx - dx * my) / length;
      const near = (CLOSE * CLOSE) / squared;
      const force = Math.min(near * near, 2.5) * directions[3 * i + 2] * directions[3 * j + 2];
      const iu = directions[3 * i] * directions[3 * i] - directions[3 * i + 1] * directions[3 * i + 1];
      const iv = 2 * directions[3 * i] * directions[3 * i + 1];
      const ju = directions[3 * j] * directions[3 * j] - directions[3 * j + 1] * directions[3 * j + 1];
      const jv = 2 * directions[3 * j] * directions[3 * j + 1];
      company[2 * i] += ju * near;
      company[2 * i + 1] += jv * near;
      company[2 * j] += iu * near;
      company[2 * j + 1] += iv * near;
      // two dipoles side by side push each other away, one behind the other they attract; they never overlap
      const reach = (values[i * VALUES + 4] + values[j * VALUES + 4]) * 0.95;
      const overlap = Math.max(reach * c * c + 4 * s * s - distance, 0) * 0.5;
      const radial = ((1 - 3 * c * c) * force + overlap) / distance;
      const sideways = (-2 * s * c * force) / distance;
      const px = dx * radial - dy * sideways;
      const py = dy * radial + dx * sideways;
      forces[2 * i] -= px;
      forces[2 * i + 1] -= py;
      forces[2 * j] += px;
      forces[2 * j + 1] += py;
    }
    for (let i = 0; i < count; i++) {
      const at = i * VALUES;
      const fx = forces[2 * i] - (values[at] - homes[3 * i]) * HOLD;
      const fy = forces[2 * i + 1] - (values[at + 1] - homes[3 * i + 1]) * HOLD;
      const force = Math.sqrt(fx * fx + fy * fy);
      if (force <= FRICTION) continue;
      const way = (Math.min(force - FRICTION, 2) / force) * MOVE * samples;
      values[at] += fx * way;
      values[at + 1] += fy * way;
    }
    return turned / count;
  }
}
