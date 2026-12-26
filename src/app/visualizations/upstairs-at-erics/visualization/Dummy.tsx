import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { CanvasTexture, Group, Material, Mesh, MeshBasicMaterial, Object3D, SkinnedMesh } from 'three';
import { advanceCloth, Box } from './cloth';
import { ANKLE, Pose, TABLE } from './dance';
import { Drape, drapeOf } from './drape';
import { BONES, movesOf, Skeleton, skeletonOf, take, Who } from './skeleton';

export interface DummyHandle {
  /** takes a pose that many seconds after the last one: the clothes need the time to follow */
  show: (pose: Pose, seconds: number) => void;
}

// Made in Blender for this scene, on the male body of Blender Studio's Human Base Meshes (CC0).
const MODEL = require('./dummies.glb');
// The vest hangs over the jeans, however tightly: the legs are drawn as if they were some 1.5 cm behind where they are (in
// the smallest steps of the depth buffer, at the distance of the table).
const BEHIND = 5000;
/** The vest goes over the hips from that distance (in metres) on. */
const TOUCHES = 0.05;
/** The vest lies on the table: only its upper part counts, the rest is glass and hem. */
const ON_TABLE: Box[] = [
  [
    [TABLE.left, TABLE.right],
    [TABLE.height - 0.25, TABLE.height],
    [TABLE.back, TABLE.front],
  ],
];
const NOTHING: Box[] = [];
/** What the light is multiplied by: in the shade the photo's skin is a dark red, and its hair is black, with glints of blue
 * and never of grey, though the lamp is a warm white. What is painted dark on the skin, below the hair, is black. */
const SHADES: [RegExp, string][] = [
  [
    /(Skin|Legs)$/,
    `reflectedLight.indirectDiffuse *= vec3(1.7, 0.62, 0.72);
    reflectedLight.directDiffuse *= smoothstep(0.02, 0.09, diffuseColor.r);`,
  ],
  [
    /Hair$/,
    `reflectedLight.indirectSpecular *= vec3(0.16, 0.2, 0.34);
    reflectedLight.directSpecular *= vec3(0.13, 0.19, 0.42);`,
  ],
];

/** How dark the floor is right under a boot, and how high (in metres) it is where that ends. */
const CONTACT = { opacity: 0.6, height: 0.12 };

/** A dark spot that fades towards its edge. */
const spot = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const fading = context.createRadialGradient(32, 32, 4, 32, 32, 32);
    [1, 0.7, 0.25, 0].forEach((alpha, i) => fading.addColorStop(i / 3, `rgba(14, 6, 11, ${alpha})`));
    context.fillStyle = fading;
    context.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
};

/** A jointed dummy in two halves, which stands as it is told to. */
export const Dummy = forwardRef<DummyHandle, { who: Who }>(({ who }, ref) => {
  // not from the scene of the model: drawing a dummy takes it out of there, and the model is kept for the next time
  const { nodes } = useGLTF(MODEL) as unknown as { nodes: Record<string, Object3D> };
  const root = useRef<Group>(null);
  const moves = useRef(new Float32Array(12 * BONES.length));
  const contacts = useRef<(Mesh | null)[]>([]);
  const contact = useMemo(spot, []);
  useEffect(() => () => contact.dispose(), [contact]);
  const model = nodes[who];
  // measured once: the bones are where the model has them only until the first pose
  const skeleton = useMemo(() => (model.userData.skeleton ??= skeletonOf(model, who)), [model, who]) as Skeleton;
  const [vest, jeans] = useMemo(
    () => ['Vest', 'Jeans'].map(piece => (model.userData[piece] ??= drapeOf(nodes, who + piece))),
    [model, nodes, who]
  ) as Drape[];

  useEffect(() => {
    const drawnBehind = (object: SkinnedMesh | Drape['mesh']) => {
      const material = object.material as Material;
      material.polygonOffset = true;
      material.polygonOffsetUnits = BEHIND;
    };
    model.traverse(object => {
      if (!(object instanceof SkinnedMesh)) return;
      object.castShadow = object.receiveShadow = true;
      object.frustumCulled = false;
      if (/(Boots|Hips|Metal|Legs)$/.test(object.name)) drawnBehind(object);
      const shade = SHADES.find(([name]) => name.test(object.name))?.[1];
      if (shade) {
        const material = object.material as Material;
        material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', shade);
        };
        // or skin and hair could be given the same program
        material.customProgramCacheKey = () => shade;
      }
      // strands thinner than a pixel fade instead of flickering
      if (/Hair$/.test(object.name)) (object.material as Material).alphaToCoverage = true;
    });
    drawnBehind(jeans.mesh);
  }, [model, jeans]);

  useImperativeHandle(ref, () => ({
    show: (pose: Pose, seconds: number) => {
      if (!root.current) return;
      take(skeleton, root.current, pose);
      movesOf(skeleton, root.current, moves.current);
      pose.ankles.forEach(([x, y, z], i) => {
        const mesh = contacts.current[i];
        if (!mesh) return;
        const turned = skeleton.sides[i].leg.bones[2].rotation.y;
        // from the ankle the boot goes further to the front than to the back
        mesh.position.set(x + 0.09 * Math.sin(turned), 0.003, z + 0.09 * Math.cos(turned));
        mesh.rotation.set(-Math.PI / 2, 0, turned);
        const lifted = Math.min(1, Math.max(0, (y - ANKLE.y) / CONTACT.height));
        (mesh.material as MeshBasicMaterial).opacity = CONTACT.opacity * (1 - lifted);
      });
      const { torso, hips, onTable, close } = pose;
      const joined = Math.hypot(...torso.at.map((value, i) => value - hips.at[i])) < TOUCHES;
      if (advanceCloth(vest.cloth, moves.current, seconds, { boxes: ON_TABLE, joined, gathered: onTable, close }))
        vest.update();
      if (advanceCloth(jeans.cloth, moves.current, seconds, { boxes: NOTHING, joined, gathered: 0, close: 0 }))
        jeans.update();
    },
  }));

  return (
    <>
      <group ref={root}>
        <primitive object={model} />
        {[0, 1].map(i => (
          <mesh
            key={i}
            ref={mesh => {
              contacts.current[i] = mesh;
            }}
            renderOrder={-4}
          >
            <planeGeometry args={[0.2, 0.44]} />
            <meshBasicMaterial map={contact} transparent depthWrite={false} />
          </mesh>
        ))}
      </group>
      {/* the clothes are where the room has them, not where the dummy does */}
      <primitive object={vest.mesh} />
      <primitive object={jeans.mesh} />
    </>
  );
});
Dummy.displayName = 'Dummy';
