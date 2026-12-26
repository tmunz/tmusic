import { useGLTF } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { GLTF } from 'three-stdlib';

export interface Lockheed10Props {
  scale?: number;
  rotation?: [number, number, number];
  speed?: number;
  landingGear?: boolean;
}

// colour of the skin of the airplane, and what its (mid-grey) textures are multiplied with to get there
const SKIN_COLOR = new Color(0.8, 0.77, 0.69);
const SKIN_TINT = new Color(1.62, 1.56, 1.4);

export const Lockheed10 = ({ scale = 1, rotation = [0, 0, 0], speed = 20, landingGear = false }: Lockheed10Props) => {
  const LANDING_GEAR_ROTATION_SPEED = 1.0;
  const LANDING_GEAR_RETRACTED_ROTATION = 1.4;

  // drei caches the model, so this is the same scene on every render
  const model = (useGLTF(require('./assets/lockheed10.glb')) as GLTF).scene;
  const propellersRef = useRef<Object3D[]>([]);
  const landingGearRef = useRef<Object3D[]>([]);
  const currentLandingGearRotation = useRef<number>(LANDING_GEAR_RETRACTED_ROTATION);

  useEffect(() => {
    if (!model) return;
    const propellers: Object3D[] = [];
    const landingGear: Object3D[] = [];
    model.traverse(child => {
      // The model is painted a flat mid-grey. On the cover, the airplane is polished metal that shines
      // cream-white in the sun: lighten its skin (the parts that carry a texture, and the tailplane).
      const material = (child as Mesh).material as MeshStandardMaterial | undefined;
      if (material?.isMeshStandardMaterial && (material.map || material.name.startsWith('tail'))) {
        material.color.copy(material.map ? SKIN_TINT : SKIN_COLOR);
        material.roughness = 0.4;
        material.metalness = 0.1;
      }
      if (child.name.toLowerCase().includes('propeller')) {
        propellers.push(child);
      }
      if (child.name.toLowerCase().includes('landing-gear')) {
        landingGear.push(child);
      }
    });
    propellersRef.current = propellers;
    landingGearRef.current = landingGear;
  }, [model]);

  useFrame((state, delta) => {
    const rotationSpeed = speed * 50;
    propellersRef.current.forEach(propeller => {
      propeller.rotation.z += rotationSpeed * delta;
    });

    const targetRotation = landingGear ? 0 : LANDING_GEAR_RETRACTED_ROTATION;
    currentLandingGearRotation.current +=
      (targetRotation - currentLandingGearRotation.current) * LANDING_GEAR_ROTATION_SPEED * delta;

    landingGearRef.current.forEach(gear => {
      gear.rotation.x = currentLandingGearRotation.current;
    });
  });

  return <primitive object={model} scale={scale * 0.3} rotation={[rotation[0], rotation[1] + Math.PI, rotation[2]]} />;
};
