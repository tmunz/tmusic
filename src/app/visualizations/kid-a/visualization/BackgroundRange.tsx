import { useId } from 'react';
import { PANORAMA, PANORAMA_FIRES, panoramaFragments } from './panorama';

const ARTWORK = {
  sky: require('./kid-a-sky.png'),
  full: require('./kid-a-landscape.png'),
  mask: require('./kid-a-effects.png'),
};

interface BackgroundRangeProps {
  width: number;
  height: number;
  reducedMotion: boolean;
}

/** The extended painting retains its vertical scale; only views wider than 3:1 need mirrored continuations. */
export const BackgroundRange = ({ width, height, reducedMotion }: BackgroundRangeProps) => {
  const id = useId();
  const scale = height / PANORAMA.height;
  const fireScale = PANORAMA.height / 640;
  return (
    <div className="kid-a-background" aria-hidden="true">
      <img className="kid-a-sky" src={ARTWORK.sky} alt="" />
      {/* The cover's red light at the foot of the distant range, where the gaps between the peaks reach lowest. */}
      <div className="kid-a-glow" />
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" className="kid-a-range">
        <defs>
          {[0, 1].map(fire => (
            <filter key={fire} id={`${id}-channel-${fire}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values={
                  fire === 0
                    ? '0 1 0 0 0  0 1 0 0 0  0 1 0 0 0  0 0 0 1 0'
                    : '0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 0 1 0'
                }
              />
            </filter>
          ))}
          {[0, 1].map(fire => (
            <filter
              key={fire}
              id={`${id}-flicker-${fire}`}
              filterUnits="userSpaceOnUse"
              x={fire === 0 ? 58 : 194}
              y={fire === 0 ? 106 : 185}
              width={fire === 0 ? 110 : 48}
              height={fire === 0 ? 85 : 46}
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.025 0.06"
                numOctaves="2"
                seed={fire + 4}
                result="flicker"
              >
                {!reducedMotion && (
                  <animate
                    attributeName="baseFrequency"
                    values="0.025 0.06;0.04 0.085;0.025 0.06"
                    dur={fire === 0 ? '1.6s' : '1.25s'}
                    repeatCount="indefinite"
                  />
                )}
              </feTurbulence>
              <feDisplacementMap
                in="SourceGraphic"
                in2="flicker"
                scale={reducedMotion ? 0 : 5}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          ))}
          {[0, 1].map(fire => (
            <mask key={fire} id={`${id}-fire-${fire}`} maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="640">
              <image href={ARTWORK.mask} width="640" height="640" filter={`url(#${id}-channel-${fire})`} />
            </mask>
          ))}
        </defs>
        {panoramaFragments(width, height).map((fragment, index) => (
          <g
            key={index}
            className="kid-a-range-fragment"
            transform={`translate(${fragment.x} 0) scale(${fragment.scaleX} ${fragment.scaleY})`}
          >
            <image
              className="kid-a-original-range"
              href={PANORAMA.image}
              width={PANORAMA.width}
              height={PANORAMA.height}
            />
          </g>
        ))}
        <g transform={`translate(${(width - height * 3) / 2} 0) scale(${scale})`}>
          {PANORAMA_FIRES.map((anchor, fire) => (
            <g
              key={fire}
              transform={`translate(${anchor.x - anchor.sourceX * fireScale} ${anchor.y - anchor.sourceY * fireScale}) scale(${fireScale})`}
            >
              <g className={`kid-a-fire kid-a-fire-${fire}`} filter={`url(#${id}-flicker-${fire})`}>
                <image href={ARTWORK.full} width="640" height="640" mask={`url(#${id}-fire-${fire})`} />
              </g>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
};
