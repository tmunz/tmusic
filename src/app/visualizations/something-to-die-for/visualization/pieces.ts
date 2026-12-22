/**
 * The cover's fields of color, reconstructed as solid, straight-edged pieces. Covered edges continue underneath
 * the foreground pieces, so moving a piece reveals its original shape rather than a traced cut-out.
 */
export interface Piece {
  /** which of the colors */
  color: number;
  /** its corners, x and y in turn: from the left and from the top of the cover */
  outline: number[];
}

/** the side of the cover that the corners are measured on */
export const SIZE = 1000;
export const GROUND = '#b7dccf';
export const COLORS = ['#fe1198', '#265dfe', '#eafc0e', '#10fe30', '#171e22'];
export const BLACK = 4;

/** In the order they are painted in: a piece is before those that lie over it. */
export const PIECES: Piece[] = [
  { color: 4, outline: [154, 681, 247, 783, 154, 783] },
  { color: 0, outline: [543, 826, 689, 826, 724, 866, 793, 866, 793, 942, 683, 942, 595, 863, 543, 863] },
  // The thin horizontal branch moves separately from the broad diagonal ribbon.
  { color: 3, outline: [418, 701, 527, 798, 543, 826, 543, 863, 560, 918, 418, 768] },
  { color: 3, outline: [527, 798, 662, 798, 689, 826, 543, 826] },
  { color: 4, outline: [491, 866, 511, 866, 543, 898, 543, 866, 589, 866, 589, 942, 491, 942] },
  { color: 2, outline: [381, 221, 530, 221, 530, 380] },
  { color: 1, outline: [248, 221, 424, 221, 424, 374] },
  { color: 1, outline: [150, 420, 257, 505, 150, 604] },
  { color: 0, outline: [658, 664, 917, 664, 791, 787] },
  { color: 3, outline: [684, 490, 684, 623, 576, 623] },
  { color: 2, outline: [777, 221, 917, 221, 792, 344] },
  { color: 0, outline: [45, 220, 86, 220, 86, 368, 45, 368] },
  { color: 2, outline: [251, 436, 293, 436, 418, 565, 418, 591] },
  { color: 3, outline: [543, 389, 695, 389, 725, 419, 543, 419] },
  { color: 0, outline: [601, 419, 793, 419, 793, 587] },
  { color: 2, outline: [421, 377, 518, 479, 421, 479] },
  { color: 3, outline: [274, 436, 421, 287, 421, 496] },
  { color: 4, outline: [291, 440, 422, 440, 422, 565] },
  { color: 2, outline: [689, 664, 791, 664, 791, 756] },
  // Equal-width strips leave an open gap between the blue rows.
  { color: 0, outline: [858, 400, 959, 400, 959, 429, 858, 429] },
  { color: 2, outline: [858, 429, 959, 429, 959, 448, 858, 448] },
  { color: 3, outline: [858, 448, 959, 448, 959, 561, 858, 561] },
  { color: 0, outline: [858, 561, 959, 561, 959, 574, 858, 574] },
  { color: 1, outline: [858, 574, 959, 574, 959, 605, 858, 605] },
  { color: 1, outline: [858, 642, 959, 642, 959, 685, 858, 685] },
  { color: 0, outline: [858, 685, 959, 685, 959, 734, 858, 734] },
  // The blue body joins the two lower triangles along the cover's horizontal edge.
  // Its lower ledge joins the lower blue row without filling the open gap above.
  { color: 1, outline: [786, 574, 858, 574, 858, 642, 913, 642, 913, 695, 786, 695] },
  { color: 1, outline: [786, 476, 880, 574, 786, 574] },
  { color: 1, outline: [738, 839, 898, 839, 898, 682] },
  { color: 1, outline: [878, 695, 913, 695, 913, 730] },
  { color: 3, outline: [646, 221, 692, 221, 792, 314, 792, 347] },
  { color: 0, outline: [692, 221, 788, 221, 788, 311] },
  { color: 1, outline: [223, 887, 285, 887, 341, 942, 260, 942] },
  { color: 2, outline: [858, 895, 959, 895, 959, 942, 904, 942] },
  { color: 3, outline: [858, 866, 959, 866, 959, 895, 858, 895] },
  { color: 0, outline: [89, 625, 239, 625, 220, 646, 89, 646] },
  { color: 3, outline: [527, 644, 656, 644, 634, 668, 527, 668] },
  // The black diagonal continues behind both the magenta point and the blue triangle.
  { color: 4, outline: [735, 400, 913, 221, 959, 221, 959, 400] },
  { color: 1, outline: [851, 221, 913, 221, 913, 290] },
  {
    color: 0,
    outline: [530, 221, 646, 221, 792, 347, 792, 386, 770, 366, 735, 400, 724, 389, 530, 389],
  },
  // These two sit over an unbroken magenta field. The dark rectangle is a whole piece beneath the blue triangle.
  { color: 4, outline: [530, 232, 589, 232, 589, 343, 530, 343] },
  { color: 1, outline: [530, 268, 589, 343, 530, 343] },
  { color: 2, outline: [593, 230, 616, 226, 711, 316, 690, 347] },
  { color: 4, outline: [421, 268, 545, 390, 545, 508, 421, 377] },
  { color: 1, outline: [418, 918, 517, 918, 503, 942, 418, 942] },
  { color: 0, outline: [285, 887, 315, 887, 378, 942, 341, 942] },
  { color: 3, outline: [288, 324, 329, 360, 288, 398] },
  { color: 2, outline: [86, 339, 287, 339, 287, 385, 253, 385, 224, 355, 86, 355] },
  { color: 1, outline: [150, 223, 251, 339, 150, 339] },
  { color: 0, outline: [357, 541, 401, 579, 357, 613] },
  // Two whole right triangles overlap, with the larger one continuing behind the black field.
  { color: 1, outline: [305, 591, 527, 591, 527, 812] },
  { color: 1, outline: [479, 668, 595, 668, 595, 784] },
  { color: 0, outline: [592, 668, 616, 668, 712, 754, 690, 784, 631, 777] },
  { color: 4, outline: [595, 668, 690, 784, 595, 784] },
  { color: 1, outline: [288, 773, 310, 793, 310, 821, 288, 843] },
  { color: 0, outline: [46, 475, 78, 475, 46, 507] },
  // The yellow branches continue beneath the blue, with the narrow connector as its own quadrilateral.
  { color: 2, outline: [86, 420, 150, 420, 150, 594, 86, 594] },
  { color: 2, outline: [39, 594, 89, 594, 89, 825, 39, 766] },
  { color: 2, outline: [89, 594, 150, 594, 150, 627, 89, 627] },
  { color: 2, outline: [150, 604, 239, 499, 239, 627, 150, 627] },
  // The left blue arm and stem share only a short edge, so their larger fields can glide independently.
  { color: 1, outline: [45, 326, 86, 368, 86, 385, 45, 445] },
  { color: 1, outline: [86, 355, 224, 355, 253, 385, 86, 385] },
  { color: 1, outline: [45, 445, 86, 385, 104, 385, 104, 506, 86, 493] },
  { color: 1, outline: [86, 493, 86, 594, 46, 594, 46, 506, 73, 479, 45, 445] },
  { color: 4, outline: [223, 449, 318, 560, 223, 560] },
  { color: 1, outline: [45, 773, 104, 830, 104, 942, 51, 942, 73, 919, 45, 890] },
  { color: 0, outline: [104, 789, 287, 789, 287, 834, 255, 834, 287, 868, 104, 868] },
  // The green points are complete triangles, with their covered edges continuing beneath the black.
  { color: 3, outline: [221, 644, 368.03, 644, 224, 821] },
  { color: 3, outline: [313, 727, 385, 770, 313, 858] },
  // The two black triangles overlap along the right edge to preserve the solid chevron at rest.
  { color: 4, outline: [235, 644, 418, 644, 418, 797.72] },
  { color: 4, outline: [273, 887, 418, 735.53, 418, 887] },
  { color: 4, outline: [92, 806, 223, 806, 239, 830, 104, 830, 92, 820] },
  { color: 0, outline: [92, 714, 146, 783, 223, 783, 223, 806, 92, 806] },
  { color: 2, outline: [315, 887, 418, 887, 418, 942, 378, 942] },
  { color: 3, outline: [418, 812, 513, 918, 418, 918] },
  { color: 1, outline: [239, 560, 299, 560, 239, 627] },
];
