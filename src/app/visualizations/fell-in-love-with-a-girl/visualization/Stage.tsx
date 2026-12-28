import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DirectionalLight, PerspectiveCamera, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Band, PITCHES } from './band';
import { build, ROW } from './bricks';
import { useBricks } from './Bricks';
import { Film } from './Film';
import { Focus } from './Focus';
import { baseplate, players, STAGE } from './players';
import { buildWall } from './wall';

export interface StageProps {
  sampleProvider: SampleProvider;
  sensitivity: number;
  pointerSensitivity: number;
  oldCamera: number;
}

const FOV = 14;
/** The band stands about here in front of the wall; the window's lower edge cuts it off at this height. */
const FRONT = 11;
const FLOOR = -0.4;
/** Height of the camera, above the heads so that the studs on them can be seen. */
const EYE = 14;
/** Where the light comes from, seen from the middle of the wall. */
const LAMP = [14, 56, 70];
/** How far the pointer moves the camera, in studs. */
const SWAY = { x: 10, y: 4 };
/** Seconds of a picture when everything goes back to rest. */
const PICTURE = 1 / 10;
/** How far the baseplate reaches out of the board, in studs. */
const PLATE = 20;
/** Blur of the wall behind the band, in pixels of a picture 1080 high, and how far in front of the wall the lens is focused. */
const BLUR = 60;
const FOCUSED = 15;

export const Stage = ({ sampleProvider, sensitivity, pointerSensitivity, oldCamera }: StageProps) => {
  const { gl, scene, size } = useThree();
  const camera = useThree(state => state.camera) as PerspectiveCamera;
  const band = useMemo(() => new Band(), []);
  const film = useMemo(() => new Film(), []);
  const focus = useMemo(() => new Focus(), []);
  const { meshes, lay } = useBricks();
  const lightRef = useRef<DirectionalLight>(null);
  const seen = useRef({ received: sampleProvider.received, picture: -1, view: '', rested: 0, eye: [0, EYE] });

  const [swayX, swayY] = [SWAY.x * pointerSensitivity, SWAY.y * pointerSensitivity];

  const view = useMemo(() => {
    const aspect = size.width / size.height;
    const height = Math.max(STAGE.rows * ROW, (STAGE.right - STAGE.left) / aspect);
    const distance = height / 2 / Math.tan((FOV / 360) * Math.PI);
    // the wall is further away
    const reach = (distance + FRONT) / distance;
    const middle = FLOOR + height / 2;
    return {
      height,
      distance,
      right: Math.ceil((height * aspect * reach) / 2 + swayX * (reach - 1)) + 1,
      top: Math.ceil((EYE + (middle + height / 2 - EYE) * reach + swayY * (reach - 1)) / ROW) + 1,
      bottom: Math.floor((EYE + (middle - height / 2 - EYE) * reach - swayY * (reach - 1)) / ROW) - 1,
      middle,
    };
  }, [size, swayX, swayY]);

  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const { texture } = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = texture;
    scene.environmentIntensity = 0.16;
    seen.current.view = '';
    return () => {
      scene.environment = null;
      texture.dispose();
      generator.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    camera.fov = FOV;
    camera.near = 5;
    camera.far = 300;
    camera.rotation.set(0, 0, 0);
    const light = lightRef.current!;
    const height = (view.top - view.bottom) * ROW;
    const middle = view.bottom * ROW + height / 2;
    light.position.set(LAMP[0], middle + LAMP[1], LAMP[2]);
    light.target.position.set(0, middle, 0);
    light.target.updateMatrixWorld();
    const [right, top] = [view.right + 6, height / 2 + 6];
    Object.assign(light.shadow.camera, { left: -right, right, top, bottom: -top, near: 10, far: 90 + height });
    light.shadow.camera.updateProjectionMatrix();
    seen.current.view = '';
  }, [camera, gl, size, view]);

  useEffect(() => {
    seen.current.view = '';
  }, [oldCamera]);

  useEffect(() => () => film.dispose(), [film]);
  useEffect(() => () => focus.dispose(), [focus]);

  /** The camera moves in front of the picture like an eye in front of a window. */
  const look = ([x, y]: number[]) => {
    const { width, height } = size;
    const scale = height / view.height;
    camera.position.set(x, y, FRONT + view.distance);
    camera.setViewOffset(width, height, -x * scale, (y - view.middle) * scale, width, height);
  };

  useFrame(({ clock, pointer }) => {
    const { received } = sampleProvider;
    const { current } = seen;
    if (sampleProvider.active) {
      const perColumn = Math.max(1, Math.round(sampleProvider.sampleSize / view.right));
      const from = Math.max(current.received, received - sampleProvider.sampleSize);
      for (let i = received - from - 1; i >= 0; i--) {
        band.hear(sampleProvider.get(i), perColumn, view.right, sensitivity);
      }
    } else if (clock.elapsedTime - current.rested > PICTURE) {
      current.rested = clock.elapsedTime;
      band.rest();
    }
    current.received = received;
    const [x, y] = current.eye;
    const [awayX, awayY] = [pointer.x * swayX - x, EYE + pointer.y * swayY - y];
    const moves = Math.hypot(awayX, awayY) > 0.02;
    if (moves) current.eye = [x + awayX * 0.08, y + awayY * 0.08];
    const rebuilt = current.picture !== band.picture || current.view !== 'seen';
    if (!moves && !rebuilt) return;
    if (rebuilt) {
      current.picture = band.picture;
      current.view = 'seen';
      const pitchOf = (row: number) => Math.floor(((row - view.bottom) / (view.top - view.bottom)) * PITCHES);
      const relief = (column: number, row: number) =>
        band.depth(Math.floor(Math.abs(column + 0.5)), pitchOf(row), view.right);
      lay([
        ...buildWall(relief, -view.right, view.right, view.bottom, view.top).filter(({ y }) => y >= 0),
        ...baseplate(-view.right, view.right, PLATE),
        ...players(band.pose).flatMap(layer => build(layer, STAGE.left, STAGE.right, STAGE.rows)),
      ]);
      gl.shadowMap.needsUpdate = true;
    }
    look(current.eye);
    focus.take(gl, scene, camera, camera.position.z - FOCUSED, BLUR);
    film.expose(gl, focus.picture, camera, band.picture, oldCamera);
  }, 1);

  return (
    <>
      <directionalLight
        ref={lightRef}
        castShadow
        color="#fff4e2"
        intensity={1.9}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
        shadow-radius={9}
      />
      <ambientLight intensity={0.6} color="#dfe8ff" />
      {meshes.map(mesh => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
};
