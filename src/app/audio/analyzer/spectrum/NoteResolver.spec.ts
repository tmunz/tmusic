import { nearestKey, NOTE_KEYS, NoteResolver, noteResolutions } from './NoteResolver';

const SAMPLE_RATE = 44100;
const FRAME = 1 / 60;
const NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];

// keys count from A0 = 0, octave numbers change at C
const nameOf = (key: number) => NAMES[key % 12] + Math.floor((key + 9) / 12);
const keyOf = (name: string) => Array.from({ length: NOTE_KEYS }, (_, key) => nameOf(key)).indexOf(name);
const pitchOf = (name: string) => 440 * 2 ** ((keyOf(name) - 48) / 12);

interface Partial {
  frequency: number;
  amplitude: number;
}

/** a string: partials at the multiples of its pitch, of the given amplitudes */
const string = (name: string, amplitudes: number[]): Partial[] =>
  amplitudes.map((amplitude, h) => ({ frequency: pitchOf(name) * (h + 1), amplitude }));

/** a string from middle C up: mostly fundamental */
const high = (name: string, amplitude = 0.3) =>
  string(
    name,
    [1, 0.3, 0.2, 0.1].map(a => a * amplitude)
  );

/** a bass string: weak fundamental, a long row of overtones */
const BASS = [0.02, 0.1, 0.15, 0.1, 0.04, 0.1, 0.06, 0.03, 0.05, 0.03, 0.015, 0.015, 0.02];
const bass = (name: string) => string(name, BASS);

/** how far the key of a sine wave of this amplitude is down: fully at -15 dB, not at all at -60 dB */
const positionOf = (amplitude: number) => Math.max(0, Math.min(1, (20 * Math.log10((amplitude / 2) * 0.42) + 60) / 45));

const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
/** what the Blackman window of an AnalyserNode shows `distance` bins away from a sine wave */
const lobe = (distance: number) =>
  Math.abs(
    0.42 * sinc(distance) +
      0.25 * (sinc(distance - 1) + sinc(distance + 1)) +
      0.04 * (sinc(distance - 2) + sinc(distance + 2))
  );

/** what getFloatFrequencyData of an analyser of this size gives for a steady sound */
const spectrum = (sound: Partial[], fftSize: number) => {
  const magnitudes = new Float64Array(fftSize / 2);
  for (const { frequency, amplitude } of sound) {
    const centre = (frequency / SAMPLE_RATE) * fftSize;
    const last = Math.min(magnitudes.length - 1, Math.ceil(centre) + 6);
    for (let bin = Math.max(0, Math.floor(centre) - 6); bin <= last; bin++) {
      magnitudes[bin] += (amplitude / 2) * lobe(bin - centre);
    }
  }
  return Float32Array.from(magnitudes, magnitude => 20 * Math.log10(magnitude));
};

/** Lets the resolver hear a steady sound for some time and returns how far each key is down at the end. */
const play = (resolver: NoteResolver, sound: Partial[], seconds: number, start = 0) => {
  const spectra = resolver.resolutions.map(({ fftSize }) => spectrum(sound, fftSize));
  const keys = new Float32Array(NOTE_KEYS);
  for (let frame = 0; frame * FRAME < seconds; frame++) {
    resolver.resolve(spectra, start + frame * FRAME, keys);
  }
  return keys;
};

const down = (keys: Float32Array) =>
  Array.from(keys.keys(), key => (keys[key] > 0.25 ? nameOf(key) : '')).filter(Boolean);

/** How far one key is down in each frame while the resolver hears a steady sound. */
const follow = (resolver: NoteResolver, name: string, sound: Partial[], seconds: number, start = 0) => {
  const spectra = resolver.resolutions.map(({ fftSize }) => spectrum(sound, fftSize));
  const keys = new Float32Array(NOTE_KEYS);
  const positions: number[] = [];
  for (let frame = 0; frame * FRAME < seconds; frame++) {
    positions.push(resolver.resolve(spectra, start + frame * FRAME, keys)[keyOf(name)]);
  }
  return positions;
};

const steps = (positions: number[]) => positions.slice(1).map((position, frame) => position - positions[frame]);

describe('NoteResolver', () => {
  it('moves the key of a played note and not the keys next to it', () => {
    ['C4', 'F#4', 'A4', 'C5', 'D#6', 'C7'].forEach(name => {
      const keys = play(new NoteResolver(SAMPLE_RATE), high(name), 0.5);

      expect(down(keys)).toEqual([name]);
      expect(keys[keyOf(name)]).toBeCloseTo(positionOf(0.3), 1);
    });
  });

  it('counts the overtones of a note to it', () => {
    expect(down(play(new NoteResolver(SAMPLE_RATE), high('C4'), 0.5))).toEqual(['C4']);
    // the overtones of a bass string are louder than its fundamental
    ['A1', 'E2', 'A2', 'D3'].forEach(name => {
      expect(down(play(new NoteResolver(SAMPLE_RATE), bass(name), 0.5))).toEqual([name]);
    });
  });

  it('shows a note that is played later on an overtone of a held note', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    play(resolver, bass('A2'), 0.6);

    // E5 is the 6th partial of A2
    const keys = play(resolver, [...bass('A2'), ...high('E5')], 0.3, 0.6);

    expect(down(keys)).toEqual(['A2', 'E5']);
  });

  it('shows two notes that are played at once on overtones of a held note', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    play(resolver, bass('C3'), 0.6);

    // G4 and C5 are the 3rd and 4th partial of C3, their own overtones the 6th, 8th, 9th and 12th
    const keys = play(resolver, [...bass('C3'), ...high('G4'), ...high('C5')], 0.4, 0.6);

    expect(down(keys)).toEqual(['C3', 'G4', 'C5']);
  });

  it('counts the overtones to a held note again when it is struck again, louder', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    const quietly = bass('C3').map(({ frequency, amplitude }) => ({ frequency, amplitude: amplitude / 4 }));
    expect(down(play(resolver, quietly, 0.6))).toEqual(['C3']);

    const keys = play(resolver, bass('C3'), 0.4, 0.6);

    expect(down(keys)).toEqual(['C3']);
    expect(keys[keyOf('C3')]).toBeCloseTo(positionOf(0.15), 1);
  });

  it('shows the notes of a chord that are no overtones of each other', () => {
    const chord = ['C4', 'E4', 'G4'].flatMap(name => high(name));

    expect(down(play(new NoteResolver(SAMPLE_RATE), chord, 0.5))).toEqual(['C4', 'E4', 'G4']);
  });

  it('does not take a chord for the note whose overtones its notes are', () => {
    // C3 G3 C4 E4 G4 are the partials 2 to 6 of C2
    const chord = ['C3', 'G3', 'C4', 'E4', 'G4'].flatMap(name => high(name, 0.1));

    const shown = down(play(new NoteResolver(SAMPLE_RATE), chord, 0.5));

    expect(shown).not.toContain('C2');
    expect(shown).toEqual(expect.arrayContaining(['C3', 'G3', 'E4']));
    shown.forEach(name => expect(['C3', 'G3', 'C4', 'E4', 'G4']).toContain(name));
  });

  it('moves a key by how loud its note is', () => {
    [1, 0.3, 0.1, 0.03].forEach(amplitude => {
      const keys = play(new NoteResolver(SAMPLE_RATE), high('A4', amplitude), 0.6);

      expect(keys[keyOf('A4')]).toBeCloseTo(positionOf(amplitude), 1);
    });
    expect(positionOf(1)).toBe(1);
    expect(positionOf(0.03)).toBeLessThan(0.4);
  });

  it('leaves a key where it is when a louder note is played', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    const quiet = high('A4', 0.05);
    const before = play(resolver, quiet, 0.6)[keyOf('A4')];

    const during = follow(resolver, 'A4', [...quiet, ...high('F5', 0.8)], 0.6, 0.6);

    expect(before).toBeCloseTo(positionOf(0.05), 1);
    during.forEach(position => expect(Math.abs(position - before)).toBeLessThan(0.02));
  });

  it('does not move the key of a note that is more than 60 dB below the loudest sound there can be', () => {
    const keyOfA5 = (amplitude: number) =>
      play(new NoteResolver(SAMPLE_RATE), [...high('C4', 0.3), ...high('A5', amplitude)], 0.6)[keyOf('A5')];

    // 53.5 dB and 61.5 dB below
    expect(keyOfA5(0.01)).toBeCloseTo(positionOf(0.01), 1);
    expect(keyOfA5(0.01)).toBeGreaterThan(0.1);
    expect(keyOfA5(0.004)).toBe(0);
  });

  it('shows nothing for silence and for noise', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    const silence = play(resolver, [], 0.3);
    const hiss = play(resolver, high('A4', 0.0002), 0.3, 0.3);

    expect(down(silence)).toEqual([]);
    expect(Math.max(...hiss)).toBe(0);
  });

  it('lets a key come up when its note ends', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    expect(down(play(resolver, bass('E2'), 0.5))).toEqual(['E2']);

    const keys = play(resolver, [], 1.5, 0.5);

    expect(Math.max(...keys)).toBe(0);
  });

  it('lets a key glide down and up again, with a soft start and a soft landing', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);

    const goingDown = follow(resolver, 'A4', high('A4'), 0.6);
    const goingUp = follow(resolver, 'A4', [], 1.4, 0.6);

    const stepsDown = steps(goingDown).filter(step => step !== 0);
    const stepsUp = steps(goingUp).filter(step => step !== 0);
    const largestDown = Math.max(...stepsDown);
    const largestUp = Math.max(...stepsUp.map(step => -step));
    // never a jump, always in one direction
    expect(largestDown).toBeLessThan(0.12);
    expect(largestUp).toBeLessThan(0.06);
    expect(Math.min(...stepsDown)).toBeGreaterThan(0);
    expect(Math.max(...stepsUp)).toBeLessThan(0);
    // it sets off more slowly than it travels, and arrives slowly
    expect(stepsDown[0]).toBeLessThan(largestDown * 0.6);
    expect(stepsDown[stepsDown.length - 1]).toBeLessThan(largestDown / 10);
    expect(-stepsUp[0]).toBeLessThan(largestUp * 0.6);
    // down within the first half second, up more slowly
    expect(goingDown[30]).toBeGreaterThan(0.9 * positionOf(0.3));
    expect(goingUp[15]).toBeGreaterThan(0.25);
    expect(goingUp[goingUp.length - 1]).toBe(0);
  });

  it('moves a key at once where no gliding is asked for', () => {
    const resolver = new NoteResolver(SAMPLE_RATE, { attack: 0, release: 0 });

    const goingDown = follow(resolver, 'A4', high('A4'), 0.2);
    const goingUp = follow(resolver, 'A4', [], 0.2, 0.2);

    expect(Math.max(...steps(goingDown))).toBeGreaterThan(0.9 * positionOf(0.3));
    expect(goingDown[goingDown.length - 1]).toBeCloseTo(positionOf(0.3), 1);
    expect(goingUp[0]).toBe(0);
  });

  it('writes the keys from the first one asked for, and nothing outside the keyboard', () => {
    const resolver = new NoteResolver(SAMPLE_RATE);
    const spectra = resolver.resolutions.map(({ fftSize }) => spectrum(high('C4'), fftSize));
    const bands = new Float32Array(100);
    for (let frame = 0; frame < 30; frame++) {
      resolver.resolve(spectra, frame * FRAME, bands, keyOf('C2'));
    }

    expect(bands[keyOf('C4') - keyOf('C2')]).toBeGreaterThan(0.7);
    expect(bands.filter(value => value > 0)).toHaveLength(1);
  });
});

describe('noteResolutions', () => {
  it('uses the longest analyser for the bass and shorter ones the higher the keys', () => {
    [44100, 48000, 96000].forEach(sampleRate => {
      const resolutions = noteResolutions(sampleRate);

      expect(resolutions.map(r => r.fftSize)).toEqual([32768, 16384, 8192, 4096, 2048]);
      expect(resolutions[0].fromKey).toBe(0);
      resolutions.slice(1).forEach(({ fftSize, fromKey }, index) => {
        expect(fromKey).toBe(resolutions[index].toKey);
        // from its first key on a semitone is at least two bins of the analyser
        const semitone = 440 * 2 ** ((fromKey - 48) / 12) * (2 ** (1 / 12) - 1);
        expect(semitone / (sampleRate / fftSize)).toBeGreaterThanOrEqual(2);
        expect(semitone / 2 ** (1 / 12) / (sampleRate / fftSize)).toBeLessThan(2);
      });
    });
    expect(noteResolutions(44100).map(r => r.fromKey)).toEqual([0, 21, 33, 45, 57]);
  });
});

describe('nearestKey', () => {
  it('counts the keys from A0', () => {
    expect(nearestKey(27.5)).toBe(0);
    expect(nearestKey(41.2)).toBe(keyOf('E1'));
    expect(nearestKey(65.4)).toBe(keyOf('C2'));
    expect(nearestKey(440)).toBe(48);
    expect(nearestKey(4186)).toBe(87);
  });
});
