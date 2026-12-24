import { useId } from 'react';
import { COVER_SIZE, foregroundViewBox } from './perspective';

const ARTWORK = {
  full: require('./kid-a-landscape.png'),
  mask: require('./kid-a-effects.png'),
};
/** The cover columns whose lines continue outwards: the cleanest on either side, where the band is complete. */
const LEFT_COLUMN = 90;
const RIGHT_COLUMN = 632;

/** The cover's own grey ground lines (the red channel of the effects mask), extended sideways for wider views. */
export const ArtworkGround = ({ width, height }: { width: number; height: number }) => {
  const id = useId();
  const span = (width / height) * COVER_SIZE;
  const left = (COVER_SIZE - span) / 2;
  const right = left + span;
  const ground = <image href={ARTWORK.full} width={COVER_SIZE} height={COVER_SIZE} mask={`url(#${id}-ground)`} />;
  // The centre of one column, stretched: sampling its edges would blend in the neighbouring columns.
  const stretched = (column: number, x: number, extent: number) => (
    <svg
      x={x}
      y={0}
      width={extent}
      height={COVER_SIZE}
      viewBox={`${column + 0.45} 0 0.1 ${COVER_SIZE}`}
      preserveAspectRatio="none"
    >
      {ground}
    </svg>
  );
  return (
    <svg
      className="kid-a-ground"
      viewBox={foregroundViewBox(width, height)}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <filter id={`${id}-red`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 1 0" />
        </filter>
        <mask id={`${id}-ground`} maskUnits="userSpaceOnUse" x="0" y="0" width={COVER_SIZE} height={COVER_SIZE}>
          <image href={ARTWORK.mask} width={COVER_SIZE} height={COVER_SIZE} filter={`url(#${id}-red)`} />
        </mask>
      </defs>
      {left < LEFT_COLUMN && stretched(LEFT_COLUMN, left, LEFT_COLUMN - left)}
      <svg
        x={LEFT_COLUMN}
        y={0}
        width={RIGHT_COLUMN + 1 - LEFT_COLUMN}
        height={COVER_SIZE}
        viewBox={`${LEFT_COLUMN} 0 ${RIGHT_COLUMN + 1 - LEFT_COLUMN} ${COVER_SIZE}`}
      >
        {ground}
      </svg>
      {right > RIGHT_COLUMN + 1 && stretched(RIGHT_COLUMN, RIGHT_COLUMN + 1, right - RIGHT_COLUMN - 1)}
    </svg>
  );
};
