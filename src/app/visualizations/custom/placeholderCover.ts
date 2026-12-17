// The cover of a visualization that has none of its own: an empty sleeve.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#141414"/>
  <rect x="40" y="40" width="320" height="320" rx="12" fill="none" stroke="#fafafa" stroke-width="4" stroke-dasharray="14 12" opacity=".7"/>
  <circle cx="200" cy="200" r="78" fill="none" stroke="#fafafa" stroke-width="4" opacity=".7"/>
  <circle cx="200" cy="200" r="12" fill="#fafafa" opacity=".7"/>
</svg>`;

export const PLACEHOLDER_COVER = `data:image/svg+xml,${encodeURIComponent(svg)}`;
