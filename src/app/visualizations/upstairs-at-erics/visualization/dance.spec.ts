import {
  ARM,
  HIP,
  LEG,
  advance,
  chairAt,
  createDance,
  Dance,
  INTRO,
  listen,
  Point,
  Pose,
  poseOf,
  SHOULDER,
  TABLE,
  turn,
} from './dance';

const BANDS = 128;
const SAMPLES = 64;
const FRAME = 1 / 60;
const quiet = () => new Float32Array(BANDS).fill(0);

/** Plays a level per band and moment, a sample a picture, and calls back after each. */
const play = (
  dance: Dance,
  seconds: number,
  level: (moment: number, band: number) => number,
  each: (moment: number) => void = () => {},
  frames: Float32Array[] = Array.from({ length: SAMPLES }, quiet)
) => {
  const start = dance.received;
  for (let i = 0; i < seconds * 60; i++) {
    frames.unshift(new Float32Array(BANDS).map((_, band) => level(i, band)));
    frames.pop();
    listen(dance, frames, start + i + 1);
    advance(dance, FRAME, true);
    each(i);
  }
  return frames;
};
// a bass drum twice a second over a steady sound
const beat = (moment: number, band: number) => 0.3 + (band < 4 ? 0.4 * Math.exp(-(moment % 30) / 6) : 0);
const steps = (dance: Dance) => dance.dancers.map(({ step }) => step.count);

/** where a point of a pose is in the room */
const inRoom = ({ root }: Pose, point: Point): Point => {
  const [x, y, z] = turn(point, root.yaw, 0, 0);
  return [root.x + x, y, root.z + z];
};
const gap = (a: number[], b: number[]) => Math.hypot(...a.map((value, i) => value - b[i]));

describe('the way from the table to the dance', () => {
  it('starts in halves as on the cover, the torsos at the ends of the table and the legs on chairs beside it', () => {
    createDance().dancers.forEach(dancer => {
      const pose = poseOf(dancer, 0);
      const [x, height] = inRoom(pose, pose.torso.at);
      const [hips] = inRoom(pose, pose.hips.at);

      expect(x).toBeGreaterThan(TABLE.left);
      expect(x).toBeLessThan(TABLE.right);
      expect(height).toBeGreaterThanOrEqual(TABLE.height);
      expect(dancer.side * hips).toBeGreaterThan(dancer.side < 0 ? -TABLE.left : TABLE.right);
      pose.arms.forEach(({ wrist }) => expect(wrist[1]).toBeGreaterThan(TABLE.height));
    });
  });

  it('takes the torsos back until they sit on the legs, and leaves them there', () => {
    createDance().dancers.forEach(dancer => {
      let joinedAt = 0;
      for (let t = 0; t <= INTRO; t += FRAME) {
        const { torso, hips } = poseOf(dancer, t);
        if (gap(torso.at, hips.at) > 1e-6) joinedAt = t;
      }

      expect(joinedAt).toBeGreaterThan(2);
      expect(joinedAt).toBeLessThan(INTRO / 2);
    });
  });

  it('keeps the hands within reach of the shoulders and the feet within reach of the hips, and never jumps', () => {
    createDance().dancers.forEach(dancer => {
      let before = poseOf(dancer, 0);
      for (let t = 0; t <= INTRO; t += FRAME) {
        const pose = poseOf(dancer, t);
        const { at, yaw, pitch, roll } = pose.torso;
        [1, -1].forEach((out, i) => {
          const shoulder = turn([out * SHOULDER.x, SHOULDER.y, SHOULDER.z], yaw, pitch, roll);
          expect(
            gap(
              shoulder,
              pose.arms[i].wrist.map((value, k) => value - at[k])
            )
          ).toBeLessThan(ARM + 1e-6);
          expect(gap(inRoom(pose, pose.arms[i].wrist), inRoom(before, before.arms[i].wrist))).toBeLessThan(0.06);
          expect(gap(inRoom(pose, pose.ankles[i]), inRoom(before, before.ankles[i]))).toBeLessThan(0.05);
        });
        expect(gap(inRoom(pose, at), inRoom(before, before.torso.at))).toBeLessThan(0.05);
        before = pose;
      }
    });
  });

  it('walks around the table, not through it', () => {
    createDance().dancers.forEach(dancer => {
      for (let t = INTRO / 2; t <= INTRO; t += FRAME) {
        const { root } = poseOf(dancer, t);
        const beside = Math.max(TABLE.left - root.x, root.x - TABLE.right, 0);
        // the front edge of the table is a little nearer than the wall's distance the room is measured from
        const before = Math.max(root.z - 0.08, 0);
        expect(Math.hypot(beside, before)).toBeGreaterThan(0.2);
      }
    });
  });

  it('leaves the chairs a little further back than they were', () => {
    [-1, 1].forEach(side => {
      expect(side * (chairAt(side, INTRO).x - chairAt(side, 0).x)).toBeGreaterThan(0.2);
      expect(chairAt(side, INTRO / 2)).toEqual(chairAt(side, INTRO));
    });
  });

  it('waits at the table for the music, and goes back there when its source has been stopped', () => {
    const dance = createDance();
    const frames = play(dance, 2, () => 0);
    expect(dance.progress).toBe(0);

    play(dance, INTRO + 3, beat, undefined, frames);
    expect(dance.progress).toBe(INTRO);

    for (let i = 0; i < (INTRO + 3) * 60; i++) advance(dance, FRAME, false);
    expect(dance.progress).toBe(0);
  });

  it('stops wherever it is while the music is too quiet, but not in the air, and then goes on', () => {
    for (let after = 0.5; after < INTRO + 1; after += 0.25) {
      const dance = createDance();
      const frames = play(dance, after, beat);
      // the time it takes to notice, and to land
      play(dance, 1.2, () => 0.07, undefined, frames);
      const { progress } = dance;
      const poses = dance.dancers.map(dancer => poseOf(dancer, progress));
      play(dance, 3, () => 0.07, undefined, frames);

      expect(dance.progress).toBe(progress);
      expect(dance.dancers.map(dancer => poseOf(dancer, progress))).toEqual(poses);
      poses.forEach(({ torso, hips }) => {
        expect(torso.at[1] < TABLE.height + 0.01 || gap(torso.at, hips.at) < 1e-6).toBe(true);
      });

      play(dance, 1, beat, undefined, frames);
      expect(dance.progress).toBeGreaterThan(Math.min(progress, INTRO - 1e-6));
    }
  });
});

describe('the dance', () => {
  it('steps on the beat, and only then', () => {
    const dance = createDance();
    const at: number[] = [];
    let count = 0;
    play(dance, INTRO + 6, beat, moment => {
      if (steps(dance)[0] > count) at.push(moment % 30);
      count = steps(dance)[0];
    });

    expect(at.length).toBeGreaterThanOrEqual(11);
    // within three samples, a twentieth of a second
    at.forEach(late => expect(late).toBeLessThanOrEqual(3));
  });

  it('freezes in the middle of a move when the music stops, and takes a short gap in it for music', () => {
    const dance = createDance();
    const frames = play(dance, INTRO + 5, beat);
    const now = () => dance.dancers.map(dancer => poseOf(dancer, dance.progress));
    play(dance, 0.3, () => 0, undefined, frames);
    const inTheGap = now();
    play(dance, 0.1, () => 0, undefined, frames);
    expect(now()).not.toEqual(inTheGap);

    play(dance, 0.4, () => 0, undefined, frames);
    const frozen = now();
    play(dance, 5, () => 0, undefined, frames);
    expect(now()).toEqual(frozen);
    expect(dance.progress).toBe(INTRO);
  });

  it('stands still while a sound goes on without a change', () => {
    const dance = createDance();
    play(dance, INTRO + 3, () => 0.4);
    const before = dance.dancers.map(({ values }) => [...values]);
    play(
      dance,
      1,
      () => 0.4,
      undefined,
      Array.from({ length: SAMPLES }, () => quiet().fill(0.4))
    );

    dance.dancers.forEach(({ values }, i) =>
      values.forEach((value, joint) => expect(value).toBeCloseTo(before[i][joint], 2))
    );
  });

  it('moves the arms of one dummy with the mids and of the other with the highs', () => {
    const dance = createDance();
    const frames = play(dance, INTRO + 1, beat);
    const before = dance.dancers.map(({ arms }) => arms.count);
    // four a second in the highs only
    const highs = (moment: number, band: number) => 0.3 + (band > 40 ? 0.4 * Math.exp(-(moment % 15) / 3) : 0);
    play(dance, 4, highs, undefined, frames);
    const waved = dance.dancers.map(({ arms }, i) => arms.count - before[i]);

    expect(waved[1]).toBeGreaterThan(waved[0] * 1.5);
  });

  it('stands on the floor with both feet, however far the legs step', () => {
    const dance = createDance();
    play(dance, INTRO + 20, beat, () => {
      dance.dancers.forEach(dancer => {
        const { hips, ankles } = poseOf(dancer, dance.progress);
        ankles.forEach((ankle, foot) => {
          const hip = turn([foot === 0 ? HIP.x : -HIP.x, HIP.y, HIP.z], hips.yaw, hips.pitch, hips.roll);
          const reach = gap(
            hip.map((value, i) => value + hips.at[i]),
            ankle
          );
          expect(reach).toBeLessThan(LEG + 1e-6);
        });
      });
    });
  });

  it('moves the arms as stiff parts about the shoulders, and never lets them jump, not even after a full turn', () => {
    const dance = createDance();
    const lengths = ({ torso, arms }: Pose, i: number) => {
      const out = i === 0 ? 1 : -1;
      const shoulder = turn([out * SHOULDER.x, SHOULDER.y, SHOULDER.z], torso.yaw, torso.pitch, torso.roll);
      const { elbow, wrist } = arms[i];
      return [
        gap(
          shoulder.map((value, k) => value + torso.at[k]),
          elbow
        ),
        gap(elbow, wrist),
      ];
    };
    const [upper, lower] = lengths(poseOf(dance.dancers[0], 0), 0);
    let before = dance.dancers.map(dancer => poseOf(dancer, 0));
    // long enough for every move of the arms
    play(dance, INTRO + 60, beat, () => {
      const poses = dance.dancers.map(dancer => poseOf(dancer, dance.progress));
      poses.forEach((pose, i) => {
        [0, 1].forEach(arm => {
          const now = lengths(pose, arm);
          expect(now[0]).toBeCloseTo(upper, 6);
          expect(now[1]).toBeCloseTo(lower, 6);
          expect(gap(pose.arms[arm].wrist, before[i].arms[arm].wrist)).toBeLessThan(0.2);
        });
      });
      before = poses;
    });
  });

  it('keeps the faces on the viewer whatever the bodies do', () => {
    const looksTo = ({ root, torso, neck }: Pose) => {
      const [x, , z] = turn([Math.sin(neck), 0, Math.cos(neck)], torso.yaw, torso.pitch, torso.roll);
      return root.yaw + Math.atan2(x, z);
    };
    const dance = createDance();
    const [left, right] = dance.dancers.map(dancer => poseOf(dancer, 0));
    // at the table they look at each other
    expect(looksTo(left)).toBeCloseTo(Math.PI / 2);
    expect(looksTo(right)).toBeCloseTo(-Math.PI / 2);

    play(dance, INTRO + 20, beat, moment => {
      if (moment < 60) return;
      dance.dancers.forEach(dancer => {
        // from the room, the camera is to the left of the way out of the wall; the heads only turn in the seam of the neck,
        // so that they lean with the body, and a leaning face does not quite get there
        expect(Math.abs(looksTo(poseOf(dancer, dance.progress)) + 0.55)).toBeLessThan(0.3);
      });
    });
  });

  it('stays in one piece however slowly the pictures are drawn', () => {
    const dance = createDance();
    play(dance, INTRO + 2, beat);
    for (let i = 0; i < 50; i++) advance(dance, 0.1, true, 2);

    dance.dancers.forEach(({ values }) => values.forEach(value => expect(Math.abs(value)).toBeLessThan(2)));
  });
});
