import { useRef, useMemo, useEffect, useState, CSSProperties } from 'react';
import { Canvas, RootState, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera } from '@react-three/drei';
import {
  IUniform,
  Mesh,
  NearestFilter,
  LinearFilter,
  LinearMipmapLinearFilter,
  Texture,
  TextureLoader,
  ShaderMaterial,
} from 'three';

export type ObjectFit = 'contain' | 'cover' | 'fill';

export const DEFAULT_IMAGE = 'image';

export const DEFAULT_FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D image;

  void main() {
    gl_FragColor = texture2D(image, vUv);
  }
`;

const DEFAULT_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec2 vPosition;
  varying vec2 vSize;
  
  void main() {
    vUv = uv;
    vSize = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
    vPosition = vec2(position + 0.5) * vSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export interface ShaderImageThreeProps {
  imageUrls?: Record<string, string>;
  objectFit?: ObjectFit;
  vertexShader?: string;
  fragmentShader?: string;
  getUniforms?: (rootState: RootState) => Record<string, IUniform>;
  style?: CSSProperties;
  imageFilter?: typeof NearestFilter | typeof LinearFilter;
  /** Gives the images smaller versions of themselves, for shaders that draw them much smaller than they are. */
  mipmaps?: boolean;
}

export function getScale(
  texture: { width: number; height: number },
  container: { width: number; height: number },
  objectFit: ObjectFit
): { x: number; y: number } {
  const scaleX = container.width / texture.width;
  const scaleY = container.height / texture.height;

  switch (objectFit) {
    case 'cover': {
      const scale = Math.max(scaleX, scaleY);
      return { x: scale, y: scale };
    }
    case 'contain': {
      const scale = Math.min(scaleX, scaleY);
      return { x: scale, y: scale };
    }
    case 'fill': {
      return { x: scaleX, y: scaleY };
    }
    default:
      return { x: 1, y: 1 };
  }
}

export const ShaderImageThreePlane = ({
  imageUrls = {},
  vertexShader = DEFAULT_VERTEX_SHADER,
  fragmentShader = DEFAULT_FRAGMENT_SHADER,
  objectFit = 'cover',
  getUniforms = () => ({}),
  imageFilter = LinearFilter,
  mipmaps = false,
}: ShaderImageThreeProps) => {
  const ref = useRef<Mesh>(null);
  const materialRef = useRef<ShaderMaterial>(null);
  const [textures, setTextures] = useState<Record<string, { loaded: boolean; url: string; data?: Texture }>>({});
  const rootState = useThree();

  useEffect(() => {
    Object.entries(imageUrls).forEach(([id, url]) => {
      setTextures(textures => {
        if (textures[id]?.url === url) {
          return textures;
        } else {
          new TextureLoader().load(url, textureData => {
            setTextures(textures => {
              const previous = textures[id];
              if (previous?.url !== url) {
                textureData.dispose();
                return textures;
              }
              if (previous.data !== textureData) {
                previous.data?.dispose();
              }
              return { ...textures, [id]: { url, data: textureData, loaded: true } };
            });
          });
          return { ...textures, [id]: { loaded: !!textures[id]?.data, url, data: textures[id]?.data } };
        }
      });
    });
  }, [imageUrls]);

  const getUniformsWithTextures = () => {
    const imageUniforms = Object.keys(imageUrls).reduce((agg, id) => {
      const texture = textures[id];
      if (texture?.loaded && texture.data) {
        texture.data.magFilter = imageFilter;
        texture.data.minFilter = mipmaps ? LinearMipmapLinearFilter : imageFilter;
        return { ...agg, [id]: { value: texture.data } };
      } else {
        return agg;
      }
    }, {});
    return { ...getUniforms(rootState), ...imageUniforms };
  };

  const shaderMaterial = useMemo(() => {
    return new ShaderMaterial({
      transparent: true,
      uniforms: getUniformsWithTextures(),
      vertexShader,
      fragmentShader,
    });
  }, [vertexShader, fragmentShader, textures, getUniforms]);

  useEffect(() => {
    return () => {
      if (materialRef.current) {
        materialRef.current.dispose();
      }
      Object.values(textures).forEach(texture => {
        if (texture.data) {
          texture.data.dispose();
        }
      });
    };
  }, []);

  useEffect(() => {
    const mainTexture = textures[DEFAULT_IMAGE];
    if (ref.current) {
      if (mainTexture?.loaded) {
        const texture = mainTexture.data?.image as { width: number; height: number };
        const scale = getScale(texture, rootState.size, objectFit);
        ref.current.scale.set(texture.width * scale.x, texture.height * scale.y, 1);
      } else {
        ref.current.scale.set(rootState.size.width, rootState.size.height, 1);
      }
    }
  }, [rootState.size, textures, ref.current, objectFit]);

  useFrame(() => {
    const material = materialRef.current;
    if (material) {
      const newUniforms = getUniformsWithTextures() as Record<string, IUniform>;
      Object.entries(newUniforms).forEach(([key, uniform]) => {
        material.uniforms[key].value = uniform.value;
      });
      material.uniformsNeedUpdate = true;
    }
  });

  const isMainImageMissing = DEFAULT_IMAGE in imageUrls && !textures[DEFAULT_IMAGE]?.loaded;

  return (
    <mesh ref={ref} visible={!isMainImageMissing}>
      <planeGeometry />
      <primitive ref={materialRef} object={shaderMaterial} attach="material" transparency />
    </mesh>
  );
};

export const ShaderImageThree = (props: ShaderImageThreeProps) => {
  return (
    <Canvas
      orthographic
      style={props.style}
      gl={{
        antialias: false,
        stencil: false,
        depth: false,
      }}
    >
      <OrthographicCamera makeDefault near={0} far={2} position={[0, 0, 1]} />
      <ShaderImageThreePlane {...props} />
    </Canvas>
  );
};
