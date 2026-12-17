import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Group, Mesh, Vector3 } from 'three';
import { useCollision } from '../../collision/CollisionContext';
import { getCollisionObjectData } from '../../collision/CollisionObjectDataProvider';
import { useWireframeCreate } from '../../object/useWireframeCreate';
import { drawOnceToWarmUp } from '../../object/warmUpShaders';
import { BuildingArea } from './generateBuildings';
import { updateBuildingBattleFade } from './buildingBattleMaterial';
import { useTronStore } from '../../state/TronStore';
import { Mode } from '../../state/TronState';
import {
  BuildingTemplate,
  cloneBuildingModel,
  createBuildingLibrary,
  disposeBuildingLibrary,
  getTilesAround,
  placeBuildings,
  shareBuildingMaterials,
} from './buildingLibrary';

interface TronBuildingsProps {
  tileSize: number;
  viewDistance: number;
  arena?: BuildingArea;
}

const BuildingInstance = memo(function BuildingInstance({
  id,
  x,
  z,
  template,
}: {
  id: string;
  x: number;
  z: number;
  template: BuildingTemplate;
}) {
  const { registerObject, unregisterObject } = useCollision();
  const model = useMemo(() => cloneBuildingModel(template.model), [template]);
  const preparedWireframe = useMemo(() => cloneBuildingModel(template.wireframe), [template]);
  const animation = useWireframeCreate({
    color: '#00ddee',
    revealDuration: 0.7,
    holdDuration: 0.1,
    fadeDuration: 0.6,
    onComplete: () => {
      shareBuildingMaterials(model, template.model);
      disposePrivateMaterials(preparedWireframe, template.wireframe);
    },
  });

  useEffect(() => {
    animation.startCreate(model, preparedWireframe);
    // Start once per placement. Animation state updates must not restart the reveal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, preparedWireframe]);

  useFrame((_state, delta) => {
    if (animation.isAnimating) animation.animate(delta);
  });

  useEffect(() => {
    const ids = template.sections.map((section, index) => {
      const sectionId = `${id}-${index}`;
      registerObject(
        getCollisionObjectData({
          id: sectionId,
          boundingBox: new Box3().setFromCenterAndSize(new Vector3(), new Vector3(...section.size)),
          position: new Vector3(section.position[0] + x, section.position[1], section.position[2] + z),
          rotation: [0, 0, 0],
          type: 'worldObject',
        })
      );
      return sectionId;
    });
    return () => ids.forEach(unregisterObject);
  }, [id, x, z, template, registerObject, unregisterObject]);

  useEffect(
    () => () => {
      // Clones share library geometry and outline materials; only mesh materials can be private.
      disposePrivateMaterials(model, template.model);
      disposePrivateMaterials(preparedWireframe, template.wireframe);
    },
    [model, preparedWireframe, template]
  );

  return (
    <group position={[x, 0, z]} dispose={null}>
      <primitive object={model} visible={animation.showChildren} />
      {animation.wireframe && <primitive object={animation.wireframe} />}
    </group>
  );
});

function disposePrivateMaterials(clone: Group, template: Group) {
  clone.children.forEach((child, index) => {
    const source = template.children[index];
    if (!(child instanceof Mesh) || (source instanceof Mesh && child.material === source.material)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach(material => material.dispose());
  });
}

export function TronBuildings({ tileSize, viewDistance, arena }: TronBuildingsProps) {
  const library = useMemo(createBuildingLibrary, []);
  // Only this component re-renders when the camera enters another tile.
  const [cameraTile, setCameraTile] = useState({ x: 0, z: 0 });
  const currentTile = useRef(cameraTile);
  const placements = useMemo(
    () => placeBuildings(getTilesAround(cameraTile.x, cameraTile.z, viewDistance), tileSize, library, arena),
    [cameraTile, viewDistance, tileSize, library, arena]
  );
  const { gl, scene } = useThree();
  useFrame(({ camera }, delta) => {
    const x = Math.floor(camera.position.x / tileSize);
    const z = Math.floor(camera.position.z / tileSize);
    if (x !== currentTile.current.x || z !== currentTile.current.z) {
      currentTile.current = { x, z };
      setCameraTile(currentTile.current);
    }
    updateBuildingBattleFade(library[0].battleMix, useTronStore.getState().mode === Mode.LIGHTCYCLE_BATTLE, delta);
  });

  useLayoutEffect(() => {
    // Upload every reusable model and compile its solid, fade, and reveal shaders at startup.
    // Subsequent tile changes only add placements referencing these GPU resources.
    drawOnceToWarmUp(
      gl,
      scene,
      library.map(template => {
        const models = new Group();
        models.add(template.model.clone(true), template.wireframe.clone(true));
        models.add(new Mesh(template.geometry.bodies, template.fadeMaterial));
        return models;
      })
    );
  }, [gl, scene, library]);

  useEffect(() => () => disposeBuildingLibrary(library), [library]);

  return (
    <>
      {placements.map(placement => (
        <BuildingInstance key={placement.id} {...placement} />
      ))}
    </>
  );
}
