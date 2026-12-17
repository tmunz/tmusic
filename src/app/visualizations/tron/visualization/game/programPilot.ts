export interface PilotVehicle {
  minSpeed: number;
  maxSpeed: number;
  acceleration: number;
  deceleration: number;
  baseTurnSpeed: number;
  maxTurnSpeed: number;
  turnSpeedIncreaseRate: number;
}

export interface PilotArena {
  x: number;
  z: number;
  size: number;
}

export interface PilotOpponent {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface PilotInput {
  delta: number;
  x: number;
  z: number;
  // Yaw in radians; the cycle drives towards (-sin(heading), -cos(heading)).
  heading: number;
  speed: number;
  vehicle: PilotVehicle;
  arena: PilotArena;
  // The outside allowance is only refilled by a respawn, so every excursion spends it for good.
  outsideTimeRemaining: number;
  opponents: readonly PilotOpponent[];
  // True where the cycle would not fit: something solid (a light wall, a building, another
  // cycle) lies within its clearance of this point.
  isBlocked: (x: number, z: number) => boolean;
  // Coarse version for judging open space: is anything solid in the collision cell at this point?
  isCellBlocked: (x: number, z: number) => boolean;
  // Edge length of those cells.
  cellSize: number;
}

export type Steering = -1 | 0 | 1;

export interface PilotDecision {
  // Same convention as the keyboard: 1 turns left, -1 turns right.
  direction: Steering;
  targetSpeed: number;
  goalX: number;
  goalZ: number;
  // x/z pairs along the chosen manoeuvre, for the debug view.
  path: number[];
  // Seconds the chosen manoeuvre survives, at most the planning horizon.
  safeTime: number;
}

export interface PilotOptions {
  difficulty?: number;
  // Gives each program its own temperament and roaming pattern.
  seed?: number;
}

interface Maneuver {
  direction: Steering;
  // How long the turn is held before straightening out.
  steerTime: number;
  // Cruising speed as a fraction of the top speed, and what choosing it costs.
  speed: number;
  cost: number;
}

interface Rollout {
  time: number;
  hit: boolean;
  x: number;
  z: number;
  heading: number;
  outsideTime: number;
  // Number of x/z pairs written to the trace of the path driven.
  traced: number;
}

// Full speed, braking (which tightens the turning circle) and crawling (which buys time when
// boxed in, until the walls around expire).
const SPEED_TIERS = [
  { speed: 1, cost: 0 },
  { speed: 0.45, cost: 0.35 },
  { speed: 0.2, cost: 0.9 },
];
const MANEUVERS: Maneuver[] = [];
for (const tier of SPEED_TIERS) {
  MANEUVERS.push({ direction: 0, steerTime: 0, ...tier });
  for (const steerTime of [0.2, 0.5, 1, Infinity]) {
    MANEUVERS.push({ direction: 1, steerTime, ...tier }, { direction: -1, steerTime, ...tier });
  }
}
const TIER_SIZE = MANEUVERS.length / SPEED_TIERS.length;

// Sampling distances along an imagined path. A thin wall crossing the path lies at most half a
// step from the nearest sample, so both must stay below twice the clearance isBlocked answers
// for (see PROGRAM_CLEARANCE); close by, finer steps also keep the turning arc accurate.
const NEAR_STEP = 1.5;
const FAR_STEP = 1.9;
const NEAR_DISTANCE = 36;
// Nothing within this distance can be reacted to any more.
const SELF_CLEARANCE = 1.5;
const DECISION_INTERVAL = 0.05;
const URGENT_TIME = 0.7;
const URGENT_INTERVAL = 0.03;
const CLEARANCE_RANGE = 32;
const OPPONENT_WALL_MARGIN = 2.5;
// The room around a point that isBlocked should treat as taken: half a cycle's width plus a margin.
export const PROGRAM_CLEARANCE = 1;
const PATH_SAMPLES = 32;
// Room to live in after a manoeuvre: cells reachable from where it ends, counted up to this many
// within a window around that spot. Less than this is a pocket: too small to keep driving in
// until the walls that close it have expired.
const ROOM_CELLS = 400;
const ROOM_WINDOW = 64;
const ROOM_NEIGHBOURS = [1, 0, -1, 0, 0, 1, 0, -1];
const ROAM_REACHED = 35;
// Turning one way for long winds the pilot's own wall around it, and closing that loop from the
// inside is a trap. Net turning is remembered for about as long as a wall lasts (seconds), and
// beyond this much of it (radians) more costs.
const WINDING_MEMORY = 8;
const WINDING_LIMIT = 3.5;

function createRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function distanceToSegmentSquared(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const abx = bx - ax;
  const abz = bz - az;
  const lengthSquared = abx * abx + abz * abz;
  const t = lengthSquared > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lengthSquared)) : 0;
  const dx = px - (ax + abx * t);
  const dz = pz - (az + abz * t);
  return dx * dx + dz * dz;
}

export function createProgramPilot({ difficulty = 1, seed = 1 }: PilotOptions = {}) {
  const random = createRandom(seed);
  const skill = Math.max(0.25, difficulty);
  // How far ahead the pilot thinks, how eager it is to hunt and how far it leads its target.
  const horizon = 0.9 + 0.9 * skill;
  const aggression = (0.8 + random() * 0.5) * Math.min(1.25, skill);
  const lead = 0.85 + random() * 0.5;
  const passSide = random() > 0.5 ? 1 : -1;

  let steer: Steering = 0;
  let turnRate = 0;
  let sinceDecision = Infinity;
  let lastManeuver = 0;
  let targetIndex = -1;
  let winding = 0;
  let lastHeading: number | null = null;
  let roamX = 0;
  let roamZ = 0;
  let roamTime = 0;
  const rollout: Rollout = { time: 0, hit: false, x: 0, z: 0, heading: 0, outsideTime: 0, traced: 0 };
  const trace = new Float64Array(512);
  const values = new Float64Array(MANEUVERS.length);
  const safeTimes = new Float64Array(MANEUVERS.length);
  const roomKnown = new Uint8Array(MANEUVERS.length);
  const roomVisited = new Uint16Array(ROOM_WINDOW * ROOM_WINDOW);
  const roomQueue = new Int16Array(ROOM_CELLS * 8 + 16);
  let roomStamp = 0;
  const scratchPath: number[] = [];
  const decision: PilotDecision = { direction: 0, targetSpeed: 0, goalX: 0, goalZ: 0, path: [], safeTime: 0 };

  const isOutside = (arena: PilotArena, x: number, z: number, margin = 0) =>
    Math.abs(x - arena.x) > arena.size / 2 - margin || Math.abs(z - arena.z) > arena.size / 2 - margin;

  // A rival keeps drawing its wall while the pilot drives: by time t it has covered the stretch
  // from where it is now to where it will be. Crossing that stretch is fatal, crossing in front
  // of it is exactly what the pilot wants to do.
  const crossesOpponent = (input: PilotInput, x: number, z: number, time: number) => {
    for (const opponent of input.opponents) {
      const reach = opponent.speed * time + OPPONENT_WALL_MARGIN;
      const endX = opponent.x - Math.sin(opponent.heading) * reach;
      const endZ = opponent.z - Math.cos(opponent.heading) * reach;
      if (
        distanceToSegmentSquared(x, z, opponent.x, opponent.z, endX, endZ) <
        OPPONENT_WALL_MARGIN * OPPONENT_WALL_MARGIN
      )
        return true;
    }
    return false;
  };

  const simulate = (input: PilotInput, maneuver: Maneuver, recordPath: number[] | null) => {
    const { vehicle, arena } = input;
    const cruise = Math.max(vehicle.minSpeed, vehicle.maxSpeed * maneuver.speed);
    let { x, z, heading, speed } = input;
    let rate = maneuver.direction !== 0 && maneuver.direction === steer ? turnRate : vehicle.baseTurnSpeed;
    // Reversing a turn first bleeds off the old one, during which the cycle goes straight.
    let reversal =
      maneuver.direction !== 0 && steer !== 0 && maneuver.direction !== steer && vehicle.turnSpeedIncreaseRate > 0
        ? (turnRate - vehicle.baseTurnSpeed) / (vehicle.turnSpeedIncreaseRate * 5)
        : 0;
    let time = 0;
    let travelled = 0;
    let outsideTime = 0;
    let hit = false;
    let sample = 0;
    let traced = 0;

    while (time < horizon) {
      const stepDistance = travelled < NEAR_DISTANCE ? NEAR_STEP : FAR_STEP;
      const dt = Math.min(0.1, stepDistance / Math.max(speed, 10));
      speed =
        speed < cruise
          ? Math.min(cruise, speed + vehicle.acceleration * dt)
          : Math.max(cruise, speed - vehicle.deceleration * dt);
      if (time < maneuver.steerTime && maneuver.direction !== 0) {
        if (reversal > 0) reversal -= dt;
        else {
          rate = Math.min(vehicle.maxTurnSpeed, rate + vehicle.turnSpeedIncreaseRate * dt);
          heading += rate * dt * maneuver.direction;
        }
      } else rate = vehicle.baseTurnSpeed;
      x -= Math.sin(heading) * speed * dt;
      z -= Math.cos(heading) * speed * dt;
      time += dt;
      travelled += speed * dt;

      if (travelled > SELF_CLEARANCE && (input.isBlocked(x, z) || crossesOpponent(input, x, z, time))) {
        hit = true;
        break;
      }
      if (isOutside(arena, x, z)) {
        outsideTime += dt;
        // Running out of the allowance ends the run just like a wall does.
        if (outsideTime > input.outsideTimeRemaining - 0.25) {
          hit = true;
          break;
        }
      }
      if (traced < trace.length) {
        trace[traced++] = x;
        trace[traced++] = z;
      }
      if (recordPath && sample++ % 2 === 0 && recordPath.length < PATH_SAMPLES * 2) recordPath.push(x, z);
    }

    rollout.time = Math.min(time, horizon);
    rollout.hit = hit;
    rollout.x = x;
    rollout.z = z;
    rollout.heading = heading;
    rollout.outsideTime = outsideTime;
    rollout.traced = traced;
    return rollout;
  };

  // How much open floor is left where the last simulated manoeuvre ends, as a fraction of
  // ROOM_CELLS. The path driven to get there counts as wall, because by then it will be one:
  // this is what keeps the pilot from spiralling into a pocket it has closed behind itself.
  const roomAtEnd = (input: PilotInput) => {
    const { cellSize, arena } = input;
    const half = ROOM_WINDOW / 2;
    const startX = Math.floor(rollout.x / cellSize);
    const startZ = Math.floor(rollout.z / cellSize);
    if (++roomStamp > 65000) {
      roomVisited.fill(0);
      roomStamp = 1;
    }
    for (let i = 0; i < rollout.traced; i += 2) {
      const dx = Math.floor(trace[i] / cellSize) - startX;
      const dz = Math.floor(trace[i + 1] / cellSize) - startZ;
      if (dx >= -half && dx < half && dz >= -half && dz < half)
        roomVisited[(dz + half) * ROOM_WINDOW + dx + half] = roomStamp;
    }
    roomVisited[half * ROOM_WINDOW + half] = roomStamp;
    roomQueue[0] = 0;
    roomQueue[1] = 0;
    let head = 0;
    let tail = 2;
    let count = 0;
    while (head < tail && count < ROOM_CELLS) {
      const cx = roomQueue[head++];
      const cz = roomQueue[head++];
      count++;
      for (let n = 0; n < 8; n += 2) {
        const dx = cx + ROOM_NEIGHBOURS[n];
        const dz = cz + ROOM_NEIGHBOURS[n + 1];
        // Reaching the edge of the window means this is no pocket.
        if (dx < -half || dx >= half || dz < -half || dz >= half) return 1;
        const index = (dz + half) * ROOM_WINDOW + dx + half;
        if (roomVisited[index] === roomStamp) continue;
        roomVisited[index] = roomStamp;
        const x = (startX + dx + 0.5) * cellSize;
        const z = (startZ + dz + 0.5) * cellSize;
        if (isOutside(arena, x, z) || input.isCellBlocked(x, z)) continue;
        roomQueue[tail++] = dx;
        roomQueue[tail++] = dz;
      }
    }
    return Math.min(1, count / ROOM_CELLS);
  };

  // Free distance straight ahead of a pose, so a manoeuvre that ends nose-first at a wall or at
  // the arena's edge loses to one that ends with room to move.
  const clearanceAhead = (input: PilotInput, x: number, z: number, heading: number) => {
    const stepX = -Math.sin(heading) * FAR_STEP;
    const stepZ = -Math.cos(heading) * FAR_STEP;
    let distance = 0;
    while (distance < CLEARANCE_RANGE) {
      x += stepX;
      z += stepZ;
      if (isOutside(input.arena, x, z) || input.isBlocked(x, z)) break;
      distance += FAR_STEP;
    }
    return distance / CLEARANCE_RANGE;
  };

  const chooseGoal = (input: PilotInput) => {
    const { arena, opponents } = input;
    const inset = Math.min(arena.size / 4, 20);

    // Back inside first: the allowance for being out does not come back.
    if (isOutside(arena, input.x, input.z)) {
      decision.goalX = arena.x;
      decision.goalZ = arena.z;
      return 2.5;
    }

    // Stay on one rival unless another is clearly closer.
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < opponents.length; i++) {
      const distance = Math.hypot(opponents[i].x - input.x, opponents[i].z - input.z) * (i === targetIndex ? 0.75 : 1);
      if (distance < bestDistance && !isOutside(arena, opponents[i].x, opponents[i].z, -15)) {
        best = i;
        bestDistance = distance;
      }
    }
    targetIndex = best;

    if (best < 0) {
      // Nobody to hunt: wander between points well inside the arena.
      // A goal closer than the turning circle can only be orbited, so wander between far points
      // and move on well before reaching one.
      roamTime -= sinceDecision === Infinity ? 0 : sinceDecision;
      if (roamTime <= 0 || Math.hypot(roamX - input.x, roamZ - input.z) < ROAM_REACHED) {
        const range = arena.size / 2 - inset * 1.5;
        for (let attempt = 0; attempt < 8; attempt++) {
          roamX = arena.x + (random() * 2 - 1) * range;
          roamZ = arena.z + (random() * 2 - 1) * range;
          if (Math.hypot(roamX - input.x, roamZ - input.z) > ROAM_REACHED * 2) break;
        }
        roamTime = 4 + random() * 4;
      }
      decision.goalX = roamX;
      decision.goalZ = roamZ;
      return 0.6;
    }

    const target = opponents[best];
    const distance = Math.hypot(target.x - input.x, target.z - input.z);
    let goalX: number;
    let goalZ: number;
    if (target.speed > 3) {
      // Aim past the spot the rival is heading for, to get there first and cut across its nose.
      const time = Math.max(0.25, Math.min(1.8, (distance / Math.max(input.speed, 20)) * lead));
      const ahead = target.speed * time + 6;
      goalX = target.x - Math.sin(target.heading) * ahead;
      goalZ = target.z - Math.cos(target.heading) * ahead;
    } else {
      // A parked rival is fenced in: pass close by, always on the same side, and come around.
      const toTargetX = (target.x - input.x) / Math.max(distance, 0.001);
      const toTargetZ = (target.z - input.z) / Math.max(distance, 0.001);
      goalX = target.x + toTargetX * 14 - toTargetZ * 9 * passSide;
      goalZ = target.z + toTargetZ * 14 + toTargetX * 9 * passSide;
    }
    const limit = arena.size / 2 - inset / 2;
    decision.goalX = Math.max(arena.x - limit, Math.min(arena.x + limit, goalX));
    decision.goalZ = Math.max(arena.z - limit, Math.min(arena.z + limit, goalZ));
    return aggression;
  };

  const plan = (input: PilotInput) => {
    const { vehicle, arena } = input;
    const goalWeight = chooseGoal(input);
    const goalDistance = Math.hypot(decision.goalX - input.x, decision.goalZ - input.z);
    const reach = Math.max(vehicle.maxSpeed * horizon, 1);
    // Leaving the arena is survivable while the allowance lasts, so it only outweighs a crash
    // once that allowance is nearly gone.
    const outsideWeight = 1.5 + 6 / Math.max(input.outsideTimeRemaining, 0.5);

    const score = (index: number) => {
      const maneuver = MANEUVERS[index];
      const result = simulate(input, maneuver, null);
      // Survival dominates; a crash that is imminent is worse than one that leaves time to react.
      let value = (result.time / horizon) * 10 - (result.hit && result.time < 0.4 ? 4 : 0);
      if (!result.hit) value += clearanceAhead(input, result.x, result.z, result.heading) * 2;
      value +=
        ((goalDistance - Math.hypot(decision.goalX - result.x, decision.goalZ - result.z)) / reach) * 2.5 * goalWeight;
      value -= (result.outsideTime / horizon) * outsideWeight;
      if (isOutside(arena, result.x, result.z)) value -= outsideWeight * 0.25;
      // Mild preferences: keep doing what was decided last time, and do not brake without need.
      const wound = Math.abs(winding + result.heading - input.heading);
      if (wound > WINDING_LIMIT) value -= (wound - WINDING_LIMIT) * 1.5;
      if (index === lastManeuver) value += 0.12;
      value -= maneuver.cost;
      return value;
    };

    // Slower tiers are only worth imagining when everything faster runs into trouble.
    let considered = 0;
    let longestSafe = 0;
    for (let i = 0; i < MANEUVERS.length; i++) {
      if (i % TIER_SIZE === 0 && i > 0 && longestSafe >= horizon) break;
      values[i] = score(i);
      safeTimes[i] = rollout.time;
      // A crash has no afterwards to measure room in.
      roomKnown[i] = rollout.hit ? 1 : 0;
      if (rollout.time > longestSafe) longestSafe = rollout.time;
      considered = i + 1;
    }

    // Measuring room is the expensive part, so only the current favourite pays for it; if that
    // costs it the lead, the next favourite is measured, and so on.
    let best = 0;
    for (;;) {
      best = 0;
      for (let i = 1; i < considered; i++) if (values[i] > values[best]) best = i;
      if (roomKnown[best]) break;
      simulate(input, MANEUVERS[best], null);
      values[best] -= (1 - roomAtEnd(input)) * 6;
      roomKnown[best] = 1;
    }
    const bestSafe = safeTimes[best];

    lastManeuver = best;
    const chosen = MANEUVERS[best];
    scratchPath.length = 0;
    simulate(input, chosen, scratchPath);
    decision.path = scratchPath;
    decision.direction = chosen.steerTime > 0 ? chosen.direction : 0;
    decision.targetSpeed = Math.max(vehicle.minSpeed, vehicle.maxSpeed * chosen.speed);
    decision.safeTime = bestSafe;
  };

  return {
    update(input: PilotInput): PilotDecision {
      const delta = Math.max(0, Math.min(input.delta, 0.1));
      // Mirror what the movement code did with the last command, to start rollouts from the
      // turn rate the cycle really has.
      if (steer !== 0 && input.speed !== 0) {
        turnRate = Math.min(
          input.vehicle.maxTurnSpeed,
          Math.max(turnRate, input.vehicle.baseTurnSpeed) + input.vehicle.turnSpeedIncreaseRate * delta
        );
      } else turnRate = input.vehicle.baseTurnSpeed;

      if (lastHeading !== null) {
        winding = winding * Math.exp(-delta / WINDING_MEMORY) + (input.heading - lastHeading);
      }
      lastHeading = input.heading;

      sinceDecision += delta;
      // Think a few times per reaction time, more often while the plan has an end in sight, and
      // on every frame once that end is close.
      const interval =
        decision.safeTime >= horizon
          ? DECISION_INTERVAL / skill
          : decision.safeTime > URGENT_TIME
          ? URGENT_INTERVAL
          : 0;
      if (sinceDecision >= interval) {
        const previous = steer;
        plan(input);
        sinceDecision = 0;
        steer = decision.direction;
        if (steer !== previous) turnRate = input.vehicle.baseTurnSpeed;
      }
      return decision;
    },
    reset() {
      steer = 0;
      turnRate = 0;
      sinceDecision = Infinity;
      lastManeuver = 0;
      targetIndex = -1;
      roamTime = 0;
      winding = 0;
      lastHeading = null;
      decision.direction = 0;
      decision.targetSpeed = 0;
      decision.safeTime = 0;
    },
  };
}

export type ProgramPilot = ReturnType<typeof createProgramPilot>;
