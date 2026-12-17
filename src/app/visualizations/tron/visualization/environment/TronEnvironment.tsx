import { useMemo } from 'react';
import { GridSparks } from './GridSparks';
import { TronGround } from './TronGround';
import { TronBuildings } from './building/TronBuildings';
import { TronSkyBox } from './TronSkyBox';
import { useTronStore } from '../state/TronStore';
import { Mode } from '../state/TronState';
import { TronLightningEnvironment } from './TronLightningEnvironment';

interface TronEnvironmentProps {
  tileSize: number;
  viewDistance?: number;
}

// The world around the camera. Everything in here follows the camera on its own, per frame,
// so crossing a tile boundary never re-renders this component.
export const TronEnvironment = ({ tileSize, viewDistance = 0 }: TronEnvironmentProps) => {
  const mode = useTronStore(state => state.mode);
  const gamePosition = useTronStore(state => state.game.position);
  const battlegroundSize = useTronStore(state => state.game.battlegroundSize);
  const arena = useMemo(
    () =>
      mode === Mode.LIGHTCYCLE_BATTLE ? { x: gamePosition.x, z: gamePosition.z, size: battlegroundSize } : undefined,
    [mode, gamePosition, battlegroundSize]
  );

  return (
    <>
      <TronLightningEnvironment />
      <TronSkyBox />
      <TronBuildings tileSize={tileSize} viewDistance={viewDistance} arena={arena} />
      <TronGround tileSize={tileSize} viewDistance={viewDistance} arena={arena} sectionSize={5} fadeDistance={400} />
      <GridSparks
        tileSize={tileSize}
        viewDistance={viewDistance}
        countPerTile={3}
        color="#55ffff"
        speed={0.2}
        cellSize={5}
        turnProbability={0.1}
      />
    </>
  );
};
