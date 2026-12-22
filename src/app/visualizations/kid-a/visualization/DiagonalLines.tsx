import { foregroundViewBox } from './perspective';

/** The cover's dark foreground cuts stay fixed while the painted landscape grows behind them. */
export const DiagonalLines = ({ width, height }: { width: number; height: number }) => (
  <svg
    className="kid-a-diagonals"
    viewBox={foregroundViewBox(width, height)}
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
  >
    <g fill="#080c0d">
      {/* Continue the left cut below the frame, so wider views never expose a cropped vertical end. */}
      <path d="M-200 662 110 552 101 565-200 672Z M246 640 300 555 317 555 276 640Z" />
      <path d="m332 555 54 51-14 19-28-25 4 40h-16Z M496 555h22l122 77v8h-12Z" />
      <path d="m494 475 135 43-53-5-81-28Z" />
    </g>
  </svg>
);
