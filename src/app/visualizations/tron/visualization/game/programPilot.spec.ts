import { createProgramPilot, PilotInput, PilotOpponent, PROGRAM_CLEARANCE } from './programPilot';

const vehicle = {
  minSpeed: 0,
  maxSpeed: 60,
  acceleration: 20,
  deceleration: 40,
  baseTurnSpeed: 1,
  maxTurnSpeed: 2,
  turnSpeedIncreaseRate: 4,
};
const arena = { x: 0, z: 0, size: 200 };
const FRAME = 1 / 60;

interface Wall {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}
const wall = (ax: number, az: number, bx: number, bz: number): Wall => ({ ax, az, bx, bz });

function distanceToWall(x: number, z: number, w: Wall) {
  const abx = w.bx - w.ax;
  const abz = w.bz - w.az;
  const length = abx * abx + abz * abz;
  const t = length > 0 ? Math.max(0, Math.min(1, ((x - w.ax) * abx + (z - w.az) * abz) / length)) : 0;
  return Math.hypot(x - w.ax - abx * t, z - w.az - abz * t);
}

function nearestWall(x: number, z: number, walls: Wall[]) {
  let nearest = Infinity;
  for (let i = 0; i < walls.length; i++) nearest = Math.min(nearest, distanceToWall(x, z, walls[i]));
  return nearest;
}

function input(overrides: Partial<PilotInput> = {}, walls: Wall[] = []): PilotInput {
  return {
    delta: FRAME,
    x: 0,
    z: 0,
    heading: 0,
    speed: 60,
    vehicle,
    arena,
    outsideTimeRemaining: 5,
    opponents: [],
    cellSize: 2.5,
    isBlocked: (x, z) => nearestWall(x, z, walls) < PROGRAM_CLEARANCE,
    isCellBlocked: (x, z) => nearestWall(x, z, walls) < 2.5,
    ...overrides,
  };
}

// Drives a cycle with the game's own rules: the steering ramps up while held, speed chases its
// target. Returns how the run went.
function drive(seconds: number, state: PilotInput, walls: Wall[], seed: number = 1, eachFrame?: () => void) {
  const pilot = createProgramPilot({ seed });
  let turnSpeed = vehicle.baseTurnSpeed;
  let turning = 0;
  let closest = Infinity;
  let secondsOutside = 0;
  for (let frame = 0; frame < seconds * 60; frame++) {
    const decision = pilot.update(state);
    state.speed =
      state.speed < decision.targetSpeed
        ? Math.min(decision.targetSpeed, state.speed + vehicle.acceleration * FRAME)
        : Math.max(decision.targetSpeed, state.speed - vehicle.deceleration * FRAME);
    if (decision.direction !== 0 && turning !== 0 && turning !== decision.direction) {
      turnSpeed = vehicle.baseTurnSpeed;
      turning = 0;
    } else if (decision.direction !== 0) {
      turning = decision.direction;
      turnSpeed = Math.min(vehicle.maxTurnSpeed, turnSpeed + vehicle.turnSpeedIncreaseRate * FRAME);
      state.heading += turnSpeed * FRAME * decision.direction;
    } else {
      turnSpeed = vehicle.baseTurnSpeed;
      turning = 0;
    }
    state.x -= Math.sin(state.heading) * state.speed * FRAME;
    state.z -= Math.cos(state.heading) * state.speed * FRAME;
    eachFrame?.();
    closest = Math.min(closest, nearestWall(state.x, state.z, walls));
    if (Math.abs(state.x) > arena.size / 2 || Math.abs(state.z) > arena.size / 2) secondsOutside += FRAME;
  }
  return { closest, secondsOutside };
}

it('keeps its line and its speed when nothing is in the way', () => {
  const pilot = createProgramPilot();
  const decision = pilot.update(input({ opponents: [{ x: 0, z: -80, heading: 0, speed: 0 }] }));
  expect(decision.safeTime).toBeGreaterThan(1.5);
  expect(decision.targetSpeed).toBe(vehicle.maxSpeed);
});

it('turns away from a wall across its path, towards the side that is open', () => {
  // Heading 0 drives towards -z, with +x on the right. The wall ahead reaches far to the left
  // and ends just right of the cycle, so only a right turn gets around it.
  const pilot = createProgramPilot();
  const decision = pilot.update(input({}, [wall(-90, -40, 12, -40)]));
  // As on the keyboard, -1 steers right.
  expect(decision.direction).toBe(-1);
  expect(decision.safeTime).toBeGreaterThan(1.5);
});

it('threads a field of walls without touching one or leaving the arena', () => {
  const walls = [
    wall(-60, -50, 20, -50),
    wall(40, -80, 40, 10),
    wall(-70, 20, -10, 60),
    wall(10, 40, 80, 40),
    wall(-40, -20, -40, 0),
  ];
  for (const seed of [1, 2]) {
    const result = drive(15, input({}, walls), walls, seed);
    // The cycle is about 0.8 wide; anything under half of that would have been a crash.
    expect(result.closest).toBeGreaterThan(0.5);
    expect(result.secondsOutside).toBeLessThan(1);
  }
});

it('comes back inside when it finds itself beyond the arena edge', () => {
  const state = input({ x: 0, z: -115, heading: 0, speed: 40, outsideTimeRemaining: 4 });
  const result = drive(4, state, []);
  expect(Math.abs(state.x)).toBeLessThan(arena.size / 2);
  expect(Math.abs(state.z)).toBeLessThan(arena.size / 2);
  expect(result.secondsOutside).toBeLessThan(2.5);
});

it('aims ahead of a moving rival instead of at it', () => {
  // The rival drives along +x (heading -π/2); the pilot approaches from the side.
  const rival: PilotOpponent = { x: -20, z: -60, heading: -Math.PI / 2, speed: 50 };
  const pilot = createProgramPilot();
  const decision = pilot.update(input({ opponents: [rival] }));
  expect(decision.goalX).toBeGreaterThan(rival.x + 10);
  expect(decision.goalZ).toBeCloseTo(rival.z, 5);
});

it('does not drive into the wall a crossing rival is laying', () => {
  // Straight ahead is free right now, but a rival passes left to right just in front.
  const rival: PilotOpponent = { x: -30, z: -50, heading: -Math.PI / 2, speed: 60 };
  const trail = wall(rival.x, rival.z, rival.x, rival.z);
  const state = input({ opponents: [rival] });
  const result = drive(1.5, state, [trail], 1, () => {
    rival.x += rival.speed * FRAME;
    trail.bx = rival.x;
  });
  expect(result.closest).toBeGreaterThan(0.5);
});

it('brakes when boxed in, because a slower cycle turns tighter', () => {
  // A dead-end pocket: walls ahead and on both sides, open only behind.
  const walls = [wall(-14, -30, 14, -30), wall(-14, -30, -14, 30), wall(14, -30, 14, 30)];
  const pilot = createProgramPilot();
  const decision = pilot.update(input({}, walls));
  expect(decision.targetSpeed).toBeLessThan(vehicle.maxSpeed);
  expect(decision.direction).not.toBe(0);
});

it('forgets its plans on reset so a respawn starts clean', () => {
  const pilot = createProgramPilot({ seed: 5 });
  pilot.update(input({}, [wall(-90, -40, 12, -40)]));
  pilot.reset();
  const fresh = createProgramPilot({ seed: 5 });
  // Same seed, same situation: a reset pilot decides exactly like a new one.
  const a = pilot.update(input({ opponents: [{ x: 30, z: -30, heading: 1, speed: 40 }] }));
  const b = fresh.update(input({ opponents: [{ x: 30, z: -30, heading: 1, speed: 40 }] }));
  expect([a.direction, a.targetSpeed, a.goalX, a.goalZ]).toEqual([b.direction, b.targetSpeed, b.goalX, b.goalZ]);
});
