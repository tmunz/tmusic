import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import {
  BackSide,
  BoxGeometry,
  Color,
  DoubleSide,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PMREMGenerator,
  Scene,
  Shape,
  SpotLight,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
} from 'three';
import { TABLE } from './dance';
import { CAMERA, PHOTO } from './photo';

const PLATE_AT = 40;
const PILLAR_AT = 5.5;
/** where the walls are (z of the one behind the table, x of the one with the other window) */
const WALLS = { back: -4.06, side: 3.36 };
/** what the photo's shadows are like */
const SHADOW = '#2a1424';
/** the one on the wall falls on the black panes too, which it must not make lighter */
const WALL_SHADOW = '#140a12';

/** The floor in x and z as far as the lamp shines: its light ends along a line in front of the table, and in the dark
 * before that nothing has a shadow. */
const EDGE = [new Vector2(-WALLS.side, -0.76), new Vector2(WALLS.side, 2)];
const LIT = new Shape([...EDGE, new Vector2(WALLS.side, WALLS.back), new Vector2(-WALLS.side, WALLS.back)]);

/** A piece of the photo at some distance from the camera, as large as it is in the picture there. */
const Piece = ({
  map,
  x,
  width,
  distance,
  ...material
}: {
  map: Texture;
  x: number;
  width: number;
  distance: number;
  transparent?: boolean;
  depthWrite?: boolean;
}) => {
  const scale = distance / PHOTO.focal;
  return (
    <mesh
      position={[
        (x + width / 2 - PHOTO.size / 2) * scale,
        CAMERA.height + (PHOTO.horizon - PHOTO.size / 2) * scale,
        -distance,
      ]}
      renderOrder={distance === PLATE_AT ? -10 : 10}
    >
      <planeGeometry args={[width * scale, PHOTO.size * scale]} />
      <meshBasicMaterial map={map} toneMapped={false} {...material} />
    </mesh>
  );
};

/** The photo without the dummies, and its pillar in front of everything. */
export const Photo = () => {
  const [plate, pillar] = useTexture([require('./plate.jpg'), require('./pillar.png')], textures =>
    (textures as Texture[]).forEach(texture => {
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
    })
  );
  return (
    <>
      <Piece
        map={plate}
        x={(PHOTO.size - PHOTO.plate) / 2}
        width={PHOTO.plate}
        distance={PLATE_AT}
        depthWrite={false}
      />
      <Piece map={pillar} x={PHOTO.pillar.x} width={PHOTO.pillar.width} distance={PILLAR_AT} transparent />
    </>
  );
};

/** The room as the chairs' steel, the boots and the curls reflect it, from between the chairs: how bright it is there,
 * the middle of each thing and its size. */
const REFLECTED: { color: string; light: number; at: [number, number, number]; size: [number, number, number] }[] = [
  // the lamp, the light on the floor and on the walls
  { color: '#fff4e6', light: 60, at: [-6, 1.8, -1.6], size: [0.1, 1.2, 1.2] },
  { color: '#f2ecd8', light: 1.6, at: [0, -0.65, -0.9], size: [9, 0.05, 1.7] },
  { color: '#c9b690', light: 0.75, at: [0.5, 0.1, -3.6], size: [5, 1.1, 0.05] },
  { color: '#c9b690', light: 0.75, at: [3.4, 0.6, -1], size: [0.05, 2.2, 3.5] },
  { color: '#8f86c8', light: 0.5, at: [-1.5, 3, 1], size: [3, 0.05, 1.5] },
];

/** Something for the chairs' steel, the boots and the curls to reflect. */
export const Reflections = () => {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const room = new Scene();
    room.background = new Color('#0d0709');
    const things = REFLECTED.map(({ color, light, at, size }) => {
      const thing = new Mesh(
        new BoxGeometry(...size),
        new MeshBasicMaterial({ color: new Color(color).multiplyScalar(light) })
      );
      thing.position.set(...at);
      return thing;
    });
    room.add(...things);
    const target = generator.fromScene(room, 0.01);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.35;
    return () => {
      scene.environment = null;
      target.dispose();
      things.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
      generator.dispose();
    };
  }, [gl, scene]);
  return null;
};

/** The lamp, and what it is turned to. Where the artwork has it is worked out from the shadows of the heads on the wall of
 * the other window (on the back of the sleeve): low, close behind the chair on the left. For the dance it is further away,
 * higher and not as far behind the dummies, or their faces would be in the dark. */
const LAMP = {
  table: { at: new Vector3(-2.62, 1.34, -0.79), to: new Vector3(0.2, 0.05, 0.4), angle: 0.88, intensity: 14 },
  dance: { at: new Vector3(-6, 2.35, -0.75), to: new Vector3(0, 0.95, 0.3), angle: 0.42, intensity: 12 },
};

export interface LampHandle {
  /** how far (0 to 1) it is from where the artwork has it to where it is for the dance */
  move: (way: number) => void;
}

/** What keeps the lamp's light from the floor before the line where it ends in the photo, and with that from whoever steps
 * over it: a board that far (in metres) in front of the lamp. */
const BOARD = { distance: 0.5, size: 4 };
const ALONG = new Vector3(EDGE[1].x - EDGE[0].x, 0, EDGE[1].y - EDGE[0].y).normalize();

/** Where the board has to be, for a lamp at a point that shines towards another one: its edge, the line and the lamp are in
 * one plane. */
const boardFor = (lamp: Vector3, aim: Vector3, aside: number, board: Matrix4) => {
  const ahead = aim.clone().sub(lamp).normalize();
  const dark = lamp
    .clone()
    .sub(new Vector3(EDGE[0].x, 0, EDGE[0].y))
    .cross(ALONG)
    .normalize();
  if (dark.z < 0) dark.negate();
  const out = dark.clone().addScaledVector(ahead, -dark.dot(ahead)).normalize();
  const edge = (-BOARD.distance * dark.dot(ahead)) / dark.dot(out) + aside;
  board.makeBasis(ahead.clone().cross(out), out, ahead).scale(new Vector3(BOARD.size, BOARD.size, 1));
  board.setPosition(
    lamp
      .clone()
      .addScaledVector(ahead, BOARD.distance)
      .addScaledVector(out, edge + BOARD.size / 2)
  );
};

const Lamp = forwardRef<LampHandle>((_, ref) => {
  const lamp = useRef<SpotLight>(null);
  const board = useRef<Mesh>(null);
  // in the scene, or the lamp does not know where it is
  const [aim, setAim] = useState<Object3D | null>(null);
  const move = useCallback(
    (way: number) => {
      if (!lamp.current || !aim) return;
      const { table, dance } = LAMP;
      lamp.current.position.lerpVectors(table.at, dance.at, way);
      aim.position.lerpVectors(table.to, dance.to, way);
      // at the table the photo has the light on their knees too: the board comes with the first steps
      if (board.current)
        boardFor(lamp.current.position, aim.position, 0.4 * (1 - Math.min(1, 3 * way)), board.current.matrix);
      // as wide as it has to be from there to light all there is
      lamp.current.intensity = MathUtils.lerp(table.intensity, dance.intensity, way);
      lamp.current.angle = table.angle + (dance.angle - table.angle) * Math.min(1, 1.6 * way);
    },
    [aim]
  );
  useImperativeHandle(ref, () => ({ move }), [move]);
  useLayoutEffect(() => move(0), [move]);
  return (
    <>
      <object3D ref={setAim} />
      <mesh ref={board} matrixAutoUpdate={false} frustumCulled={false} castShadow>
        <planeGeometry />
        <meshBasicMaterial side={DoubleSide} colorWrite={false} depthWrite={false} />
      </mesh>
      {aim && (
        <spotLight
          ref={lamp}
          target={aim}
          decay={0}
          color="#fff4e6"
          castShadow
          shadow-mapSize={[3072, 3072]}
          shadow-camera-near={0.3}
          shadow-camera-far={14}
          shadow-normalBias={0.012}
          shadow-bias={-0.0004}
          shadow-radius={2.5}
        />
      )}
    </>
  );
});
Lamp.displayName = 'Lamp';

/** What the photo's room does with the dummies: its floor and its wall take their shadows, its table hides what is
 * behind it, and its lamp lights them. */
export const Room = forwardRef<LampHandle>((_, ref) => {
  return (
    <>
      <hemisphereLight args={['#8c86d0', '#8a4038', 0.16]} />
      <Lamp ref={ref} />

      <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow renderOrder={-5}>
        <shapeGeometry args={[LIT]} />
        <shadowMaterial color={SHADOW} opacity={0.66} depthWrite={false} side={BackSide} />
      </mesh>
      <mesh rotation={[0, -Math.PI / 2, 0]} position={[WALLS.side, 1.5, 0]} receiveShadow renderOrder={-5}>
        <planeGeometry args={[-2 * WALLS.back, 3]} />
        <shadowMaterial color={WALL_SHADOW} opacity={0.58} depthWrite={false} />
      </mesh>

      {/* the table is in the photo: these only hide what is behind it */}
      {[
        { x: [TABLE.left, TABLE.right], y: [TABLE.height - 0.02, TABLE.height], z: [TABLE.back, TABLE.front] },
        { x: [-0.64, -0.37], y: [0, TABLE.height - 0.02], z: [-0.3, 0] },
        { x: [0, 0.265], y: [0, TABLE.height - 0.02], z: [-0.3, 0] },
      ].map(({ x, y, z }, i) => (
        <mesh key={i} position={[(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2]} renderOrder={-4}>
          <boxGeometry args={[x[1] - x[0], y[1] - y[0], z[1] - z[0]]} />
          <meshBasicMaterial colorWrite={false} />
        </mesh>
      ))}
    </>
  );
});
Room.displayName = 'Room';
