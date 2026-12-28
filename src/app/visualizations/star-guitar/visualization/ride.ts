import { Part } from '../../../sampleProvider/hits';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Hearing, Hit, Tone } from './hearing';

export enum Kind {
  TOWER = 'tower',
  MAST = 'mast',
  POST = 'post',
  CARRIAGE = 'carriage',
  WORKS = 'works',
  HOUSE = 'house',
  CHIMNEY = 'chimney',
  /** what tones build in a river: piers instead of houses and chimneys, a row of gates instead of carriages and works */
  PIER = 'pier',
  GATE = 'gate',
}

/** Something beside the track. Lengths are in metres. */
export interface Thing {
  kind: Kind;
  /** Which of the pieces of its kind it is: the same sound always gets the same one. */
  model: number;
  /** Its near end along the track, and its distance from the window. */
  x: number;
  distance: number;
  /** The height of a chimney or pier, for all others their size (1 is normal). */
  size: number;
  /** How long the tone of a chimney has sounded, in seconds: its smoke. */
  smoke: number;
}

/** What passes the window within a sample size: the metres that are in sight 30 m from the track. */
export const IN_SIGHT = 84;
/** The exposure of a video picture in seconds. */
const EXPOSURE = 1 / 100;
/** A carriage: the length of its ends and of one window (metres), and how many different windows there are. */
export const CARRIAGE = { end: 3.45, window: 2.27, windows: 6 };
/** The fewest windows of a carriage. */
const SHORTEST = 2;
/** The lengths of the parts of the works, which follow each other, and of a gate. */
const BAYS = { [Kind.WORKS]: [10.6, 12.6, 15.4], [Kind.GATE]: [6.4] };
/** How long a row may get before the next beat ends it, and the gap after the works. */
const LONG_ROW = 21;
const YARD = 12;
/** How far outside the window's edge things begin, so that they come in and are never suddenly there (metres). */
const OUTSIDE = 0.4;
/** Tones up to here build carriages, works and houses, all above are chimneys (Hz). */
const CARRIAGES_TO = 240;
const WORKS_TO = 520;
const HOUSES_TO = 1250;
const CHIMNEYS_TO = 3500;
const CHIMNEY_HEIGHT = { from: 20, to: 42 };
const PIER_HEIGHT = { from: 7, to: 13 };
/** Where the things of a kind stand, and how far they are apart at least. */
const LANES: Record<Kind, { distances: number[]; apart: number }> = {
  [Kind.MAST]: { distances: [7.4], apart: 3 },
  [Kind.POST]: { distances: [9.4], apart: 1.8 },
  [Kind.TOWER]: { distances: [26], apart: 4 },
  [Kind.CARRIAGE]: { distances: [31], apart: 0 },
  [Kind.WORKS]: { distances: [56, 68], apart: 0 },
  [Kind.HOUSE]: { distances: [84], apart: 13 },
  [Kind.CHIMNEY]: { distances: [112, 134], apart: 10 },
  [Kind.PIER]: { distances: [66, 96], apart: 15 },
  [Kind.GATE]: { distances: [118], apart: 0 },
};
/** How many rivers can be in sight. */
export const RIVERS = 4;
/** A tone that lasts longer (in samples) is there again on every beat. */
const DRONE = 50;
/** Tones fainter than this get no chimney. */
const FAINT = 0.36;
/** A river begins when tones have sounded without a bass drum for this many samples, and is at least this wide. */
const PAUSE = 130;
/** After as many samples without a tone the tones are over. */
const SILENCE = 60;
const RIVER = 45;
/** The bank of a river is this wide. */
export const BANK = 2;

type Rowed = Kind.CARRIAGE | Kind.WORKS | Kind.GATE;

/** What gets longer as long as a tone sounds. */
interface Row {
  kind: Rowed;
  lane: Lane;
  size: number;
  from: number;
  parts: number;
}

/** Its banks along the track, in metres. */
export interface River {
  from: number;
  to: number;
}

interface Lane {
  distance: number;
  free: number;
}

/** The landscape along the track, built from the music: what sounds enters the window at that moment. */
export class Ride {
  things: Thing[] = [];
  rivers: River[] = [];
  /** The metres the train goes while a picture is exposed, over which everything is smeared. */
  smear = 0;
  /** The metres the train has gone when the newest sample arrived, and the part of them that is shown. */
  private gone = 0;
  /** The metres it goes with every sample. */
  private step = IN_SIGHT / 180;
  private shown = 0;
  private received = 0;
  private hearing = new Hearing();
  private lanes = Object.fromEntries(
    Object.entries(LANES).map(([kind, { distances }]) => [
      kind,
      distances.map(distance => ({ distance, free: -Infinity })),
    ])
  ) as Record<Kind, Lane[]>;
  private rows = new Map<Tone, Row>();
  private chimneys = new Map<Tone, Thing>();
  private pause = 0;
  private silence = 0;
  private crossing = false;
  private started = false;

  /** `edge` is where the right edge of the window is, in metres along the track per metre away from it. */
  constructor(public edge: number = -0.23) {
    this.rest();
  }

  get travelled() {
    return this.shown;
  }

  update(provider: SampleProvider, edge: number, sensitivity: number = 1) {
    if (!this.started && provider.received > 0) {
      this.started = true;
      // when the music was there first, the landscape begins with what is still in the samples
      this.received = Math.max(provider.received - provider.sampleSize, 0);
    } else if (!this.started && edge !== this.edge) {
      this.edge = edge;
      this.rest();
    }
    this.edge = edge;
    const arrived = provider.received - this.received;
    this.received = provider.received;
    if (arrived > 0) {
      this.step = IN_SIGHT / provider.sampleSize;
      // more than one when the page was not drawn for a while
      const heard = Math.min(arrived, provider.sampleSize);
      this.gone += (arrived - heard) * this.step;
      for (let i = heard - 1; i >= 0; i--) {
        this.gone += this.step;
        const hits = this.hearing.hear(provider.get(i), sensitivity);
        this.build(hits, this.hearing.tones);
      }
      this.leaveBehind();
    }
    this.smear = IN_SIGHT * provider.rps * EXPOSURE;
    const lag = provider.received - provider.position();
    if (this.started) this.shown = this.gone - (lag * IN_SIGHT) / provider.sampleSize;
  }

  farToNear() {
    return [...this.things].sort((a, b) => b.distance - a.distance);
  }

  private leaveBehind() {
    this.things = this.things.filter(({ x, distance }) => this.gone - x < 60 + 7 * distance);
    this.rivers = this.rivers.filter(({ to }) => this.gone - to < 1100);
  }

  private build(hits: Hit[], tones: readonly Tone[]) {
    const struck = (part: Part) => hits.find(hit => hit.part === part);
    const [kick, snare, cymbal] = [struck(Part.KICK), struck(Part.SNARE), struck(Part.CYMBAL)];
    this.followRiver(!!kick, tones.length > 0);
    if (kick) {
      if (this.crossing) this.place(Kind.PIER, 1, PIER_HEIGHT.to);
      else this.place(Kind.TOWER, kick.sound, 0.6 + 0.14 * kick.strength);
    }
    if (snare) this.place(Kind.MAST, snare.sound);
    if (cymbal) this.place(Kind.POST, cymbal.sound);

    tones.forEach(tone => {
      const beat = tone.age > DRONE && !!kick;
      if (tone.frequency < WORKS_TO) this.buildRow(tone, !!kick);
      else if (tone.frequency < HOUSES_TO) {
        if (tone.age === FIRST || beat) {
          if (this.crossing) this.place(Kind.PIER, noteOf(tone), heightOf(tone, PIER_HEIGHT));
          else this.place(Kind.HOUSE, noteOf(tone) % 2);
        }
      } else if (tone.strength > FAINT && (tone.age === FIRST || (tone.age > DRONE && snare))) {
        if (this.crossing) this.place(Kind.PIER, noteOf(tone), heightOf(tone, PIER_HEIGHT));
        else {
          const chimney = this.place(Kind.CHIMNEY, noteOf(tone), heightOf(tone, CHIMNEY_HEIGHT));
          if (chimney) this.chimneys.set(tone, chimney);
        }
      }
      const chimney = this.chimneys.get(tone);
      if (chimney) chimney.smoke = Math.min(chimney.smoke + 1 / 60, 3);
    });
    this.rows.forEach((row, tone) => {
      if (tones.includes(tone)) return;
      this.endRow(row);
      this.rows.delete(tone);
    });
    this.chimneys.forEach((_, tone) => !tones.includes(tone) && this.chimneys.delete(tone));
  }

  /** Without the bass drum the train comes to a river; the next beat may bring it back to the land. */
  private followRiver(beat: boolean, sounding: boolean) {
    this.silence = sounding ? 0 : this.silence + 1;
    if (beat || this.silence > SILENCE) this.pause = 0;
    else if (sounding) this.pause++;
    const river = this.rivers[0];
    if (this.crossing && this.pause === 0 && this.gone - river.from >= RIVER) this.crossing = false;
    else if (!this.crossing && this.pause > PAUSE) {
      this.crossing = true;
      this.rivers = [{ from: this.gone, to: this.gone }, ...this.rivers.slice(0, RIVERS - 1)];
    }
    // the far bank is not in sight before the river has ended
    if (this.crossing) this.rivers[0].to = this.gone + 60;
    else if (river && river.to > this.gone + BANK) river.to = this.gone + BANK;
  }

  /** A row gets another part as long as its tone sounds; a long one ends on a beat, where the next begins. */
  private buildRow(tone: Tone, beat: boolean) {
    let row = this.rows.get(tone);
    if (row && (this.crossing !== (row.kind === Kind.GATE) || (beat && !this.crossing && lengthOf(row) >= LONG_ROW))) {
      this.endRow(row);
      this.rows.delete(tone);
      if (row.kind === Kind.WORKS) row.lane.free += YARD;
      row = this.crossing ? undefined : { ...row, from: row.lane.free, parts: 0 };
      if (row) this.rows.set(tone, row);
    }
    if (!row) {
      row = this.beginRow(tone);
      if (!row) return;
      this.rows.set(tone, row);
    }
    // so far beyond the edge that its end is still outside when the tone is over with the next sample
    while (row.lane.free <= this.entry(row.lane.distance) + this.step) this.lengthen(row);
  }

  private beginRow(tone: Tone): Row | undefined {
    const kinds: Rowed[] = tone.frequency < CARRIAGES_TO ? [Kind.CARRIAGE, Kind.WORKS] : [Kind.WORKS, Kind.CARRIAGE];
    for (const kind of this.crossing ? [Kind.GATE as const] : kinds) {
      // the next carriage is coupled to the end of the one before
      const ahead = kind === Kind.CARRIAGE ? CARRIAGE.end + SHORTEST * CARRIAGE.window : 0;
      const taken = [...this.rows.values()].map(row => row.lane);
      const lane = this.lanes[kind].find(one => !taken.includes(one) && one.free <= this.entry(one.distance) + ahead);
      if (lane) {
        const from = (lane.free = Math.max(lane.free, this.entry(lane.distance)));
        const size = kind === Kind.WORKS ? 0.9 + 0.25 * (((noteOf(tone) * 5) % 12) / 11) : 1;
        return { kind, lane, size, from, parts: 0 };
      }
    }
    return undefined;
  }

  private lengthen(row: Row) {
    const { kind, lane, size, parts } = row;
    const first = parts === 0;
    const model = kind !== Kind.CARRIAGE ? parts % BAYS[kind].length : first ? 0 : 1 + ((parts - 1) % CARRIAGE.windows);
    this.add(kind, model, lane.free, lane.distance, size);
    if (kind === Kind.CARRIAGE) lane.free += first ? CARRIAGE.end : CARRIAGE.window;
    else lane.free += BAYS[kind][model] * size;
    row.parts++;
  }

  /** Every carriage has an end, and a few windows before it. */
  private endRow(row: Row) {
    if (row.kind !== Kind.CARRIAGE) return;
    while (row.parts <= SHORTEST) this.lengthen(row);
    this.add(row.kind, CARRIAGE.windows + 1, row.lane.free, row.lane.distance, row.size);
    row.lane.free += CARRIAGE.end;
  }

  /** Puts something where things come in at the moment, unless its place is still taken. */
  private place(kind: Kind, model: number, size: number = 1): Thing | undefined {
    const lane = this.lanes[kind].find(({ distance, free }) => free <= this.entry(distance));
    if (!lane) return undefined;
    const x = this.entry(lane.distance);
    lane.free = x + LANES[kind].apart;
    return this.add(kind, model, x, lane.distance, size);
  }

  private add(kind: Kind, model: number, x: number, distance: number, size: number): Thing {
    const thing = { kind, model, x, distance, size, smoke: 0 };
    this.things.push(thing);
    return thing;
  }

  /** Where things come in at this distance. */
  private entry(distance: number) {
    return this.gone + this.edge * distance + OUTSIDE;
  }

  /** What stands there before the first sound: as if a few bars had already been played. */
  private rest() {
    this.things = [];
    Object.values(this.lanes)
      .flat()
      .forEach(lane => (lane.free = -Infinity));
    const chord = [174, 349].map(frequency => ({ frequency, strength: 1, age: 0 }));
    const melody = [1319, 2093, 1568, 2637, 1760, 3136, 1397, 2349];
    for (let i = 0; i < 2400; i++) {
      this.gone += this.step;
      const beat = i / 29.5;
      const on = (every: number, at = 0) =>
        Math.floor((beat - at) / every) !== Math.floor((beat - at - 1 / 29.5) / every);
      const hits: Hit[] = [];
      if (on(4) || on(4, 2)) hits.push({ part: Part.KICK, strength: 0.6, sound: 0 });
      if (on(2, 0.55)) hits.push({ part: Part.SNARE, strength: 0.6, sound: 0 });
      if (on(8, 3)) hits.push({ part: Part.KICK, strength: 0.5, sound: 1 });
      if (on(1, 0.5)) hits.push({ part: Part.CYMBAL, strength: 0.5, sound: 0 });
      const tones: Tone[] = chord.filter((_, k) => Math.floor(beat / 6) % 3 !== k);
      if (on(1)) {
        const frequency = melody[Math.floor(beat) % melody.length];
        tones.push({ frequency, strength: 1, age: FIRST });
        if (on(8, 5)) tones.push({ frequency: 700, strength: 1, age: FIRST });
      }
      this.build(hits, tones);
    }
    this.things.forEach(thing => {
      if (thing.kind === Kind.CHIMNEY) thing.smoke = 0.4 + 0.5 * ((Math.round(thing.size * 7) % 5) / 4);
    });
    this.rows.forEach(row => this.endRow(row));
    this.rows.clear();
    this.leaveBehind();
    this.shown = this.gone;
  }
}

/** The age at which the hearing first tells of a tone. */
const FIRST = 4;

const lengthOf = ({ lane, from }: Row) => lane.free - from;

/** The semitone of a tone, so that the same tone gets the same thing. */
const noteOf = ({ frequency }: Tone) => Math.round(12 * Math.log2(frequency / 55));

/** The higher the tone, the higher its chimney or pier. */
const heightOf = ({ frequency }: Tone, { from, to }: { from: number; to: number }) => {
  const place = Math.log2(frequency / HOUSES_TO) / Math.log2(CHIMNEYS_TO / HOUSES_TO);
  return from + (to - from) * Math.min(Math.max(place, 0), 1);
};
