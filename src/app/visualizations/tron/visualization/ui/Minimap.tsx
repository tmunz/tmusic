import './Minimap.css';
import { useFrame, useThree } from '@react-three/fiber';
import { useRef, RefObject, useEffect, useMemo } from 'react';
import { Object3D, OrthographicCamera, Vector4 } from 'three';

interface MinimapRendererProps {
  targetRef: RefObject<Object3D | null>;
  element: HTMLElement | null;
  mapSize?: number;
  height?: number;
}

export interface MinimapViewport {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Where an overlay element sits on the canvas, in the bottom-left based pixels WebGL viewports use.
export function getMinimapViewport(
  canvas: Pick<DOMRect, 'left' | 'bottom' | 'width' | 'height'>,
  element: Pick<DOMRect, 'left' | 'bottom' | 'width' | 'height'>
): MinimapViewport | null {
  const x = Math.max(0, element.left - canvas.left);
  const y = Math.max(0, canvas.bottom - element.bottom);
  const width = Math.min(element.width, canvas.width - x);
  const height = Math.min(element.height, canvas.height - y);
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

// Draws the map into the main canvas, underneath its (transparent) overlay element. A second
// renderer would need its own copy of every texture, buffer and compiled shader in the scene.
export function MinimapRenderer({ targetRef, element, mapSize = 100, height = 80 }: MinimapRendererProps): null {
  const size = useThree(state => state.size);
  const mapCamera = useMemo(
    () => new OrthographicCamera(-mapSize / 2, mapSize / 2, mapSize / 2, -mapSize / 2, 0.1, 200),
    [mapSize]
  );
  const viewport = useRef<MinimapViewport | null>(null);
  const framesUntilMeasure = useRef(0);
  const previousViewport = useRef(new Vector4());
  const previousScissor = useRef(new Vector4());

  useEffect(() => {
    framesUntilMeasure.current = 0;
  }, [element, size]);

  // A render priority hands the frame to this component: main view first, then the map on top.
  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera);
    const target = targetRef.current;
    if (!element || !target) return;

    // Layout is static apart from resizes, so measuring it now and then is enough.
    if (framesUntilMeasure.current-- <= 0) {
      framesUntilMeasure.current = 30;
      viewport.current = getMinimapViewport(gl.domElement.getBoundingClientRect(), element.getBoundingClientRect());
    }
    const area = viewport.current;
    if (!area) return;

    mapCamera.position.set(target.position.x, target.position.y + height, target.position.z);
    mapCamera.lookAt(target.position);
    mapCamera.updateMatrixWorld();

    gl.getViewport(previousViewport.current);
    gl.getScissor(previousScissor.current);
    const scissorTest = gl.getScissorTest();
    gl.setViewport(area.x, area.y, area.width, area.height);
    gl.setScissor(area.x, area.y, area.width, area.height);
    gl.setScissorTest(true);
    // The scene's background color clears just the scissored area before drawing.
    gl.render(scene, mapCamera);
    gl.setViewport(previousViewport.current);
    gl.setScissor(previousScissor.current);
    gl.setScissorTest(scissorTest);
  }, 1);

  return null;
}

interface MinimapProps {
  targetRef: RefObject<Object3D | null>;
  size?: number;
  color: string;
  onElementReady: (element: HTMLElement | null) => void;
}

export function Minimap({ targetRef, size = 256, color, onElementReady }: MinimapProps): React.JSX.Element {
  const playerMarker = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let animationId: number;
    const updateRotation = () => {
      if (targetRef.current && playerMarker.current) {
        const rotation = -targetRef.current.rotation.y * (180 / Math.PI);
        playerMarker.current.style.transform = `translate(-50%, -50%) rotate(${rotation}deg)`;
      }
      animationId = requestAnimationFrame(updateRotation);
    };

    animationId = requestAnimationFrame(updateRotation);
    return () => cancelAnimationFrame(animationId);
  }, [targetRef]);

  return (
    <div
      ref={onElementReady}
      className="minimap"
      style={{ width: `${size}px`, height: `${size}px`, '--player-color': color } as React.CSSProperties}
    >
      <div ref={playerMarker} className="minimap-marker" />
    </div>
  );
}
