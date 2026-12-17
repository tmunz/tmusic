import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getGroundOrigin } from './TronGround';

interface GridSparksProps {
  tileSize: number;
  viewDistance: number;
  countPerTile?: number;
  color?: string;
  speed?: number;
  cellSize?: number;
  turnProbability?: number;
}

// Sparks live in tile-local coordinates. Their tile is a slot in the window around the camera,
// so when the window moves, tiles leaving on one side re-enter on the other with their sparks.
export interface Spark {
  tileX: number;
  tileZ: number;
  x: number;
  z: number;
  directionX: number;
  directionZ: number;
  speed: number;
  lifetime: number;
  maxLifetime: number;
  axis: 'x' | 'z';
  linePosition: number;
}

export function createSparks(
  tilesPerSide: number,
  countPerTile: number,
  tileSize: number,
  cellSize: number,
  speed: number,
  random: () => number = Math.random
) {
  const sparks: Spark[] = [];
  const halfSize = tileSize / 2;
  const numLines = Math.floor(tileSize / cellSize) + 1;
  for (let tileX = 0; tileX < tilesPerSide; tileX++) {
    for (let tileZ = 0; tileZ < tilesPerSide; tileZ++) {
      for (let i = 0; i < countPerTile; i++) {
        const axis = random() > 0.5 ? 'x' : 'z';
        const linePosition = Math.floor(random() * numLines) * cellSize - halfSize;
        const start = Math.floor(random() * numLines) * cellSize - halfSize;
        const direction = random() > 0.5 ? 1 : -1;
        sparks.push({
          tileX,
          tileZ,
          x: axis === 'x' ? start : linePosition,
          z: axis === 'z' ? start : linePosition,
          directionX: axis === 'x' ? direction : 0,
          directionZ: axis === 'z' ? direction : 0,
          speed: speed * (0.5 + random() * 1.5),
          lifetime: random() * 100,
          maxLifetime: 100 + random() * 50,
          axis,
          linePosition,
        });
      }
    }
  }
  return sparks;
}

// Keeps every spark on the same piece of world when the window origin moves by whole tiles.
export function shiftSparkTiles(sparks: Spark[], tilesPerSide: number, shiftX: number, shiftZ: number) {
  if (shiftX === 0 && shiftZ === 0) return;
  for (const spark of sparks) {
    spark.tileX = (((spark.tileX - shiftX) % tilesPerSide) + tilesPerSide) % tilesPerSide;
    spark.tileZ = (((spark.tileZ - shiftZ) % tilesPerSide) + tilesPerSide) % tilesPerSide;
  }
}

export const GridSparks = ({
  tileSize,
  viewDistance,
  countPerTile = 20,
  color = '#ffffff',
  speed = 0.5,
  cellSize = 1,
  turnProbability = 0.15,
}: GridSparksProps) => {
  const pointsRef = useRef<THREE.Points>(null);
  const halfSize = tileSize / 2;
  const tilesPerSide = viewDistance * 2 + 1;
  const sparkColor = useMemo(() => new THREE.Color(color), [color]);
  const originTile = useRef<{ x: number; z: number } | null>(null);

  const sparks = useMemo(
    () => createSparks(tilesPerSide, countPerTile, tileSize, cellSize, speed),
    [tilesPerSide, countPerTile, tileSize, cellSize, speed]
  );
  const count = sparks.length;

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    for (const [name, itemSize] of [
      ['position', 3],
      ['color', 3],
      ['sparkSize', 1],
    ] as const) {
      const attribute = new THREE.BufferAttribute(
        new Float32Array(count * itemSize).fill(name === 'position' ? 0 : 1),
        itemSize
      );
      attribute.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, attribute);
    }
    return geo;
  }, [count]);

  const material = useMemo(() => {
    const sparkMaterial = new THREE.PointsMaterial({
      size: 0.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.75,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      map: createSparkTexture(),
      depthWrite: false,
    });
    sparkMaterial.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float sparkSize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * sparkSize;');
    };
    sparkMaterial.customProgramCacheKey = () => 'tron-twinkling-sparks';
    return sparkMaterial;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((state, delta) => {
    const points = pointsRef.current;
    if (!points) return;

    // Follow the camera in whole tiles, exactly like the ground plane.
    const origin = getGroundOrigin(state.camera.position.x, state.camera.position.z, tileSize, points.position);
    const tileX = Math.round(origin.x / tileSize - 0.5);
    const tileZ = Math.round(origin.z / tileSize - 0.5);
    if (originTile.current) {
      shiftSparkTiles(sparks, tilesPerSide, tileX - originTile.current.x, tileZ - originTile.current.z);
      originTile.current.x = tileX;
      originTile.current.z = tileZ;
    } else {
      originTile.current = { x: tileX, z: tileZ };
    }

    const positions = points.geometry.attributes.position as THREE.BufferAttribute;
    const colors = points.geometry.attributes.color as THREE.BufferAttribute;
    const sizes = points.geometry.attributes.sparkSize as THREE.BufferAttribute;
    const numLines = Math.floor(tileSize / cellSize) + 1;
    const step = delta * 60;
    const time = state.clock.elapsedTime;

    for (let i = 0; i < count; i++) {
      const spark = sparks[i];
      const prevMovingCoord = spark.axis === 'x' ? spark.x : spark.z;

      spark.x += spark.directionX * spark.speed * step;
      spark.z += spark.directionZ * spark.speed * step;

      const movingCoord = spark.axis === 'x' ? spark.x : spark.z;

      const prevSectionIndex = Math.floor((prevMovingCoord + halfSize) / cellSize);
      const currentSectionIndex = Math.floor((movingCoord + halfSize) / cellSize);
      const crossedSectionLine = prevSectionIndex !== currentSectionIndex;

      const lineOffsetRemainder = Math.abs((spark.linePosition + halfSize) % cellSize);
      const isLineAtSection = lineOffsetRemainder < 0.1 || lineOffsetRemainder > cellSize - 0.1;

      if (crossedSectionLine && isLineAtSection && Math.random() < turnProbability) {
        const intersectionIndex = movingCoord > prevMovingCoord ? currentSectionIndex : prevSectionIndex + 1;
        const intersectionCoord = intersectionIndex * cellSize - halfSize;
        const newDirection = Math.random() > 0.5 ? 1 : -1;

        if (spark.axis === 'x') {
          spark.x = intersectionCoord;
          spark.axis = 'z';
          spark.directionX = 0;
          spark.directionZ = newDirection;
          spark.linePosition = spark.x;
        } else {
          spark.z = intersectionCoord;
          spark.axis = 'x';
          spark.directionX = newDirection;
          spark.directionZ = 0;
          spark.linePosition = spark.z;
        }
      }

      if (Math.abs(movingCoord) > halfSize) {
        const newStart = -Math.sign(movingCoord) * halfSize;
        if (spark.axis === 'x') {
          spark.x = newStart;
        } else {
          spark.z = newStart;
        }
        spark.lifetime = 0;

        if (Math.random() > 0.7) {
          spark.linePosition = Math.floor(Math.random() * numLines) * cellSize - halfSize;
          if (spark.axis === 'x') {
            spark.z = spark.linePosition;
          } else {
            spark.x = spark.linePosition;
          }
        }
      }

      spark.lifetime = (spark.lifetime + step) % spark.maxLifetime;

      const lifetimeProgress = Math.min(spark.lifetime / spark.maxLifetime, 1);
      const fadeFactor =
        lifetimeProgress < 0.2 ? lifetimeProgress / 0.2 : lifetimeProgress > 0.8 ? (1 - lifetimeProgress) / 0.2 : 1;

      const xPos = spark.axis === 'x' ? spark.x : spark.linePosition;
      const zPos = spark.axis === 'z' ? spark.z : spark.linePosition;

      positions.setXYZ(
        i,
        (spark.tileX - viewDistance) * tileSize + xPos,
        0.03,
        (spark.tileZ - viewDistance) * tileSize + zPos
      );

      // Sparks of one tile keep distinct twinkle phases, as they did when every tile had its own.
      const local = i % countPerTile;
      const twinkle = Math.pow(0.5 + 0.5 * Math.sin(time * (18 + (local % 5) * 3) + local * 2.4), 10);
      const flash = crossedSectionLine ? 1 : twinkle;
      const brightness = (3 + flash * 8) * fadeFactor;
      const white = flash * 0.7;
      colors.setXYZ(
        i,
        (sparkColor.r + (1 - sparkColor.r) * white) * brightness,
        (sparkColor.g + (1 - sparkColor.g) * white) * brightness,
        (sparkColor.b + (1 - sparkColor.b) * white) * brightness
      );
      sizes.setX(i, 0.65 + fadeFactor * 0.5 + flash * 0.9);
    }

    positions.needsUpdate = true;
    colors.needsUpdate = true;
    sizes.needsUpdate = true;
  });

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} />;
};

let sharedSparkTexture: THREE.Texture | undefined;

function createSparkTexture() {
  if (sharedSparkTexture) return sharedSparkTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.1, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.3)');
    gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.2)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    // Fine electric rays around the bright core, reused by every grid tile.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(8, 32);
    ctx.lineTo(56, 32);
    ctx.moveTo(32, 8);
    ctx.lineTo(32, 56);
    ctx.stroke();
  }

  const texture = new THREE.Texture(canvas);
  texture.needsUpdate = true;
  sharedSparkTexture = texture;
  return texture;
}
