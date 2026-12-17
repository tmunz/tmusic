import React, { useRef, useImperativeHandle, forwardRef, createRef } from 'react';
import { Vector3, Raycaster, Intersection, Object3D } from 'three';
import { BeamSection, BeamSectionApi, BeamSectionProps } from './BeamSection';
import { useFrame, useThree } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';

export interface BeamApi {
  setBeam: (start: Vector3, direction: Vector3) => void;
}

interface BeamProps {
  maxBounces?: number;
  enableRainbow?: boolean;
  children?: React.ReactNode;
  data?: SampleProvider;
  dataRatio?: number;
  deflection?: (inDirection: Vector3, faceNormal: Vector3) => Vector3;
}

export const MAX_BOUNCES = 10;
const MIRROR_FUNCTION = (inDirection: Vector3, faceNormal: Vector3) =>
  new Vector3().subVectors(inDirection, faceNormal.multiplyScalar(2 * inDirection.dot(faceNormal))).normalize();

export const Beam = forwardRef<BeamApi, BeamProps>(
  ({ maxBounces = MAX_BOUNCES, deflection = MIRROR_FUNCTION, data, dataRatio, children }, ref) => {
    const beamStartRef = useRef<{ start: Vector3; direction: Vector3 }>({
      start: new Vector3(),
      direction: new Vector3(1, 0, 0),
    });
    const beamSectionsRef = useRef<(BeamSectionApi | null)[]>([]);
    const hitObjectsRefs = useRef<(React.RefObject<Object3D | null> | null)[]>([]);
    const { width, height } = useThree(state => state.viewport);
    const far = Math.hypot(width / 2, height / 2);
    const { current: raycaster } = useRef<Raycaster>(new Raycaster());
    raycaster.far = far;

    const calculateBeamSection = (
      start: Vector3,
      direction: Vector3,
      startNormal?: Vector3
    ): { start: Vector3; end: Vector3; endNormal?: Vector3; orientation: number } => {
      raycaster.set(start, direction);
      let intersections: Intersection[] = [];

      hitObjectsRefs.current.forEach(hitObjectRef => {
        const childObject = hitObjectRef?.current;
        if (childObject instanceof Object3D) {
          const hitResults = raycaster.intersectObject(childObject, false);
          intersections = intersections.concat(hitResults);
        }
      });

      const hit = intersections.find(intersection => intersection.distance >= 1e-6);
      let orientation = 1;
      if (startNormal) {
        orientation = Math.sign(new Vector3().crossVectors(startNormal, direction).z);
      }
      if (hit) {
        const globalNormal = hit.face?.normal?.clone().applyMatrix4(hit.object.matrixWorld).normalize();
        return { start, end: hit.point, endNormal: globalNormal, orientation };
      } else {
        return { start, end: direction.multiplyScalar(far), orientation };
      }
    };

    const calculateBeamSections = (start: Vector3, direction: Vector3) => {
      let remainingRays = maxBounces + 1;
      const sections: { start: Vector3; end: Vector3; endNormal?: Vector3; orientation: number }[] = [
        calculateBeamSection(start, direction),
      ];

      while (remainingRays > 0) {
        const prev = sections[sections.length - 1];
        const inDirection = new Vector3().subVectors(prev.end, prev.start).normalize();
        const startNormal = prev.endNormal;
        if (!startNormal) break;
        const curr = calculateBeamSection(prev.end, deflection(inDirection, startNormal), startNormal);
        sections.push(curr);
        remainingRays--;
      }
      return sections;
    };

    useImperativeHandle(
      ref,
      () => ({
        setBeam: (start: Vector3, direction: Vector3) => {
          beamStartRef.current = { start, direction };
        },
      }),
      [children]
    );

    useFrame(() => {
      const sections = calculateBeamSections(beamStartRef.current.start, beamStartRef.current.direction);
      for (let i = 0; i < MAX_BOUNCES + 1; i++) {
        if (i === 0) {
          if (sections[0]) {
            beamSectionsRef.current[i]?.adjustBeam(sections[0].start, sections[0].end, 1, sections[0].orientation);
          } else {
            beamSectionsRef.current[i]?.setInactive();
          }
        } else if (i === MAX_BOUNCES) {
          const lastSectionIdx = Math.min(maxBounces, sections.length - 1);
          const lastSection = sections[lastSectionIdx];
          if (lastSection && !lastSection.endNormal) {
            beamSectionsRef.current[i]?.adjustBeam(lastSection.start, lastSection.end, 2.2, lastSection.orientation);
          } else {
            beamSectionsRef.current[i]?.setInactive();
          }
        } else {
          const section = sections[i];
          if (section && i <= maxBounces && section.endNormal) {
            beamSectionsRef.current[i]?.adjustBeam(section.start, section.end, 1, section.orientation);
          } else {
            beamSectionsRef.current[i]?.setInactive();
          }
        }
      }
    });

    React.Children.forEach(children, (_, i) => {
      if (!hitObjectsRefs.current[i]) {
        hitObjectsRefs.current[i] = createRef<Object3D>();
      }
    });

    return (
      <>
        {React.Children.map(children, (child, index) =>
          React.cloneElement(child as React.ReactElement<{ ref?: React.Ref<Object3D> }>, {
            ref: hitObjectsRefs.current[index],
          })
        )}
        {Array.from({ length: MAX_BOUNCES + 1 }).map((_, i) => {
          let beamSectionProps: BeamSectionProps = {};
          if (i === 0) {
            beamSectionProps = {
              intensity: 1.8,
              enableGlow: true,
              enableFlare: true,
              startFade: 5,
              colorRatio: 0.2,
            };
          } else if (i !== MAX_BOUNCES) {
            beamSectionProps = {
              intensity: 1.4,
              startSize: 0.1,
              endSize: 0.6,
              startFade: 0.3,
              endFade: 7,
              colorRatio: 0.2,
            };
          } else {
            beamSectionProps = {
              intensity: 1.4,
              startSize: 0.3,
              endSize: 1,
              startFade: 2,
              endFade: 8,
              colorRatio: 1,
              data,
              dataRatio,
            };
          }
          return (
            <BeamSection
              key={i}
              ref={((e: BeamSectionApi) => (beamSectionsRef.current[i] = e)) as any}
              {...beamSectionProps}
            />
          );
        })}
      </>
    );
  }
);
