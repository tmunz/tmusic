import { ReactNode, Suspense, useEffect, useMemo } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { DoubleSide, IUniform, ShaderMaterial, TextureLoader } from 'three';

const SIZE_RATIO = 0.8;
/** Width and height of the covers, in the units of the stage. */
const COVER = 1000;

const CoverSpace = ({ children }: { children: ReactNode }) => {
  const { width, height } = useThree(({ size }) => size);
  const scale = (Math.min(width, height) * SIZE_RATIO) / COVER;
  return (
    <group scale={[scale, -scale, 1]} position={[(-COVER / 2) * scale, (COVER / 2) * scale, 0]}>
      {children}
    </group>
  );
};

export interface CoverStageProps {
  imageUrl: string;
  children: ReactNode;
}

/** The whole page as a scene in pixels of a square cover (0 to 1000, y down), which takes 80% of the shorter side. */
export const CoverStage = ({ imageUrl, children }: CoverStageProps) => (
  <Suspense
    fallback={
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <img src={imageUrl} style={{ width: '80%', height: '80%', objectFit: 'contain' }} alt="" />
      </div>
    }
  >
    <Canvas orthographic flat dpr={[1, 2]} gl={{ antialias: true, stencil: false }}>
      <CoverSpace>{children}</CoverSpace>
    </Canvas>
  </Suspense>
);

export interface CoverSheetProps {
  imageUrl: string;
  /** Where the sheet shows the cover. */
  maskUrl?: string;
  /** With `music`, the sheet fades out as the music takes over. */
  uniforms?: Record<string, IUniform>;
  renderOrder: number;
}

/** The cover, or the part of it that a mask leaves. */
export const CoverSheet = ({ imageUrl, maskUrl, uniforms, renderOrder }: CoverSheetProps) => {
  const [image, mask] = useLoader(TextureLoader, [imageUrl, maskUrl ?? imageUrl]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { image: { value: image }, mask: { value: mask }, ...uniforms },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }`,
        fragmentShader: `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D image;
          uniform sampler2D mask;
          ${uniforms ? 'uniform float music;' : ''}
          void main() {
            float shown = ${maskUrl ? 'texture2D(mask, vUv).r' : '1.'}${uniforms ? ' * (1. - smoothstep(0., 1., music))' : ''};
            gl_FragColor = vec4(texture2D(image, vUv).rgb, shown);
          }`,
      }),
    [image, mask, uniforms]
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material} position={[COVER / 2, COVER / 2, 0]} scale={[COVER, -COVER, 1]} renderOrder={renderOrder}>
      <planeGeometry />
    </mesh>
  );
};
