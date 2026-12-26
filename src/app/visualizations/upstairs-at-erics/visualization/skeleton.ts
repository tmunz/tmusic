import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { Point, Pose } from './dance';

/** The two of the artwork: the one with the curls and the white vest, and the bald one. */
export type Who = 'a' | 'b';

/** The bones all lie side by side, unturned: a pose says where each of them is. */
export const BONES = [
  'torso',
  'head',
  'upperArmL',
  'forearmL',
  'handL',
  'upperArmR',
  'forearmR',
  'handR',
  'pelvis',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
];
const LEFT_AND_RIGHT = ['L', 'R'] as const;

/** The turn that points y along a direction and z as near as it gets to another. */
const facing = (along: Vector3, front: Vector3) => {
  const y = along.clone().normalize();
  const x = y.clone().cross(front).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
};

/** The joint between two parts of a limb, as far from its ends as they are long, bent towards a side. */
const bend = (from: Vector3, to: Vector3, first: number, second: number, side: Vector3) => {
  const way = to.clone().sub(from);
  const distance = Math.min(way.length(), (first + second) * 0.999);
  way.normalize();
  const along = (first * first - second * second + distance * distance) / (2 * distance);
  const off = Math.sqrt(Math.max(0, first * first - along * along));
  const across = side.clone().addScaledVector(way, -side.dot(way)).normalize();
  return {
    joint: from.clone().addScaledVector(way, along).addScaledVector(across, off),
    end: from.clone().addScaledVector(way, distance),
    across,
  };
};

const UP = new Vector3(0, 1, 0);
const vector = (point: Point) => new Vector3(...point);

/** The bones of a limb as the model has them, and their turns there, from which those of a pose are measured: towards the
 * side it bends to, or about the axis of its joint. */
const limbOf = (bone: (name: string) => Object3D, names: [string, string, string], side?: Vector3) => {
  const bones = names.map(bone) as [Object3D, Object3D, Object3D];
  const [from, joint, end] = bones.map(({ position }) => position.clone());
  const upper = joint.clone().sub(from);
  const lower = end.clone().sub(joint);
  const way = end.clone().sub(from).normalize();
  const across = side ? side.clone().addScaledVector(way, -side.dot(way)).normalize() : upper.clone().cross(lower);
  return {
    bones,
    from,
    lengths: [upper.length(), lower.length()] as const,
    turns: [facing(upper, across).invert(), facing(lower, across).invert()] as const,
  };
};

/** What a pose is shown with: the bones of a dummy, measured where the model has them, before its first pose. */
export const skeletonOf = (model: Object3D, who: Who) => {
  const bone = (name: string) => {
    const found = model.getObjectByName(who + name[0].toUpperCase() + name.slice(1));
    if (!found) throw new Error(`The dummy has no ${name}`);
    return found;
  };
  const bones = BONES.map(bone);
  const waist = bone('torso').position.clone();
  const sides = LEFT_AND_RIGHT.map((name, i) => {
    const out = i === 0 ? 1 : -1;
    const arm = limbOf(bone, [`upperArm${name}`, `forearm${name}`, `hand${name}`]);
    const leg = limbOf(bone, [`thigh${name}`, `shin${name}`, `foot${name}`], new Vector3(0, 0, 1));
    return {
      out,
      arm: { ...arm, from: arm.from.sub(waist) },
      leg: { ...leg, from: leg.from.sub(waist) },
      // the hand hangs beside the thigh, its palm to it
      hand: facing(new Vector3(out * 0.055, -0.135, 0.021), new Vector3(-out, -0.2, -0.25)).invert(),
    };
  });
  return {
    bones,
    rest: bones.map(({ position }) => position.clone()),
    pelvis: bone('pelvis'),
    torso: bone('torso'),
    head: bone('head'),
    neck: bone('head').position.clone().sub(waist),
    sides,
  };
};

const euler = (object: Object3D, { pitch, yaw, roll }: { pitch: number; yaw: number; roll: number }) =>
  object.rotation.set(pitch, yaw, roll, 'YXZ');
export type Skeleton = ReturnType<typeof skeletonOf>;

/** Brings the bones, and the root they are in, to a pose. */
export const take = (skeleton: Skeleton, root: Object3D, pose: Pose) => {
  const { pelvis, torso, head, neck, sides } = skeleton;
  root.position.set(pose.root.x, 0, pose.root.z);
  root.rotation.y = pose.root.yaw;
  pelvis.position.set(...pose.hips.at);
  euler(pelvis, pose.hips);
  torso.position.set(...pose.torso.at);
  euler(torso, pose.torso);
  head.quaternion.setFromAxisAngle(UP, pose.neck).premultiply(torso.quaternion);
  head.position.copy(neck).applyQuaternion(torso.quaternion).add(torso.position);

  sides.forEach(({ out, arm, leg, hand }, i) => {
    const [upperArm, forearm, palm] = arm.bones;
    const { elbow, wrist, hinge } = pose.arms[i];
    const down = vector(wrist).sub(vector(elbow));
    upperArm.position.copy(arm.from).applyQuaternion(torso.quaternion).add(torso.position);
    upperArm.quaternion.copy(facing(vector(elbow).sub(upperArm.position), vector(hinge))).multiply(arm.turns[0]);
    const lower = facing(down, vector(hinge)).multiply(arm.turns[1]);
    // one stiff piece with the forearm, or lying: the fingers forward and a little inwards, the palm down
    const lying = facing(new Vector3(-out * 0.3, 0.1, 1), new Vector3(0, -1, 0)).multiply(hand);
    palm.position.copy(vector(wrist));
    palm.quaternion.copy(lower).slerp(lying, pose.flat);
    // the forearm turns with the hand by half
    const along = down.normalize();
    const turned = palm.quaternion.clone().multiply(lower.clone().invert());
    const twist = 2 * Math.atan2(new Vector3(turned.x, turned.y, turned.z).dot(along), turned.w);
    const half = Math.atan2(Math.sin(twist), Math.cos(twist)) / 2;
    forearm.position.copy(vector(elbow));
    forearm.quaternion.setFromAxisAngle(along, half).multiply(lower);

    const [thigh, shin, foot] = leg.bones;
    const hip = leg.from.clone().applyQuaternion(pelvis.quaternion).add(pelvis.position);
    const ankle = vector(pose.ankles[i]);
    const { out: splay, up } = pose.feet[i];
    // the knee goes over the foot, and up from the chair where that one is turned out
    const ahead = new Vector3(
      (ankle.x - hip.x) * 1.2 + 0.6 * Math.sin(pose.hips.yaw) + out * 0.1,
      0.05 + 1.5 * splay,
      1
    );
    ahead.applyAxisAngle(UP, out * splay);
    const step = bend(hip, ankle, ...leg.lengths, ahead);
    thigh.position.copy(hip);
    thigh.quaternion.copy(facing(step.joint.clone().sub(hip), step.across)).multiply(leg.turns[0]);
    shin.position.copy(step.joint);
    shin.quaternion.copy(facing(step.end.clone().sub(step.joint), step.across)).multiply(leg.turns[1]);
    foot.position.copy(step.end);
    euler(foot, { yaw: out * (0.2 + splay) + 0.6 * pose.hips.yaw, pitch: -up, roll: 0 });
  });
};

const matrix = new Matrix4();

/** How each bone has moved what is on it, from where the model has it into the room: three rows of four numbers each. */
export const movesOf = ({ bones, rest }: Skeleton, root: Object3D, moves: Float32Array) => {
  root.updateMatrix();
  bones.forEach((bone, i) => {
    bone.updateMatrix();
    const m = matrix.multiplyMatrices(root.matrix, bone.matrix).elements;
    const { x, y, z } = rest[i];
    for (let row = 0; row < 3; row++) {
      const at = 12 * i + 4 * row;
      moves[at] = m[row];
      moves[at + 1] = m[row + 4];
      moves[at + 2] = m[row + 8];
      moves[at + 3] = m[row + 12] - m[row] * x - m[row + 4] * y - m[row + 8] * z;
    }
  });
};
