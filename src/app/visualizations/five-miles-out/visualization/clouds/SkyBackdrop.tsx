import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Matrix4, ShaderMaterial, Vector2, Vector3 } from 'three';
import { useReferenceObject } from '../../../../utils/ReferenceObjectContext';
import { useWorleyNoise3D } from '../../../../utils/noise/useWorleyNoise3D';
import { fullscreenVertexShader, NOISE_SIZE, skyFragmentShader, skyLayerOffset } from './cloudScapeShader';

// one triangle that covers the whole screen
export const createFullscreenTriangle = () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return geometry;
};

/**
 * The sky of the cover painting behind everything else in the scene.
 * The volumetric clouds bring the same sky along, because they have to blend into it.
 */
export const SkyBackdrop = () => {
  const { referenceObjectRef } = useReferenceObject();
  const noise = useWorleyNoise3D(NOISE_SIZE);

  const { geometry, material } = useMemo(
    () => ({
      geometry: createFullscreenTriangle(),
      material: new ShaderMaterial({
        uniforms: {
          uNoise: { value: null },
          uStreakOffset: { value: new Vector2() },
          uCameraWorld: { value: new Matrix4() },
          uProjectionInverse: { value: new Matrix4() },
        },
        vertexShader: fullscreenVertexShader,
        fragmentShader: skyFragmentShader,
        depthTest: false,
        depthWrite: false,
      }),
    }),
    []
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  const referencePosition = useMemo(() => new Vector3(), []);

  useFrame(({ camera, clock }) => {
    referenceObjectRef.current?.getWorldPosition(referencePosition);
    camera.updateMatrixWorld();
    material.uniforms.uNoise.value = noise;
    material.uniforms.uStreakOffset.value.set(
      ...skyLayerOffset(referencePosition.x, referencePosition.z, clock.elapsedTime)
    );
    material.uniforms.uCameraWorld.value.copy(camera.matrixWorld);
    material.uniforms.uProjectionInverse.value.copy(camera.projectionMatrixInverse);
  });

  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-1000} />;
};
