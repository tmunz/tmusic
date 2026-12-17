import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useAppState, VisualizationAction } from '../../../AppContext';
import { Canvas } from '@react-three/fiber';
import { Airplane } from './airplane/Airplane';
import { Cloud, Stats } from '@react-three/drei';
import { Fragment, useState, useEffect } from 'react';
import { ReferenceObjectProvider } from '../../../utils/ReferenceObjectContext';
import { ReferenceObjectCamera } from './ReferenceObjectCamera';
import { CloudScape } from './clouds/CloudScape';
import { SkyBackdrop } from './clouds/SkyBackdrop';
import { SampleCloudField } from './clouds/SampleCloudField';
import { SUN_DIRECTION } from './clouds/cloudScapeShader';

// how the clouds are made; sky, airplane and camera are the same for both
export type CloudStyle = 'billboard' | 'volumetric';

export interface FiveMilesOutSceneProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
  clouds?: CloudStyle;
}

export const FiveMilesOutScene = ({
  width,
  height,
  sampleProvider,
  intensity = 0.5,
  clouds = 'billboard',
}: FiveMilesOutSceneProps) => {
  const [landingGear, setLandingGear] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [locked, setLocked] = useState(true);
  const { dispatch } = useAppState();

  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      if (event.key.toLocaleLowerCase() === 'y') {
        setLandingGear(prev => !prev);
      }
      if (event.key.toLocaleLowerCase() === 'l') {
        setLocked(prev => !prev);
      }
      if (event.key.toLocaleLowerCase() === 'm') {
        setDebugMode(prev => !prev);
      }
      if (event.key.toLocaleLowerCase() === 'w' || event.key.toLocaleLowerCase() === 's') {
        dispatch({
          type: VisualizationAction.CHANGE_VISUALIZATION_SETTING_VALUE,
          section: 'samples',
          key: 'sampleSize',
          value: event.key.toLocaleLowerCase() === 'w' ? -1 : +1,
        });
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [sampleProvider, dispatch]);

  const CAMERA_OFFSET: [number, number, number] = [5, 1, 30];
  const CAMERA_TARGET_OFFSET: [number, number, number] = [1, 1, -2];

  return (
    <div style={{ position: 'relative', width, height }}>
      <Canvas
        camera={{ position: CAMERA_OFFSET, fov: 35, near: 0.1, far: 2000 }}
        style={{ width, height, display: 'block' }}
      >
        {debugMode && <Stats />}
        {/* the sky from above and the clouds from below */}
        <hemisphereLight intensity={2.8} color="#e6ecf5" groundColor="#8d8a84" />
        {/* the sun, and the bright sky around it */}
        <directionalLight position={SUN_DIRECTION} intensity={7} color="#fff1cf" />
        <directionalLight position={[2, 1.5, -1]} intensity={2.5} color="#fff8ea" />
        {/* light from the side of the camera, which shows the side of the airplane that is turned away from the sun */}
        <directionalLight position={[-3, 1.2, 4]} intensity={1.3} color="#f2eee4" />
        <ReferenceObjectProvider>
          {clouds === 'billboard' && (
            <SampleCloudField
              position={[0, -150, -500]}
              size={1500}
              sampleProvider={sampleProvider}
              heightScale={intensity}
            />
          )}
          {/* When the kind of clouds changes, the flight starts over, next to the cloud mountain on the left. */}
          <Fragment key={clouds}>
            <Airplane
              rotation={[0.0, 0.0, 0.18]}
              isReferenceObject
              landingGear={landingGear}
              speed={12000 / sampleProvider.sampleSize}
              locked={locked}
            />
            <ReferenceObjectCamera offset={CAMERA_OFFSET} targetOffset={CAMERA_TARGET_OFFSET} />
            {/* after airplane and camera, so that sky and clouds are rendered for where both are in this frame */}
            {clouds === 'volumetric' ? (
              <CloudScape sampleProvider={sampleProvider} heightScale={intensity} />
            ) : (
              <SkyBackdrop />
            )}
          </Fragment>
        </ReferenceObjectProvider>
        {clouds === 'billboard' && (
          <group position={[-80, -20, -200]} scale={10}>
            <Cloud color="#46525e" opacity={0.7} seed={2} fade={0} growth={10} speed={1} />
          </group>
        )}
      </Canvas>
    </div>
  );
};
