export const PANORAMA = { width: 2172, height: 724, image: require('./kid-a-panorama.png') };

/** Original flame feet placed on the corresponding summits in the extended artwork. */
export const PANORAMA_FIRES = [
  { x: 782, y: 153, sourceX: 111, sourceY: 181 },
  { x: 918, y: 220, sourceX: 214, sourceY: 222 },
];

/** One unbroken panorama through 3:1; mirror only the additional area outside that frame. */
export const panoramaFragments = (width: number, height: number) => {
  const span = (height * PANORAMA.width) / PANORAMA.height;
  const extra = Math.max(0, Math.ceil((width - span) / (span * 2)));
  return Array.from({ length: extra * 2 + 1 }, (_, index) => {
    const offset = index - extra;
    const mirror = Math.abs(offset) % 2 === 1;
    return {
      x: (width - span) / 2 + offset * span + (mirror ? span : 0),
      scaleX: (height / PANORAMA.height) * (mirror ? -1 : 1),
      scaleY: height / PANORAMA.height,
    };
  });
};
