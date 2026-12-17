import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Group, ShaderMaterial, Vector2, Vector3 } from 'three';
import { BuildingArea } from './building/generateBuildings';

interface TronGroundProps {
  tileSize: number;
  viewDistance: number;
  arena?: BuildingArea;
  sectionSize?: number;
  sectionThickness?: number;
  fadeDistance?: number;
  fadeStrength?: number;
  sectionColor?: string;
  cellColor?: string;
  outsideSectionColor?: string;
  outsideCellColor?: string;
}

const FLOOR_SIZE = 2200;
const FLOOR_SEGMENTS = 22;

// The origin of everything that follows the camera, snapped to whole tiles so world-aligned
// patterns keep their phase and shader coordinates stay small however far the rider travels.
export function getGroundOrigin(x: number, z: number, tileSize: number, target: Vector3) {
  return target.set((Math.floor(x / tileSize) + 0.5) * tileSize, 0, (Math.floor(z / tileSize) + 0.5) * tileSize);
}

// One camera-following plane replaces a grid mesh per tile: the lines are derived from the
// position in the shader, so moving the plane never moves them.
export function createGroundMaterial() {
  return new ShaderMaterial({
    transparent: true,
    uniforms: {
      sectionSize: { value: 5 },
      sectionThickness: { value: 2 },
      fadeDistance: { value: 400 },
      fadeStrength: { value: 5 },
      sectionColor: { value: new Color() },
      cellColor: { value: new Color() },
      outsideSectionColor: { value: new Color() },
      outsideCellColor: { value: new Color() },
      gridOffset: { value: new Vector2() },
      fadeOrigin: { value: new Vector2() },
      // Arena center relative to the plane, and its half size. A half size of 0 means "no arena".
      arena: { value: new Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vGround;
      void main() {
        // The plane lies flat (rotated -90° around x), so its local y points to -z.
        vGround = vec2(position.x, -position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vGround;
      uniform float sectionSize;
      uniform float sectionThickness;
      uniform float fadeDistance;
      uniform float fadeStrength;
      uniform vec3 sectionColor;
      uniform vec3 cellColor;
      uniform vec3 outsideSectionColor;
      uniform vec3 outsideCellColor;
      uniform vec2 gridOffset;
      uniform vec2 fadeOrigin;
      uniform vec3 arena;

      void main() {
        vec2 r = (vGround + gridOffset) / sectionSize;
        vec2 grid = abs(fract(r - 0.5) - 0.5) / fwidth(r);
        float line = 1.0 - min(min(grid.x, grid.y) + 1.0 - sectionThickness, 1.0);
        float fade = 1.0 - min(distance(fadeOrigin, vGround) / fadeDistance, 1.0);
        float alpha = line * pow(fade, fadeStrength);
        alpha = mix(0.75 * alpha, alpha, line);
        if (alpha <= 0.0) discard;

        vec2 fromArena = abs(vGround - arena.xy);
        float inside = arena.z > 0.0 ? step(fromArena.x, arena.z) * step(fromArena.y, arena.z) : 1.0;
        vec3 lineColor = mix(outsideSectionColor, sectionColor, inside);
        vec3 baseColor = mix(outsideCellColor, cellColor, inside);
        gl_FragColor = vec4(mix(baseColor, lineColor, min(1.0, sectionThickness * line)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export const TronGround = ({
  tileSize,
  viewDistance,
  arena,
  sectionSize = 5,
  sectionThickness = 2,
  fadeDistance = 400,
  fadeStrength = 5,
  sectionColor = '#004444',
  cellColor = '#000000',
  outsideSectionColor = '#440000',
  outsideCellColor = '#330000',
}: TronGroundProps) => {
  const groupRef = useRef<Group>(null);
  const material = useMemo(createGroundMaterial, []);
  const size = (viewDistance * 2 + 1) * tileSize;

  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    const uniforms = material.uniforms;
    uniforms.sectionSize.value = sectionSize;
    uniforms.sectionThickness.value = sectionThickness;
    uniforms.fadeDistance.value = fadeDistance;
    uniforms.fadeStrength.value = fadeStrength;
    uniforms.sectionColor.value.set(sectionColor);
    uniforms.cellColor.value.set(cellColor);
    uniforms.outsideSectionColor.value.set(outsideSectionColor);
    uniforms.outsideCellColor.value.set(outsideCellColor);
  }, [
    material,
    sectionSize,
    sectionThickness,
    fadeDistance,
    fadeStrength,
    sectionColor,
    cellColor,
    outsideSectionColor,
    outsideCellColor,
  ]);

  useFrame(({ camera }) => {
    const group = groupRef.current;
    if (!group) return;
    const origin = getGroundOrigin(camera.position.x, camera.position.z, tileSize, group.position);
    const uniforms = material.uniforms;
    // Lines sit on world multiples of the section size, wherever the plane currently is.
    uniforms.gridOffset.value.set(
      ((origin.x % sectionSize) + sectionSize) % sectionSize,
      ((origin.z % sectionSize) + sectionSize) % sectionSize
    );
    uniforms.fadeOrigin.value.set(camera.position.x - origin.x, camera.position.z - origin.z);
    if (arena) uniforms.arena.value.set(arena.x - origin.x, arena.z - origin.z, arena.size / 2);
    else uniforms.arena.value.set(0, 0, 0);
  });

  return (
    <group ref={groupRef}>
      {/* Drawn before every other transparent object, as the per-tile grids used to be. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={material} frustumCulled={false} renderOrder={-1}>
        <planeGeometry args={[size, size]} />
      </mesh>
      {/* The black floor just below the grid. It travels with the camera, so it only has to reach
          past the far plane; and it is cut into small quads, because depth interpolated across
          a few enormous triangles is too imprecise to stay reliably behind the grid lines. */}
      <mesh position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false}>
        <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE, FLOOR_SEGMENTS, FLOOR_SEGMENTS]} />
        <meshBasicMaterial color="#000000" toneMapped={false} />
      </mesh>
    </group>
  );
};
