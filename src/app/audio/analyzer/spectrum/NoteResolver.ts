/**
 * Works out which piano keys are held from the spectra of several analysers of different length.
 *
 * A struck string sounds at its own pitch and at its overtones, and next to every peak of a spectrum there is
 * leakage. Showing "how much sound is there at the pitch of each key" therefore lights up the overtone keys
 * (in the bass they are louder than the note itself) and the keys next to the played one. Here instead:
 *
 * - only the peaks of the spectrum count, each for the key it is nearest to
 * - a long analyser is used for the bass, where keys are a few Hz apart, and shorter ones further up, which
 *   follow the music faster
 * - from the bass up, every note takes its overtones out of the picture; what a key has beyond that is a note
 * - a note keeps the overtones it had when it was struck. Whatever appears on one of them later was played.
 * - a key shows how loud its own note is, on a fixed scale: other notes do not move it
 * - a key does not jump to where it belongs but glides there
 *
 * What it cannot tell: notes struck together with a lower note of which they are an overtone (the octave or
 * the octave and a fifth above a bass note, say) mostly count as that overtone, because nothing in the sound
 * tells the two apart. Played one after the other they are both shown.
 *
 * This file has no imports, so that it can also be run outside the app against recordings. The numbers below
 * were set with single notes of a grand piano mixed into chords and short passages.
 */

/** keys of a piano, A0 (key 0) to C8 */
export const NOTE_KEYS = 88;

const REFERENCE_KEY = 48; // A4
const REFERENCE_FREQUENCY = 440;
const PARTIAL_KEYS = NOTE_KEYS + 24; // overtones are followed two octaves above the keyboard
const MAX_PARTIALS = 24;
/** semitones from a note to its partials: octave, octave and fifth, two octaves, ... */
const SERIES = Array.from({ length: MAX_PARTIALS }, (_, h) => Math.round(12 * Math.log2(h + 1)));
/** the 11th and 13th partial lie between two keys and can land on either: the other key they may be on */
const SERIES_BETWEEN = Array.from({ length: MAX_PARTIALS }, (_, h) => {
  const exact = 12 * Math.log2(h + 1);
  const nearest = Math.round(exact);
  return Math.abs(exact - nearest) > 0.4 ? nearest + Math.sign(exact - nearest) : nearest;
});

const FFT_SIZES = [32768, 16384, 8192, 4096, 2048];
/** an analyser takes over from the key at which a semitone is that many of its bins wide */
const BINS_PER_SEMITONE = 2;
/** below its own keys an analyser still tells that there is a partial, earlier than the longer one does */
const HINT_KEYS = 12;
const SEMITONE = 2 ** (1 / 12) - 1;

/** From this key (C4) up the fundamental is the strongest partial of a piano note; below it the overtones are. */
const MIDDLE_KEY = 39;
const UPPER_PARTIALS = 10;
/** up to this key (C2) a note has all MAX_PARTIALS, then fewer and fewer up to MIDDLE_KEY */
const DEEP_KEY = 15;
/** of its fundamental: what an overtone of a note from MIDDLE_KEY up is at most */
const OVERTONE = 0.5;
/** a partial of a lower note is at most that much stronger than the partials of its series it shares with no note */
const SLACK = 1.5;
/** from the 8th partial on, a lower note (but for the lowest octave) has at most that much of what SLACK allows */
const HIGH_PARTIAL = 7;
const HIGH_PARTIAL_SHARE = 0.5;
const LOWEST_OCTAVE = 12;
/** a fundamental and its first overtones are within that of each other where the fundamental leads a lower note */
const RUMBLE = 0.3;
/** partials looked at to recognise a lower note by its series, and how many of them have to be there */
const SERIES_CHECKED = 8;
const SERIES_NEEDED = 6;
/** partials of an established lower note that have to be left for it to stay */
const SERIES_KEPT = 4;
/** of the strongest partial: how strong the 3rd or 5th, the 7th, the 11th or 13th of a series at least are */
const ODD_PARTIAL = 0.18;
const SEVENTH_PARTIAL = 0.06;
const ELEVENTH_PARTIAL = 0.03;
/** semitones: the 7th partial is that flat against the keyboard, the 11th and 13th that far from any key */
const SEVENTH_FLAT = 0.12;
const BETWEEN_KEYS = 0.2;
/** the loudness of a lower note is that of the strongest of its first partials */
const LOUDNESS_PARTIALS = 6;
/** of what established notes have on a key: sound beyond theirs has to be that much to be a note */
const FRESH = 0.5;
/** of the strongest partial: a fundamental that proves a series is at least that strong */
const FUNDAMENTAL = 0.03;
/** times what was there before: the sound on a key has come up with a note */
const RISEN = 2;
/** seconds over which "what was there before" follows the sound */
const BACKGROUND = 0.4;

const FLOOR = -90; // dB, nothing below is looked at
const LOUD = -15; // dB: the key of a note this loud is fully down (1)
const QUIET = -60; // dB: the key of a note this quiet stays up (0), in between it follows the dB
const MIN_TOP = -55; // dB, the loudest partial of the last moments counts as at least that loud
const TOP_RELEASE = 10; // dB per second "the loudest partial of the last moments" falls after a loud one
const DETECTION_RANGE = 45; // dB below it in which partials are followed (and all that can be shown)
const SETTLE = 0.75; // of the analyser length: time until a partial has reached its level
const CONFIRM = 0.15; // seconds after which a note stays, whatever is played below it later
const GRACE = 0.05; // seconds a new note may fail to prove itself before it is dropped
const TRIAL = 0.05; // seconds a new lower note has to last before it takes its partials (a hammer's thump does not)
const PERSIST = 0.03; // seconds a new note has to last before its key moves (a hammer's noise does not)
const RECONSIDER = 0.3; // seconds: notes that young are overtones after all if a lower note turns up under them
const GROWTH = 25; // dB per second an overtone may still grow (beating strings) without being a new note
const FADE = 60; // dB per second a note lets go of an overtone that has dropped out of the spectrum
const RESTRIKE = 2; // times what it had: the note was struck again
const ATTACK = 0.25; // seconds a key takes for nine tenths of its way down, unless the options say otherwise
const RELEASE = 0.5; // and up
/**
 * A key glides through two low-passes in a row, which gives it a soft start and a soft landing.
 * Nine tenths of the way take that many of their time constants.
 */
const GLIDE = 3.9;
const AT_REST = 0.002; // a key that is on its way up and that close to it is up
const MAX_STEP = 0.25; // seconds, longer gaps between two frames are not made up for

const NONE = 0;
const PROVISIONAL = 1;
const CONFIRMED = 2;

export interface NoteResolution {
  /** fftSize of the AnalyserNode (its smoothingTimeConstant has to be 0) */
  fftSize: number;
  /** first key this analyser is the best view of */
  fromKey: number;
  /** first key that the next analyser is the best view of */
  toKey: number;
}

export interface NoteResolverOptions {
  /** seconds a key takes for nine tenths of its way down (0 = it is there at once) */
  attack: number;
  /** seconds a key takes for nine tenths of its way up */
  release: number;
}

const keyOfFrequency = (frequency: number) => 12 * Math.log2(frequency / REFERENCE_FREQUENCY) + REFERENCE_KEY;
const frequencyOfKey = (key: number) => REFERENCE_FREQUENCY * 2 ** ((key - REFERENCE_KEY) / 12);

/** the key (A0 = 0) whose pitch is nearest to a frequency */
export const nearestKey = (frequency: number) => Math.round(keyOfFrequency(frequency));

/** The analysers that a NoteResolver needs at this sample rate, in the order in which it expects their spectra. */
export const noteResolutions = (sampleRate: number): NoteResolution[] => {
  const top = Math.min(PARTIAL_KEYS, Math.floor(keyOfFrequency(sampleRate * 0.45)));
  const starts = FFT_SIZES.map((fftSize, i) =>
    i === 0 ? 0 : Math.min(top, Math.ceil(keyOfFrequency((BINS_PER_SEMITONE * sampleRate) / fftSize / SEMITONE)))
  );
  return FFT_SIZES.map((fftSize, i) => ({ fftSize, fromKey: starts[i], toKey: starts[i + 1] ?? top }));
};

export class NoteResolver {
  readonly resolutions: NoteResolution[];
  private readonly sampleRate: number;
  private readonly attack: number;
  private readonly release: number;

  // this frame
  private readonly partials = new Float32Array(PARTIAL_KEYS); // dB of the peak on each key
  private readonly hints = new Float32Array(PARTIAL_KEYS); // the same, seen early by the next shorter analyser
  private readonly detune = new Float32Array(PARTIAL_KEYS); // semitones the peak is above the pitch of its key
  private readonly level = new Float64Array(PARTIAL_KEYS); // amplitude
  private readonly rest = new Float64Array(PARTIAL_KEYS); // amplitude that no note has taken yet
  private readonly evidence = new Float64Array(PARTIAL_KEYS); // amplitude, as soon as any analyser sees it
  private readonly background = new Float64Array(PARTIAL_KEYS); // what the evidence has been lately
  private readonly series = new Float64Array(MAX_PARTIALS); // what is left on the partials of the key looked at
  private readonly seriesKey = new Uint8Array(MAX_PARTIALS); // the key each of them was found on
  private readonly claim = new Float64Array(MAX_PARTIALS); // what of each the note may have
  private readonly share = new Float64Array(MAX_PARTIALS); // what of each there is for it

  // notes
  private readonly state = new Uint8Array(NOTE_KEYS);
  private readonly born = new Float64Array(NOTE_KEYS);
  private readonly struck = new Float64Array(NOTE_KEYS);
  private readonly valid = new Float64Array(NOTE_KEYS); // when the note last proved itself
  private readonly owned = new Float64Array(NOTE_KEYS * MAX_PARTIALS); // the claims of each note
  private readonly strength = new Float64Array(NOTE_KEYS);
  private readonly glide = new Float32Array(NOTE_KEYS); // where each key is heading, after the first low-pass
  private readonly shown = new Float32Array(NOTE_KEYS);

  private readonly partialCount = new Uint8Array(NOTE_KEYS);
  private readonly settle = new Float32Array(PARTIAL_KEYS);
  private top = MIN_TOP;
  private floor = FLOOR;
  private time = NaN;

  constructor(sampleRate: number, options: Partial<NoteResolverOptions> = {}) {
    this.sampleRate = sampleRate;
    this.attack = (options.attack ?? ATTACK) / GLIDE;
    this.release = (options.release ?? RELEASE) / GLIDE;
    this.resolutions = noteResolutions(sampleRate);
    const keys = this.resolutions[this.resolutions.length - 1].toKey;
    for (let k = 0; k < NOTE_KEYS; k++) {
      const deep = Math.min(1, Math.max(0, (MIDDLE_KEY - k) / (MIDDLE_KEY - DEEP_KEY)));
      const wanted = Math.round(UPPER_PARTIALS + (MAX_PARTIALS - UPPER_PARTIALS) * deep);
      let count = 0;
      while (count < wanted && k + Math.max(SERIES[count], SERIES_BETWEEN[count]) < keys) count++;
      this.partialCount[k] = count;
    }
    for (const { fftSize, fromKey, toKey } of this.resolutions) {
      for (let k = fromKey; k < toKey; k++) this.settle[k] = (SETTLE * fftSize) / sampleRate;
    }
  }

  /**
   * @param spectra what getFloatFrequencyData gives for each analyser of `resolutions`
   * @param time seconds, of any clock that runs with the sound
   * @param out one value (0 = up .. 1 = fully down) per key from firstKey on
   */
  resolve(spectra: ArrayLike<number>[], time: number, out: Float32Array, firstKey: number = 0): Float32Array {
    const { partials, hints, level, rest, evidence, background, state, strength, glide, shown } = this;
    const step = Number.isNaN(this.time) ? 0 : Math.min(MAX_STEP, Math.max(0, time - this.time));
    this.time = time;

    this.collectPartials(spectra);
    let peak = -Infinity;
    for (let k = 0; k < PARTIAL_KEYS; k++) peak = Math.max(peak, partials[k]);
    this.top = Math.max(peak, this.top - TOP_RELEASE * step, MIN_TOP);
    const audible = 10 ** (QUIET / 20);
    this.floor = Math.max(FLOOR, Math.min(this.top - DETECTION_RANGE, QUIET));
    for (let k = 0; k < PARTIAL_KEYS; k++) {
      level[k] = partials[k] > this.floor ? 10 ** (partials[k] / 20) : 0;
      rest[k] = level[k];
      evidence[k] = Math.max(level[k], hints[k] > this.floor ? 10 ** (hints[k] / 20) : 0);
    }

    // notes that are established keep what is theirs, then what is left over is looked at for new ones
    for (let k = 0; k < NOTE_KEYS; k++) if (state[k] === CONFIRMED) this.sustain(k, time, step);
    for (let k = 0; k < NOTE_KEYS; k++) if (state[k] !== CONFIRMED) this.discover(k, time, step, audible);

    const blend = 1 - Math.exp(-step / BACKGROUND);
    for (let k = 0; k < PARTIAL_KEYS; k++) background[k] += (evidence[k] - background[k]) * blend;

    const rise = this.attack > 0 ? 1 - Math.exp(-step / this.attack) : 1;
    const fall = this.release > 0 ? 1 - Math.exp(-step / this.release) : 1;
    for (let k = 0; k < NOTE_KEYS; k++) {
      const down = state[k] !== NONE && strength[k] > audible && time - this.born[k] >= PERSIST;
      const target = down ? Math.min(1, (20 * Math.log10(strength[k]) - QUIET) / (LOUD - QUIET)) : 0;
      glide[k] += (target - glide[k]) * (target > glide[k] ? rise : fall);
      shown[k] += (glide[k] - shown[k]) * (glide[k] > shown[k] ? rise : fall);
      if (target === 0 && shown[k] < AT_REST && glide[k] < AT_REST) {
        glide[k] = 0;
        shown[k] = 0;
      }
    }
    for (let i = 0; i < out.length; i++) {
      const key = firstKey + i;
      out[i] = key >= 0 && key < NOTE_KEYS ? shown[key] : 0;
    }
    return out;
  }

  /** The peaks of the spectra, each on the key it is nearest to. */
  private collectPartials(spectra: ArrayLike<number>[]) {
    const { partials, hints, detune, sampleRate } = this;
    partials.fill(-Infinity);
    hints.fill(-Infinity);
    this.resolutions.forEach(({ fftSize, fromKey, toKey }, index) => {
      const data = spectra[index];
      const binWidth = sampleRate / fftSize;
      const hintFrom = index === 0 ? fromKey : Math.max(0, fromKey - HINT_KEYS);
      const first = Math.max(1, Math.floor(frequencyOfKey(hintFrom - 0.5) / binWidth));
      const last = Math.min(data.length - 2, Math.ceil(frequencyOfKey(toKey - 0.5) / binWidth));
      for (let j = first; j <= last; j++) {
        const b = data[j];
        const a = data[j - 1];
        const c = data[j + 1];
        if (!(b > FLOOR) || !(b > a) || b < c) continue;
        // the top of a parabola through the three bins is the frequency and level of the peak
        const curve = a - 2 * b + c;
        const shift = Number.isFinite(curve) && curve < 0 ? (0.5 * (a - c)) / curve : 0;
        const pitch = keyOfFrequency((j + shift) * binWidth);
        const key = Math.round(pitch);
        if (key < hintFrom || key >= toKey) continue;
        const peak = b - 0.25 * (a - c) * shift;
        if (key < fromKey) {
          if (peak > hints[key]) hints[key] = peak;
        } else if (peak > partials[key]) {
          partials[key] = peak;
          detune[key] = pitch - key;
        }
      }
    });
  }

  /** What is left on the partials of key k. */
  private loadSeries(k: number): number {
    const { rest, series, seriesKey } = this;
    const count = this.partialCount[k];
    for (let h = 0; h < count; h++) {
      const key = k + SERIES[h];
      const other = k + SERIES_BETWEEN[h];
      seriesKey[h] = rest[other] > rest[key] ? other : key;
      series[h] = rest[seriesKey[h]];
    }
    return count;
  }

  /** What of each partial in `series` belongs to a note on key k that has just been struck. */
  private takeFreely(k: number, count: number) {
    const { series, share } = this;
    share[0] = series[0];
    if (k >= MIDDLE_KEY) {
      for (let h = 1; h < count; h++) share[h] = Math.min(series[h], OVERTONE * series[0]);
      return;
    }
    for (let h = 1; h < count; h++) {
      // not more than the partials allow that a note on this partial would not share
      let reference = 0;
      for (let g = 0; g < count; g++) {
        if (g !== h && (g + 1) % (h + 1) !== 0 && series[g] > reference) reference = series[g];
      }
      const weaker = h >= HIGH_PARTIAL && k >= LOWEST_OCTAVE ? HIGH_PARTIAL_SHARE : 1;
      share[h] = Math.min(series[h], weaker * SLACK * reference);
    }
  }

  /**
   * What of each partial in `series` belongs to note k now. While a partial still builds up in its analyser
   * that is what a note that has just been struck may have. After that the partial can fade or slowly swell,
   * and what comes on top of it is not its own.
   */
  private takeShares(k: number, count: number, time: number, step: number) {
    const { series, seriesKey, share, claim, owned, settle, level } = this;
    this.takeFreely(k, count);
    const growth = 10 ** ((GROWTH * step) / 20);
    const fade = 10 ** ((-FADE * step) / 20);
    const age = time - this.struck[k];
    const upper = k >= MIDDLE_KEY;
    // A lower note that is struck again gets louder on all its partials. A note played on one of them only
    // on that partial and its multiples, so not on more than one of the 3rd, 5th and 7th.
    let odd = 0;
    let oddJumped = 0;
    for (let h = 0; h < count; h++) {
      const before = owned[k * MAX_PARTIALS + h];
      const there = level[seriesKey[h]];
      // a peak next to a stronger one can vanish for a few frames: the note does not forget it at once
      const had = Math.max(Math.min(before * growth, there), before * fade);
      if (upper && h === 0) claim[h] = there;
      else if (age < settle[seriesKey[h]])
        claim[h] = Math.max(share[h], had); // also if another note has it now
      else {
        if ((h === 2 || h === 4 || h === 6) && had > 0) {
          odd++;
          if (series[h] > RESTRIKE * had) oddJumped++;
        }
        claim[h] = had;
      }
    }
    const restruck = upper
      ? age >= settle[k] && series[0] > RESTRIKE * owned[k * MAX_PARTIALS] * growth
      : odd >= 2 && oddJumped === odd;
    if (restruck) {
      this.struck[k] = time;
      for (let h = 0; h < count; h++) claim[h] = Math.max(claim[h], share[h]);
    }
    for (let h = 0; h < count; h++) share[h] = Math.min(claim[h], series[h]);
  }

  /** Takes the shares of note k out of what is left and notes how loud it is. */
  private settleShares(k: number, count: number) {
    const { share, claim, rest, owned, seriesKey } = this;
    let all = 0;
    let loudness = 0;
    for (let h = 0; h < count; h++) {
      owned[k * MAX_PARTIALS + h] = claim[h];
      rest[seriesKey[h]] = Math.max(0, rest[seriesKey[h]] - share[h]);
      if (share[h] > all) all = share[h];
      if (h < LOUDNESS_PARTIALS && share[h] > loudness) loudness = share[h];
    }
    this.strength[k] = k >= MIDDLE_KEY ? share[0] : loudness;
    return all;
  }

  /** An established note stays for as long as there is something of it. */
  private sustain(k: number, time: number, step: number) {
    const count = this.loadSeries(k);
    // a lower note whose series has gone: the sound still on some of its partials belongs to other notes
    const gone = k < MIDDLE_KEY && this.seriesPresent(k, count) < SERIES_KEPT;
    if (!gone) this.takeShares(k, count, time, step);
    if (gone || this.settleShares(k, count) <= 0) {
      this.state[k] = NONE;
      this.strength[k] = 0;
    }
  }

  /** A key without an established note: is what is left there a note? */
  private discover(k: number, time: number, step: number, audible: number) {
    const count = this.loadSeries(k);
    if (this.isNote(k, count, audible)) {
      this.valid[k] = time;
      if (this.state[k] === NONE) {
        this.state[k] = PROVISIONAL;
        this.born[k] = time;
        this.struck[k] = time;
        this.owned.fill(0, k * MAX_PARTIALS, (k + 1) * MAX_PARTIALS);
      }
    } else if (this.state[k] === NONE || time - this.valid[k] > GRACE) {
      this.state[k] = NONE;
      this.strength[k] = 0;
      return;
    }
    if (k < MIDDLE_KEY && time - this.born[k] < TRIAL) {
      this.strength[k] = 0;
      this.struck[k] = time; // its partials count as its own from when it takes them
      return;
    }
    this.takeShares(k, count, time, step);
    this.settleShares(k, count);
    if (this.valid[k] === time && time - this.born[k] >= CONFIRM) this.state[k] = CONFIRMED;
    else if (k < MIDDLE_KEY) this.reconsiderPartials(k, count);
  }

  /**
   * A lower note is recognised later than its partials are heard, so a partial may have been taken for a note
   * in the meantime. Such young notes on the partials of the new note k are looked at again.
   */
  private reconsiderPartials(k: number, count: number) {
    const { seriesKey, state, born } = this;
    for (let h = 1; h < count; h++) {
      const key = seriesKey[h];
      if (key < NOTE_KEYS && state[key] === CONFIRMED && born[key] > born[k] - RECONSIDER) state[key] = PROVISIONAL;
    }
  }

  private isNote(k: number, count: number, audible: number): boolean {
    const { series, seriesKey, level, rest, evidence, background } = this;
    // new sound on a key, not the wobble of an overtone that an established note has there
    const fresh = (h: number) =>
      series[h] >= audible && series[h] >= FRESH * (level[seriesKey[h]] - rest[seriesKey[h]]);
    if (k >= MIDDLE_KEY) return fresh(0);

    let loud = false;
    let strongest = 0;
    for (let h = 0; h < Math.min(count, SERIES_CHECKED); h++) {
      loud = loud || (h < LOUDNESS_PARTIALS && fresh(h));
      strongest = Math.max(strongest, series[h]);
    }
    if (!loud) return false;
    // led by its fundamental, with overtones of about its strength above it
    const overtones = Math.max(series[1], series[2]);
    if (fresh(0) && overtones >= RUMBLE * series[0] && series[0] >= RUMBLE * overtones) return true;
    // or a whole series with a weak fundamental. Its 3rd or 5th partial tells it from the note an octave above.
    if (this.seriesPresent(k, count) < SERIES_NEEDED) return false;
    if (Math.max(series[2], series[4]) < ODD_PARTIAL * strongest) return false;
    // A chord can be laid out like the first partials of a note far below it (C3 G3 C4 E4 G4 are the partials
    // 2 to 6 of C2), but then there is no fundamental that comes up with it, and no 7th, 11th and 13th partial.
    return (
      this.hasOutOfTunePartials(count, strongest) ||
      (evidence[k] >= FUNDAMENTAL * strongest && evidence[k] >= RISEN * background[k])
    );
  }

  /**
   * The 7th, 11th and 13th partial of a string do not fit the keyboard: the 7th is a third of a semitone flat,
   * the other two lie between two keys. Notes of a chord, and their first overtones, are in tune.
   */
  private hasOutOfTunePartials(count: number, strongest: number): boolean {
    const { series, seriesKey, detune } = this;
    if (count <= 12) return false;
    // the tuning of the note itself, from its octaves
    const tuning = series[3] > series[1] ? detune[seriesKey[3]] : series[1] > 0 ? detune[seriesKey[1]] : 0;
    const off = (h: number) => detune[seriesKey[h]] - tuning;
    return (
      series[6] >= SEVENTH_PARTIAL * strongest &&
      off(6) <= -SEVENTH_FLAT &&
      ((series[10] >= ELEVENTH_PARTIAL * strongest && Math.abs(off(10)) >= BETWEEN_KEYS) ||
        (series[12] >= ELEVENTH_PARTIAL * strongest && Math.abs(off(12)) >= BETWEEN_KEYS))
    );
  }

  /** How many of the first partials of key k are in the spectrum, whoever they belong to. */
  private seriesPresent(k: number, count: number): number {
    const { level, hints, floor } = this;
    let present = 0;
    for (let h = 0; h < Math.min(count, SERIES_CHECKED); h++) {
      const key = k + SERIES[h];
      if (level[key] > 0 || hints[key] > floor) present++;
    }
    return present;
  }
}
