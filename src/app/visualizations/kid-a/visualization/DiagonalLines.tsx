import { foregroundViewBox } from './perspective';

/**
 * The cover's foreground cuts, traced from its pixels (640 × 640 cover coordinates). They start at the lower
 * edge of the grey ground band; the outer ones continue past the cover's edges for wider views.
 */
export const DiagonalLines = ({ width, height }: { width: number; height: number }) => (
  <svg
    className="kid-a-diagonals"
    viewBox={foregroundViewBox(width, height)}
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
  >
    {/* Grey bands: below the left cut, a separate light bar, inside the centre notch, beside the right cut. */}
    <path fill="#64696c" d="M102 555.5-200 680.2V688L104 561Z" />
    <path fill="#989da1" d="M241 574 245 576 217 601 204 618 196 640H182L191 621 198 609Z" />
    <path fill="#5f6467" d="M346 610 351 613 355 618V630L352 635H346Z" />
    <path fill="#515558" d="M485 555H505L613 640H571Z" />
    <g fill="#030403">
      <path d="M100 553.5-200 663.7V680.2L102 555.5Z" />
      <path d="M297 555H316L310 566 308 575 281.8 640H241Z" />
      <path d="M332 555H334L349 581 373 605 377 609 379 614 385 618 386 629 383 637 382.5 640H363L366.5 633 369.5 625 359.5 621 354.5 617 347 607 345.5 640H332Z" />
      <path d="M505 555H527L648 640H613Z" />
      <path d="M498 474.5 626 516 624 519 497 483Z" />
    </g>
  </svg>
);
