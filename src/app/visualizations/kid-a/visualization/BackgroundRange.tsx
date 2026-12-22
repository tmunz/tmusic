import { useId } from 'react';
import { COVER_RIDGE_PATH } from './mountainMaterial';

const ARTWORK = {
  sky: require('./kid-a-sky.png'),
  full: require('./kid-a-landscape.png'),
  mask: require('./kid-a-effects.png'),
};

interface BackgroundRangeProps {
  width: number;
  height: number;
  materialUrl?: string;
  reducedMotion: boolean;
}

/** The cover fills the original vertical space; mirrored continuations extend only along the sides. */
export const BackgroundRange = ({ width, height, materialUrl, reducedMotion }: BackgroundRangeProps) => {
  const id = useId();
  const size = height;
  const middle = Math.ceil(width / (size * 2));
  const count = middle * 2 + 1;
  return (
    <div className="kid-a-background" aria-hidden="true">
      <img className="kid-a-sky" src={ARTWORK.sky} alt="" />
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" className="kid-a-range">
        <defs>
          <clipPath id={`${id}-ridge`}>
            <path d={COVER_RIDGE_PATH} />
          </clipPath>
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
        {Array.from({ length: count }, (_, index) => (
          <g
            key={index}
            className="kid-a-range-fragment"
            transform={`translate(${(width - size) / 2 + (index - middle) * size + (Math.abs(index - middle) % 2 ? size : 0)} 0) scale(${((Math.abs(index - middle) % 2 ? -1 : 1) * size) / 640} ${size / 640})`}
          >
            <g className="kid-a-original-range" clipPath={`url(#${id}-ridge)`}>
              {materialUrl && <image href={materialUrl} width="640" height="640" />}
            </g>
            {index === middle &&
              [0, 1].map(fire => (
                <g key={fire} className={`kid-a-fire kid-a-fire-${fire}`} filter={`url(#${id}-flicker-${fire})`}>
                  <image href={ARTWORK.full} width="640" height="640" mask={`url(#${id}-fire-${fire})`} />
                </g>
              ))}
          </g>
        ))}
      </svg>
    </div>
  );
};
