/** The artwork's camera, measured from the lines in its photo, and the plate made of it (`plate.jpg`): the photo without
 * dummies, chairs and lettering, with the room going on to both sides up to 3:1. Its pillar is a layer of its own
 * (`pillar.png`), because the dummies pass behind it. All in px of the photo. */
export const PHOTO = {
  size: 962,
  plate: 2886,
  focal: 3500,
  /** the row that is as high as the camera */
  horizon: 424,
  pillar: { x: 190, width: 100 },
};

/** How high the camera is above the floor, and where the room is from it: the floor under the middle of the table, and
 * how far the wall behind the table is turned away (metres, radians). */
export const CAMERA = { height: 1.1475, near: 2, far: 60 };
export const ROOM = { x: 0.283, z: -11.25, turn: (31 * Math.PI) / 180 };

/** the rows that have the dance in them, from the raised hands to the feet */
const DANCE = { top: 104, bottom: 856 };

/** What a picture of that size shows, as distances from the camera's axis at a distance of 1: all of the photo's height
 * up to 3:1, less of it above that, to fill the width, until the dance would be cut; and never less than the photo's
 * width. */
export const frame = (width: number, height: number) => {
  const { size, plate, focal, horizon } = PHOTO;
  const aspect = width / height;
  const rows = aspect < 1 ? size / aspect : Math.max(DANCE.bottom - DANCE.top, Math.min(size, plate / aspect));
  // from the middle of the photo to the middle of the dance
  const cut = Math.max(0, (size - rows) / (size - DANCE.bottom + DANCE.top));
  const middle = size / 2 + cut * ((DANCE.top + DANCE.bottom) / 2 - size / 2);
  const across = (rows * aspect) / 2;
  return {
    left: -across / focal,
    right: across / focal,
    top: (horizon - middle + rows / 2) / focal,
    bottom: (horizon - middle - rows / 2) / focal,
  };
};
