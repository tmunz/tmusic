import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Cloud, Clouds } from '@react-three/drei';
import { Color, SRGBColorSpace, Vector3 } from 'three';
import { useReferenceObject } from '../../../../utils/ReferenceObjectContext';
import { createDummySampleProvider, SampleProvider } from '../../../../sampleProvider/SampleProvider';
import { random } from '../../../../utils/Random';
import { useSampleProviderActive } from '../../../../sampleProvider/useSampleProviderActive';

// The colours of the cover painting: cream where the sun (on the right) lights the tops, blue-grey away from it
// and in the shadows, and the pale gold of the haze towards the horizon.
const LIT_BY_SUN = new Color().setRGB(1.0, 0.88, 0.62, SRGBColorSpace);
const LIT_BY_SKY = new Color().setRGB(0.5, 0.62, 0.74, SRGBColorSpace);
const HAZE = new Color().setRGB(1.0, 0.9, 0.74, SRGBColorSpace);
// the base of a cloud against its top
const SHADOW = '#56575f';
const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export interface SampleCloudFieldProps {
  position?: [number, number, number];
  size?: number;
  sampleProvider?: SampleProvider;
  heightScale?: number;
}

export const SampleCloudField = ({
  position = [0, 0, 0],
  size = 1000,
  sampleProvider,
  heightScale = 1,
}: SampleCloudFieldProps) => {
  const isActive = useSampleProviderActive(sampleProvider ?? createDummySampleProvider(1, 1));

  const groupRef = useRef<any>(null);
  const { referenceObjectRef } = useReferenceObject();
  const cloudRefs = useRef<any[]>([]);
  const cloudMaterialRefs = useRef<any[]>([]);
  const gridSize = 10;
  const itemSize = size / gridSize;

  const cloudGrid = useMemo(() => {
    const clouds = [];
    for (let x = 0; x < gridSize; x++) {
      for (let z = 0; z < gridSize; z++) {
        const normalizedX = x / (gridSize - 1);
        const normalizedZ = z / (gridSize - 1);
        clouds.push({
          id: `${x}-${z}`,
          x,
          z,
          posX: (normalizedX - 0.5) * size + random(x * gridSize + z) * itemSize,
          posZ: (normalizedZ - 0.5) * size + random(0.1 + (x * gridSize + z)) * itemSize,
          normalizedX,
          normalizedZ,
        });
      }
    }
    return clouds;
  }, [gridSize, size]);

  useFrame(() => {
    if (!groupRef.current || !referenceObjectRef.current) return;

    const worldPos = new Vector3();
    referenceObjectRef.current.getWorldPosition(worldPos);

    const offsetX = worldPos.x - position[0];
    const offsetZ = worldPos.z - position[2];

    cloudRefs.current.forEach((cloudRef, index) => {
      if (!cloudRef) return;
      const cloud = cloudGrid[index];

      const newX = cloud.posX - offsetX;
      const newZ = cloud.posZ - offsetZ;
      cloudRef.position.x = ((((newX + size / 2) % size) + size) % size) - size / 2;
      cloudRef.position.z = ((((newZ + size / 2) % size) + size) % size) - size / 2;

      const normalizedX = (cloudRef.position.x + size / 2) / size;
      const normalizedZ = (cloudRef.position.z + size / 2) / size;

      const zDistance = cloudRef.position.z + size / 2;
      const fadeThreshold = size * 0.8;
      const opacity = Math.min(1, Math.max(0, zDistance / fadeThreshold));

      let sampleValue = 0;

      if (sampleProvider) {
        const sampleSize = sampleProvider.sampleSize;
        const frameSize = sampleProvider.frameSize;
        const sampleIndex = Math.max(0, Math.floor(normalizedZ * (sampleSize - 1)));
        const frequencyIndex = Math.max(0, Math.floor(normalizedX * (frameSize - 1)));
        sampleValue = sampleProvider.get(sampleIndex)[frequencyIndex];
      }

      if (cloudMaterialRefs.current[index]) {
        // the sun stands on the right: warm light there, the cool light of the sky on the left
        const towardsSun = smoothstep(0.2, 0.9, normalizedX);
        // near the camera on the left lies the storm, far away everything dissolves in the haze
        const storm = (1 - towardsSun) * smoothstep(0.35, 1, normalizedZ);
        const haze = Math.pow(1 - normalizedZ, 2) * 0.7;
        cloudMaterialRefs.current[index].forEach((material: any) => {
          material.opacity = opacity;
          material.color
            .copy(LIT_BY_SKY)
            .lerp(LIT_BY_SUN, towardsSun)
            .multiplyScalar((1.15 + 1.5 * towardsSun) * (1 - 0.65 * storm) * 2.7)
            .lerp(HAZE, haze);
        });
      }

      // (positionDisformation(normalizedX, normalizedZ)
      cloudRef.position.y = -itemSize + (1 - normalizedZ) * -position[1] + Math.pow(sampleValue, 4) * 200 * heightScale;
    });

    groupRef.current.position.set(worldPos.x + position[0], position[1], worldPos.z + position[2]);
  });

  return (
    <group ref={groupRef} position={position}>
      {cloudGrid.map((cloud, index) => (
        <group
          key={cloud.id}
          position={[cloud.posX, -itemSize, cloud.posZ]}
          ref={el => {
            cloudRefs.current[index] = el;
            if (el && el.children[0]) {
              const materials: any[] = [];
              el.children[0].traverse((child: any) => {
                if (child.material) {
                  child.material.transparent = true;
                  materials.push(child.material);
                }
              });
              cloudMaterialRefs.current[index] = materials;
            }
          }}
        >
          <Clouds>
            {/* the body of the cloud, in its own shadow ... */}
            <Cloud
              seed={index}
              segments={2}
              concentrate="inside"
              bounds={[itemSize, 1, itemSize]}
              opacity={0.5}
              speed={isActive ? 0.2 : 0}
              color={SHADOW}
              volume={itemSize * 0.2}
              smallestVolume={itemSize * 0.1}
              growth={0.5}
            />
            {/* ... and the billows on top of it, which catch the light */}
            <Cloud
              seed={index + 1000}
              position={[itemSize * 0.15, itemSize * 0.3, 0]}
              segments={4}
              concentrate="inside"
              bounds={[itemSize * 0.8, 1, itemSize * 0.8]}
              opacity={0.75}
              speed={isActive ? 0.2 : 0}
              color="#dcdcdf"
              volume={itemSize * 0.13}
              smallestVolume={itemSize * 0.07}
              growth={0.5}
            />
            {/* ... and their crests, which stand in the full light */}
            <Cloud
              seed={index + 2000}
              position={[itemSize * 0.2, itemSize * 0.42, 0]}
              segments={4}
              concentrate="inside"
              bounds={[itemSize * 0.7, 1, itemSize * 0.7]}
              opacity={0.9}
              speed={isActive ? 0.2 : 0}
              color="#ffffff"
              volume={itemSize * 0.13}
              smallestVolume={itemSize * 0.08}
              growth={0.5}
            />
          </Clouds>
        </group>
      ))}
    </group>
  );
};
