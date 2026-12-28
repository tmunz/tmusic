import { useEffect, useMemo } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { OrthographicCamera, TextureLoader } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Cutouts } from './cutouts';
import { BEATER, COVER, LETTER_PICTURE, LETTERS, RED, STICK, STRIP } from './pieces';
import { Arm, Playing, raised } from './playing';
import { poseOfArm, poseOfLetter, poseOfStrip } from './pose';

export interface CollageProps {
  sampleProvider: SampleProvider;
  intensity: number;
  sensitivity: number;
}

/** Room above the cover for the arms to go up. */
const ROOM = 0.17;
/** Samples until a letter is back in its card. */
const FALLS = 32;
/** Seconds until everything is back at rest without music. */
const RESTS = 0.6;
/** The earlier beats: how pale they are at first and at the window's edge. */
const PALE = [0.3, 0.8];
const MOST = 80;
/** How far an arm has to go from its place on the cover until it is out of the cover. */
const REACHES = 1300;
const ARMS = [
  { arm: Arm.STICK, place: STICK, way: -1 },
  { arm: Arm.BEATER, place: BEATER, way: 1 },
];

export const Collage = ({ sampleProvider, intensity, sensitivity }: CollageProps) => {
  const { size } = useThree();
  const camera = useThree(state => state.camera) as OrthographicCamera;
  const pictures = useLoader(TextureLoader, [
    require('./stick.png') as string,
    require('./beater.png') as string,
    require('./strip.png') as string,
    require('./letters.png') as string,
  ]);
  const cutouts = useMemo(
    () => pictures.map((picture, i) => new Cutouts(picture, i, i < ARMS.length ? MOST : LETTERS.length)),
    [pictures]
  );
  const state = useMemo(() => ({ playing: new Playing(), heard: sampleProvider.received, sound: 0 }), [sampleProvider]);

  useEffect(() => () => cutouts.forEach(cutout => cutout.dispose()), [cutouts]);

  const view = useMemo(() => {
    const height = Math.max(COVER * (1 + ROOM), (COVER * size.height) / size.width);
    const below = (height - COVER * (1 + ROOM)) / 2;
    const width = (height * size.width) / size.height;
    return { width, height, bottom: COVER + below, beside: (width - COVER) / 2 };
  }, [size]);

  useEffect(() => {
    const { width, height } = view;
    Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2, zoom: 1 });
    camera.position.set(COVER / 2, height / 2 - view.bottom, 10);
    camera.updateProjectionMatrix();
  }, [camera, view]);

  useFrame((_, delta) => {
    const { playing } = state;
    const { received, sampleSize, active } = sampleProvider;
    for (let i = Math.min(received - state.heard, sampleSize) - 1; i >= 0; i--) {
      playing.hear(sampleProvider.get(i), received - 1 - i, sampleSize, sensitivity);
    }
    state.heard = received;
    state.sound = Math.min(1, Math.max(0, state.sound + ((active ? 1 : -1) * delta) / RESTS));
    if (!active && state.sound === 0) playing.forget();

    const position = sampleProvider.position();
    const strength = intensity * state.sound;
    const [strip, letters] = cutouts.slice(ARMS.length);
    cutouts.forEach(cutout => cutout.clear());
    const [stick, beater] = ARMS.map(({ arm, place, way }, i) => {
      playing.beats
        .filter(beat => beat.arm === arm)
        .slice(1 - MOST)
        .forEach(({ at, side, strength: hit }) => {
          const age = position - at;
          const gone = age / sampleSize;
          const up = hit * raised(age) * intensity;
          const pose = poseOfArm(arm, { up, lean: side * up }, way * gone * (view.beside + REACHES));
          pose.shift[1] += (1 - state.sound) ** 2 * COVER;
          cutouts[i].lay(place, pose, PALE[0] + (PALE[1] - PALE[0]) * gone);
        });
      const { up, lean } = playing.arm(arm, position);
      const pose = poseOfArm(arm, { up: up * strength, lean: lean * strength });
      cutouts[i].lay(place, pose);
      return pose;
    });
    const pose = poseOfStrip(stick, beater);
    strip.lay(STRIP, pose);
    LETTERS.forEach((letter, i) => {
      const { width, height, scale, top } = LETTER_PICTURE;
      const part = [letter.at / width, top / height, (letter.width * scale) / width, (letter.height * scale) / height];
      letters.lay(letter, poseOfLetter(pose, playing.letter(i, position, FALLS) * strength), 0, part);
    });
  });

  return (
    <>
      <color attach="background" args={[RED]} />
      {cutouts.map(({ mesh }) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
};
