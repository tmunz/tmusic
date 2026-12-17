import { RefObject, useCallback, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import { VehicleHandle } from '../object/vehicle/Vehicle';
import { ControlsState } from '../userInput/useUserInput';
import { CollisionObject, useCollision } from '../collision/CollisionContext';
import { useTronStore } from '../state/TronStore';
import { getVehicle } from './battleRoster';
import { createProgramPilot, PilotInput, PilotOpponent, PROGRAM_CLEARANCE } from './programPilot';

interface ProgramControlsParams {
  characterId: string;
  characterRef: RefObject<VehicleHandle | null>;
  difficulty?: number;
}

export interface ProgramPilotDebugInfo {
  // Points along the manoeuvre the program has settled on.
  checkedCells: Vector3[];
  forwardDirection: Vector3 | null;
}

export interface ProgramControlsDebugInfo {
  targetPositionRef: RefObject<Vector3 | null>;
  debugInfo: RefObject<ProgramPilotDebugInfo | null>;
}

// A program's own wall only becomes an obstacle to it once it has left it this far behind.
const OWN_WALL_IGNORE_DISTANCE = 2;

function seedFromId(id: string) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
}

// Feeds a program pilot with what it can see and turns its decision into the same controls a
// keyboard produces: steer left/right or not at all, speed up or slow down.
export const useProgramControls = ({
  characterId,
  characterRef,
  difficulty = 1,
}: ProgramControlsParams): [(delta: number) => ControlsState, ProgramControlsDebugInfo] => {
  const { isCellOccupied, isAreaOccupied, getCellSize } = useCollision();
  const targetPositionRef = useRef(new Vector3());
  const debugInfoRef = useRef<ProgramPilotDebugInfo>({ checkedCells: [], forwardDirection: new Vector3() });
  const pathPoints = useRef<Vector3[]>([]);
  const pilot = useMemo(
    () => createProgramPilot({ difficulty, seed: seedFromId(characterId) }),
    [characterId, difficulty]
  );

  // Everything the pilot is handed is reused from frame to frame.
  const view = useMemo(() => {
    const opponents: PilotOpponent[] = [];
    const input: PilotInput = {
      delta: 0,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      vehicle: {
        minSpeed: 0,
        maxSpeed: 0,
        acceleration: 0,
        deceleration: 0,
        baseTurnSpeed: 0,
        maxTurnSpeed: 0,
        turnSpeedIncreaseRate: 0,
      },
      arena: { x: 0, z: 0, size: 0 },
      outsideTimeRemaining: 0,
      opponents,
      cellSize: getCellSize(),
      isBlocked: (x, z) => isAreaOccupied(x, z, PROGRAM_CLEARANCE, isOwn),
      isCellBlocked: (x, z) => isCellOccupied(x, z, isOwn),
    };
    // The cycle itself and the stretch of wall it has only just laid are not in its way.
    const isOwn = (object: CollisionObject) => {
      if (object.playerId !== characterId) return false;
      if (object.type !== 'wall') return true;
      const dx = object.position.x - input.x;
      const dz = object.position.z - input.z;
      return dx * dx + dz * dz < OWN_WALL_IGNORE_DISTANCE * OWN_WALL_IGNORE_DISTANCE;
    };
    const controls: ControlsState = { direction: 0, acceleration: 0, camera: 0 };
    return { input, opponents, opponentPool: [] as PilotOpponent[], controls };
  }, [characterId, getCellSize, isAreaOccupied, isCellOccupied]);

  const getProgramControls = useCallback(
    (delta: number): ControlsState => {
      const { input, opponents, opponentPool, controls } = view;
      controls.direction = 0;
      controls.acceleration = 0;
      const vehicle = characterRef.current?.getObject();
      const params = characterRef.current?.getParams();
      const tron = useTronStore.getState();
      const character = tron.characters[characterId];
      if (!vehicle || !params || !character) return controls;
      if (character.isDisintegrated) {
        // A respawn starts somewhere else, facing elsewhere: nothing remembered still applies.
        pilot.reset();
        return controls;
      }

      input.delta = delta;
      input.x = vehicle.position.x;
      input.z = vehicle.position.z;
      input.heading = vehicle.rotation.y;
      input.speed = character.speed.actual;
      input.vehicle = params;
      input.arena.x = tron.game.position.x;
      input.arena.z = tron.game.position.z;
      input.arena.size = tron.game.battlegroundSize;
      input.outsideTimeRemaining = tron.game.players[characterId]?.outsideTimeRemaining ?? 0;

      opponents.length = 0;
      for (const id in tron.game.players) {
        if (id === characterId) continue;
        const other = tron.characters[id];
        const object = getVehicle(id);
        if (!other || other.isDisintegrated || !object) continue;
        const opponent = (opponentPool[opponents.length] ??= { x: 0, z: 0, heading: 0, speed: 0 });
        opponent.x = object.position.x;
        opponent.z = object.position.z;
        opponent.heading = object.rotation.y;
        opponent.speed = other.speed.actual;
        opponents.push(opponent);
      }

      const decision = pilot.update(input);

      targetPositionRef.current.set(decision.goalX, vehicle.position.y, decision.goalZ);
      const debug = debugInfoRef.current;
      debug.checkedCells.length = 0;
      for (let i = 0; i < decision.path.length; i += 2) {
        const point = (pathPoints.current[i / 2] ??= new Vector3());
        debug.checkedCells.push(point.set(decision.path[i], vehicle.position.y, decision.path[i + 1]));
      }
      debug.forwardDirection?.set(
        input.x - Math.sin(input.heading) * input.cellSize * 3,
        vehicle.position.y,
        input.z - Math.cos(input.heading) * input.cellSize * 3
      );

      controls.direction = decision.direction;
      // The speed controls move the target speed, like holding W or S does.
      const targetSpeed = character.speed.target;
      controls.acceleration =
        decision.targetSpeed > targetSpeed + 0.5 ? 1 : decision.targetSpeed < targetSpeed - 0.5 ? -1 : 0;
      return controls;
    },
    [characterId, characterRef, pilot, view]
  );

  return [getProgramControls, { targetPositionRef, debugInfo: debugInfoRef }];
};
