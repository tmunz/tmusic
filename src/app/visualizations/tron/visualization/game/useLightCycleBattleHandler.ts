import { Object3D } from 'three';
import { useTronStore } from '../state/TronStore';
import { Mode } from '../state/TronState';
import { useCollision } from '../collision/CollisionContext';

// A spawn point is good when nothing is on it and the way ahead is free for this far.
const SPAWN_CLEARANCE = 4;
const SPAWN_RUNWAY = 45;
const SPAWN_ATTEMPTS = 12;

export interface useLightCycleBattleHandlerParams {
  onDisintegration?: () => void;
}

export const useLightCycleBattleHandler = ({ onDisintegration }: useLightCycleBattleHandlerParams = {}) => {
  const updatePlayerBattlegroundStatus = useTronStore(state => state.updatePlayerBattlegroundStatus);
  const updatePlayerOutsideTimer = useTronStore(state => state.updatePlayerOutsideTimer);
  const getPlayer = useTronStore(state => state.getPlayer);
  const getTronState = useTronStore.getState;
  const mode = useTronStore(state => state.mode);
  const gamePosition = useTronStore(state => state.game.position);
  const battlegroundSize = useTronStore(state => state.game.battlegroundSize);
  const { isAreaOccupied } = useCollision();

  const checkBattlegroundStatus = (object: Object3D, playerId: string, delta: number) => {
    const player = getPlayer(playerId);
    if (!player || mode !== Mode.LIGHTCYCLE_BATTLE) return;

    const battlefieldPos = gamePosition;
    const bgSize = battlegroundSize;

    const isInside =
      object.position.x >= battlefieldPos.x - bgSize / 2 &&
      object.position.x <= battlefieldPos.x + bgSize / 2 &&
      object.position.z >= battlefieldPos.z - bgSize / 2 &&
      object.position.z <= battlefieldPos.z + bgSize / 2;

    if (isInside !== player.insideBattleground) {
      updatePlayerBattlegroundStatus(playerId, isInside);
    }
    if (!isInside) {
      const timeRemaining = player.outsideTimeRemaining;
      updatePlayerOutsideTimer(playerId, delta);

      if (timeRemaining <= delta) {
        onDisintegration?.();
      }
    }
  };

  const getBattlegroundSpawnPosition = () => {
    const state = getTronState();
    const battlegroundSize = state.game.battlegroundSize;
    const tileSize = state.world.tileSize;
    const gamePos = state.game.position;
    const tilesPerSide = Math.floor((battlegroundSize * 0.8) / tileSize);

    // Light walls criss-cross the arena, so look for a spot that does not end the next run at
    // once: try a few and keep the one with the longest free stretch ahead.
    let spawn = { x: gamePos.x, z: gamePos.z, angle: 0 };
    // Below any real result, so the first candidate is kept even if it turns out to be taken.
    let longestRunway = -Infinity;
    for (let attempt = 0; attempt < SPAWN_ATTEMPTS && longestRunway < SPAWN_RUNWAY; attempt++) {
      const randomTileX = Math.floor((Math.random() - 0.5) * tilesPerSide);
      const randomTileZ = Math.floor((Math.random() - 0.5) * tilesPerSide);
      const x = gamePos.x + randomTileX * tileSize + tileSize / 2;
      const z = gamePos.z + randomTileZ * tileSize + tileSize / 2;
      const angle = Math.atan2(gamePos.x - x, gamePos.z - z) + Math.PI;

      let runway = -1;
      if (!isAreaOccupied(x, z, SPAWN_CLEARANCE)) {
        const forwardX = -Math.sin(angle);
        const forwardZ = -Math.cos(angle);
        runway = 0;
        while (
          runway < SPAWN_RUNWAY &&
          !isAreaOccupied(
            x + forwardX * (runway + SPAWN_CLEARANCE),
            z + forwardZ * (runway + SPAWN_CLEARANCE),
            SPAWN_CLEARANCE / 2
          )
        )
          runway += SPAWN_CLEARANCE;
      }
      if (runway > longestRunway) {
        longestRunway = runway;
        spawn = { x, z, angle };
      }
    }

    return {
      position: { x: spawn.x, y: gamePos.y, z: spawn.z },
      rotation: { x: 0, y: spawn.angle, z: 0 },
    };
  };

  return {
    checkBattlegroundStatus,
    getBattlegroundSpawnPosition,
  };
};
