import { foregroundViewBox } from './perspective';

/** Paired grey and black cuts keep the reference's foreground perspective as the terrain approaches. */
export const DiagonalLines = ({ width, height }: { width: number; height: number }) => (
  <svg
    className="kid-a-diagonals"
    viewBox={foregroundViewBox(width, height)}
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
  >
    <g fill="#979b98">
      <path d="M-200 654 110 544 101 557-200 664Z M228 640 292 555 300 555 245 640Z" />
      <path d="M321 555h7l-31 85h-14Z" />
      <path fill="#747975" d="M472 555h16l132 85h-16Z" />
      <path d="m494 467 135 43-53-5-81-28Z" />
    </g>
    <g fill="#080c0d">
      {/* Continue the left cut below the frame, so wider views never expose a cropped vertical end. */}
      <path d="M-200 662 110 552 101 565-200 672Z M246 640 300 555 317 555 276 640Z" />
      <path d="m332 555 54 51-14 19-28-25 4 40h-16Z M496 555h22l122 77v8h-12Z" />
      <path d="m494 475 135 43-53-5-81-28Z" />
    </g>
  </svg>
);
