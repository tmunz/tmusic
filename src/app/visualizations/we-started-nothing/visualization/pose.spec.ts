import { Arm } from './playing';
import { HELD } from './pieces';
import { move, poseOfArm, poseOfLetter, poseOfStrip, UP } from './pose';

const REST = { up: 0, lean: 0 };

describe('poseOfStrip', () => {
  it('leaves the strip where it is on the cover when the arms rest', () => {
    const { angle, shift } = poseOfStrip(poseOfArm(Arm.STICK, REST), poseOfArm(Arm.BEATER, REST));
    [angle, ...shift].forEach(value => expect(value).toBeCloseTo(0));
  });

  it('goes up with both arms', () => {
    const up = { up: 1, lean: 0 };
    const { angle, shift } = poseOfStrip(poseOfArm(Arm.STICK, up), poseOfArm(Arm.BEATER, up));
    expect(angle).toBeCloseTo(0);
    expect(shift[1]).toBeCloseTo(-UP);
  });

  it('stays on both arms when only one goes up and leans', () => {
    const stick = poseOfArm(Arm.STICK, { up: 1, lean: 1 });
    const beater = poseOfArm(Arm.BEATER, REST);
    const strip = poseOfStrip(stick, beater);
    expect(strip.angle).toBeGreaterThan(0.1);
    [stick, beater].forEach((arm, i) => {
      const [held, hung] = [move(HELD[i], arm), move(HELD[i], strip)];
      expect(Math.hypot(held[0] - hung[0], held[1] - hung[1])).toBeLessThan(80);
    });
  });
});

describe('poseOfLetter', () => {
  it('stays in its card at rest and slides up with a tone', () => {
    const strip = poseOfStrip(poseOfArm(Arm.STICK, REST), poseOfArm(Arm.BEATER, REST));
    expect(poseOfLetter(strip, 0).shift[1]).toBeCloseTo(0);
    expect(poseOfLetter(strip, 1).shift[1]).toBeLessThan(-300);
  });
});
