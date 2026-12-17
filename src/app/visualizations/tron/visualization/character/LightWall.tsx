import { useRef, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react';
import { SampleProvider } from '../../../../sampleProvider/SampleProvider';
import { useLightWallSoundMaterial } from './LightWallSoundMaterial';
import { useCollision } from '../collision/CollisionContext';
import { LightWallPoint, updateLightWallCollisions } from './updateLightWallCollisions';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Vector3 } from 'three';

interface LightWallProps {
  getSpawnPoints: () => { lower: Vector3; upper: Vector3 } | null;
  color?: string;
  opacity?: number;
  maxPoints?: number;
  updateDistance?: number;
  thickness?: number;
  fadeSegments?: number;
  sampleProvider?: SampleProvider;
  playerId?: string;
}

export interface LightWallHandle {
  update: () => void;
  reset: () => void;
}

export const LightWall = forwardRef<LightWallHandle, LightWallProps>(
  (
    {
      getSpawnPoints,
      color = '#ffffff',
      opacity = 0.6,
      maxPoints = 500,
      updateDistance = 0.1,
      thickness = 0.03,
      fadeSegments = 1,
      sampleProvider,
      playerId,
    },
    ref
  ) => {
    const trailPoints = useRef<LightWallPoint[]>([]);
    const lastTrailPosition = useRef(new Vector3());
    const trailGeometry = useRef<BufferGeometry>(null!);
    const positionAttribute = useRef<BufferAttribute>(null!);
    const colorAttribute = useRef<BufferAttribute>(null!);
    const { registerObject, unregisterObject } = useCollision();
    const wallId = useRef(`wall-${Math.random()}`);
    const nextPointId = useRef(0);
    const perpendicular = useRef(new Vector3());
    const up = useRef(new Vector3(0, 1, 0));
    const registeredSegments = useRef<Set<string>>(new Set());
    const geometryNeedsUpdate = useRef(false);
    const baseColor = useMemo(() => new Color(color), [color]);

    const material = useLightWallSoundMaterial({
      sampleProvider,
      color,
      opacity,
      side: DoubleSide,
      depthWrite: false,
    });

    useEffect(() => {
      if (trailGeometry.current) {
        const maxVertices = maxPoints * 4;
        const positions = new Float32Array(maxVertices * 3);
        const colors = new Float32Array(maxVertices * 4);
        const uvs = new Float32Array(maxVertices * 2);
        const sideMarks = new Float32Array(maxVertices); // -1 for left, 1 for right
        const indices: number[] = [];
        // Add start cap (first two vertices: lower0, upper0, upper1, lower1)
        indices.push(0, 1, 3, 0, 3, 2);
        for (let i = 0; i < maxPoints - 1; i++) {
          const base = i * 4;
          const nextBase = (i + 1) * 4;
          // Left face
          indices.push(base, nextBase + 2, nextBase, base, base + 2, nextBase + 2);
          // Top face
          indices.push(base + 2, base + 3, nextBase + 3, base + 2, nextBase + 3, nextBase + 2);
          // Right face
          indices.push(base + 1, nextBase + 3, base + 3, base + 1, nextBase + 1, nextBase + 3);
          // Bottom face
          indices.push(base, base + 1, nextBase + 1, base, nextBase + 1, nextBase);
          // Separator face removed - no faces between sections
        }
        const attribute = new BufferAttribute(positions, 3);
        attribute.setUsage(DynamicDrawUsage);
        trailGeometry.current.setAttribute('position', attribute);
        const colorAttr = new BufferAttribute(colors, 4);
        colorAttr.setUsage(DynamicDrawUsage);
        trailGeometry.current.setAttribute('color', colorAttr);
        colorAttribute.current = colorAttr;
        const uvAttr = new BufferAttribute(uvs, 2);
        uvAttr.setUsage(DynamicDrawUsage);
        trailGeometry.current.setAttribute('uv', uvAttr);
        const sideMarkAttr = new BufferAttribute(sideMarks, 1);
        sideMarkAttr.setUsage(DynamicDrawUsage);
        trailGeometry.current.setAttribute('sideMark', sideMarkAttr);
        trailGeometry.current.setIndex(indices);
        trailGeometry.current.setDrawRange(0, 0);
        positionAttribute.current = attribute;
        trailGeometry.current.computeBoundingSphere();
      }
    }, [maxPoints]);

    useEffect(() => {
      const segments = registeredSegments.current;
      return () => {
        segments.forEach(unregisterObject);
        segments.clear();
      };
    }, [unregisterObject]);

    const updateWall = () => {
      const spawnPoints = getSpawnPoints();
      if (!spawnPoints || !positionAttribute.current) return;
      const { lower, upper } = spawnPoints;

      let pointsChanged = false;

      if (trailPoints.current.length === 0) {
        trailPoints.current.push({
          id: `${wallId.current}-segment-${nextPointId.current++}`,
          lower: lower.clone(),
          upper: upper.clone(),
        });
        lastTrailPosition.current.copy(lower);
        pointsChanged = true;
      }

      if (lastTrailPosition.current.distanceTo(lower) > updateDistance) {
        trailPoints.current.push({
          id: `${wallId.current}-segment-${nextPointId.current++}`,
          lower: lower.clone(),
          upper: upper.clone(),
        });
        lastTrailPosition.current.copy(lower);
        if (trailPoints.current.length > maxPoints) {
          trailPoints.current.shift();
        }
        pointsChanged = true;
      }

      // Only update geometry if points changed
      if (!pointsChanged && !geometryNeedsUpdate.current) return;

      geometryNeedsUpdate.current = false;

      if (trailPoints.current.length > 1) {
        const positions = positionAttribute.current.array as Float32Array;
        const colors = colorAttribute.current.array as Float32Array;
        const uvs = (trailGeometry.current.getAttribute('uv') as BufferAttribute).array as Float32Array;
        const sideMarks = (trailGeometry.current.getAttribute('sideMark') as BufferAttribute).array as Float32Array;
        for (let i = 0; i < trailPoints.current.length; i++) {
          const point = trailPoints.current[i];
          const baseIndex = i * 4 * 3;
          const colorIndex = i * 4 * 4;
          const uvIndex = i * 4 * 2;
          const u = 1.0 - i / Math.max(1, trailPoints.current.length - 1);

          const segmentsFromEnd = trailPoints.current.length - 1 - i;
          const segmentsFromStart = i;
          let alpha = opacity;
          if (fadeSegments > 0) {
            const fadeInAlpha = segmentsFromEnd < fadeSegments ? (segmentsFromEnd / fadeSegments) * opacity : opacity;
            const fadeOutAlpha =
              segmentsFromStart < fadeSegments ? (segmentsFromStart / fadeSegments) * opacity : opacity;
            alpha = Math.min(fadeInAlpha, fadeOutAlpha);
          }
          const offset = perpendicular.current;
          if (i < trailPoints.current.length - 1) {
            const next = trailPoints.current[i + 1];
            offset.subVectors(next.lower, point.lower).normalize();
            offset
              .cross(up.current)
              .normalize()
              .multiplyScalar(thickness / 2);
          } else if (i > 0) {
            const prev = trailPoints.current[i - 1];
            offset.subVectors(point.lower, prev.lower).normalize();
            offset
              .cross(up.current)
              .normalize()
              .multiplyScalar(thickness / 2);
          }

          // Vertex 0: Bottom-left (lower - perpendicular)
          positions[baseIndex] = point.lower.x - offset.x;
          positions[baseIndex + 1] = point.lower.y;
          positions[baseIndex + 2] = point.lower.z - offset.z;
          colors[colorIndex] = baseColor.r;
          colors[colorIndex + 1] = baseColor.g;
          colors[colorIndex + 2] = baseColor.b;
          colors[colorIndex + 3] = alpha;
          uvs[uvIndex] = u;
          uvs[uvIndex + 1] = 0.0;
          sideMarks[i * 4] = -1.0; // Left side

          // Vertex 1: Bottom-right (lower + perpendicular)
          positions[baseIndex + 3] = point.lower.x + offset.x;
          positions[baseIndex + 4] = point.lower.y;
          positions[baseIndex + 5] = point.lower.z + offset.z;
          colors[colorIndex + 4] = baseColor.r;
          colors[colorIndex + 5] = baseColor.g;
          colors[colorIndex + 6] = baseColor.b;
          colors[colorIndex + 7] = alpha;
          uvs[uvIndex + 2] = u;
          uvs[uvIndex + 3] = 0.0;
          sideMarks[i * 4 + 1] = 1.0; // Right side

          // Vertex 2: Top-left (upper - perpendicular)
          positions[baseIndex + 6] = point.upper.x - offset.x;
          positions[baseIndex + 7] = point.upper.y;
          positions[baseIndex + 8] = point.upper.z - offset.z;
          colors[colorIndex + 8] = baseColor.r;
          colors[colorIndex + 9] = baseColor.g;
          colors[colorIndex + 10] = baseColor.b;
          colors[colorIndex + 11] = alpha;
          uvs[uvIndex + 4] = u;
          uvs[uvIndex + 5] = 0.5;
          sideMarks[i * 4 + 2] = -1.0; // Left side

          // Vertex 3: Top-right (upper + perpendicular)
          positions[baseIndex + 9] = point.upper.x + offset.x;
          positions[baseIndex + 10] = point.upper.y;
          positions[baseIndex + 11] = point.upper.z + offset.z;
          colors[colorIndex + 12] = baseColor.r;
          colors[colorIndex + 13] = baseColor.g;
          colors[colorIndex + 14] = baseColor.b;
          colors[colorIndex + 15] = alpha;
          uvs[uvIndex + 6] = u;
          uvs[uvIndex + 7] = 0.5;
          sideMarks[i * 4 + 3] = 1.0; // Right side
        }
        positionAttribute.current.needsUpdate = true;
        colorAttribute.current.needsUpdate = true;
        (trailGeometry.current.getAttribute('uv') as BufferAttribute).needsUpdate = true;
        (trailGeometry.current.getAttribute('sideMark') as BufferAttribute).needsUpdate = true;
        const numQuads = trailPoints.current.length - 1;

        updateLightWallCollisions({
          points: trailPoints.current,
          spawnPosition: lower,
          thickness,
          playerId,
          registeredSegments: registeredSegments.current,
          registerObject,
          unregisterObject,
        });

        trailGeometry.current.clearGroups();
        trailGeometry.current.addGroup(0, 6 + numQuads * 24, 0);

        trailGeometry.current.setDrawRange(0, 6 + numQuads * 24);
      } else {
        trailGeometry.current.setDrawRange(0, 0);
      }
    };

    useImperativeHandle(ref, () => ({
      update: updateWall,
      reset: () => {
        trailPoints.current = [];
        lastTrailPosition.current.set(0, 0, 0);
        geometryNeedsUpdate.current = true;
        registeredSegments.current.forEach(segmentId => {
          unregisterObject(segmentId);
        });
        registeredSegments.current.clear();
        if (trailGeometry.current) {
          trailGeometry.current.setDrawRange(0, 0);
        }
      },
    }));

    return (
      <>
        {/* Never culled: the wall is always where the action is, and bounds over every
            vertex of the buffer (used or not) would have to be recomputed each frame. */}
        <mesh renderOrder={10} frustumCulled={false}>
          <bufferGeometry ref={trailGeometry} />
          <primitive object={material} attach="material" />
        </mesh>
      </>
    );
  }
);
