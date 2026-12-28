import { typicalLevel } from '../../../sampleProvider/loudness';
import { Hits, HEARD, Part } from '../../../sampleProvider/hits';
import { Pose, REST } from './players';

/** The pitches along the height of the wall. */
export const PITCHES = 7;
const LOWEST = 45;
const HIGHEST = 10500;
/** How far bricks are pushed out of the wall at most, in studs. */
export const DEEPEST = 2;
/** Samples after which a hand is back up, and for which the mouth stays open at least. */
const LIFT = 15;
const OPEN = 8;

const ease = (t: number) => t * t * (3 - 2 * t);

/** The band plays what it hears. It is filmed in stop motion: a new picture for every hit and every column. */
export class Band {
  pose: Pose = { ...REST };
  /** The columns of the wall, the newest first: how far out each pitch is, in studs. */
  columns: Uint8Array[] = [];
  /** Number of the picture. */
  picture = 0;
  private hits = new Hits();
  private heard = 0;
  private since: Record<Part, number> = { kick: 99, snare: 99, cymbal: 99, guitar: 99 };
  private strength: Record<Part, number> = { kick: 0, snare: 0, cymbal: 0, guitar: 0 };
  private usual?: Float32Array;
  private strum = 1;
  private side = 1;
  private sung = OPEN;
  private voice = 0.12;
  private lean = { drummer: 0, guitarist: 0 };

  /** Takes in the next sample; `perColumn` samples make a column of the wall, which has so many `columns`. */
  hear(sample: Float32Array, perColumn: number, columns: number, sensitivity: number = 1) {
    const hits = this.hits.hear(sample, sensitivity);
    const depths = this.depths(sample, sensitivity);
    const next = this.heard++ % Math.max(1, perColumn) === 0;
    if (next) this.columns = [depths, ...this.columns.slice(0, columns - 1)];
    else this.columns[0].forEach((depth, i) => (this.columns[0][i] = Math.max(depth, depths[i])));
    Object.values(Part).forEach(part => {
      this.since[part]++;
      const strength = hits[part];
      if (strength === undefined) return;
      this.since[part] = 0;
      this.strength[part] = strength;
    });
    const silent = this.sung >= OPEN;
    this.sing(sample);
    this.play(sample, hits);
    if (next || silent !== this.sung >= OPEN || Object.keys(hits).length > 0) this.picture++;
  }

  /** How far out the wall is, in studs, so many columns from the middle. */
  depth(column: number, pitch: number, columns: number): number {
    return Math.round((this.columns[column]?.[pitch] ?? 0) * Math.min(1, (3 * (columns - column)) / columns));
  }

  /** Puts everything a step closer to rest; false when it is there already. */
  rest(): boolean {
    const moving = this.columns.some(column => column.some(depth => depth > 0)) || this.pose !== REST;
    this.columns.forEach(column => column.forEach((depth, i) => (column[i] = Math.max(0, depth - 1))));
    this.pose = REST;
    if (moving) this.picture++;
    return moving;
  }

  private play(sample: Float32Array, hits: Partial<Record<Part, number>>) {
    const down = (part: Part) => 1 - ease(Math.min(1, this.since[part] / LIFT));
    const { pose } = this;
    if (hits.kick !== undefined || hits.snare !== undefined) {
      this.side = -this.side;
      this.lean = { drummer: this.side * 0.8, guitarist: hits.kick === undefined ? this.lean.guitarist : -this.side };
    }
    if (hits.guitar !== undefined || hits.snare !== undefined || hits.kick !== undefined) this.strum = -this.strum;
    this.pose = {
      snare: down(Part.SNARE),
      cymbal: down(Part.CYMBAL),
      turn: pose.turn + (hits.kick === undefined ? 0 : 1 / 12),
      kick: down(Part.KICK) > 0.4 ? this.strength.kick : 0,
      strum: this.strum,
      fret: Object.keys(hits).length > 0 ? neckOf(sample) : pose.fret,
      drummerLean: this.lean.drummer,
      guitaristLean: this.lean.guitarist,
      mouth: this.sung < OPEN ? 1 : 0,
    };
  }

  /** The mouth opens for a tone that stands out more than usual. */
  private sing(sample: Float32Array) {
    let out = 0;
    for (let band = bandOf(380, sample.length); band < bandOf(2600, sample.length); band++) {
      if (sample[band] < sample[band - 1] || sample[band] < sample[band + 1]) continue;
      let around = 0;
      for (let away = 2; away < 10; away++) around += sample[band - away] + sample[band + away];
      out = Math.max(out, sample[band] - around / 16);
    }
    this.sung = out > Math.max(0.1, this.voice * 1.3) ? 0 : this.sung + 1;
    this.voice += (out - this.voice) * 0.01;
  }

  private depths(sample: Float32Array, sensitivity: number): Uint8Array {
    this.usual ??= new Float32Array(PITCHES).fill(0.5);
    const { usual } = this;
    return Uint8Array.from({ length: PITCHES }, (_, i) => {
      const from = bandAt(i / PITCHES, sample.length);
      const to = bandAt((i + 1) / PITCHES, sample.length);
      let level = 0;
      for (let band = Math.floor(from); band < Math.max(to, Math.floor(from) + 1); band++) {
        level = Math.max(level, sample[band] ?? 0);
      }
      const loud = level - typicalLevel(0.12 + (0.5 * i) / PITCHES);
      const more = level - usual[i];
      usual[i] += (level - usual[i]) * 0.02;
      if (level < 0.2) return 0;
      return Math.min(DEEPEST, Math.max(0, Math.round((loud * 2 + more * 14) * sensitivity - 1)));
    });
  }
}

const bandOf = (frequency: number, bands: number) => Math.round((frequency / HEARD.to) * bands);
const bandAt = (place: number, bands: number) => ((LOWEST * (HIGHEST / LOWEST) ** place) / HEARD.to) * bands;

/** Where on the neck the loudest note of the guitar is played: 0 the highest, 1 the lowest. */
const neckOf = (sample: Float32Array): number => {
  const [from, to] = [bandOf(110, sample.length), bandOf(900, sample.length)];
  let loudest = from;
  for (let band = from; band < to; band++) if (sample[band] > sample[loudest]) loudest = band;
  return 1 - Math.log((loudest + 0.5) / from) / Math.log(to / from);
};
