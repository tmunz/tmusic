import { useEffect, useMemo } from 'react';
import {
  BoxGeometry,
  BufferGeometry,
  Color as RgbColor,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
} from 'three';
import { Brick, ROW } from './bricks';

const MOST_BRICKS = 12000;
const MOST_STUDS = 16000;
const STUD = { radius: 0.3, height: 0.2 };
/** How dark the seams between bricks are: faint, as in the video. */
const SEAM = 0.22;
/** How much the bricks differ in tint and gloss, and how visible their scratches are. */
const VARIANCE = 1;
const SCRATCHES = 1;

/** Rounds the edges of the unit boxes by the light, draws the gap to the next brick, and wears each brick a little. */
const roundEdges = (material: MeshStandardMaterial) => {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vPlace;\nvarying vec3 vHalf;\nvarying vec3 vFace;\nvarying vec3 vBrick;'
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHalf = vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2]) * .5;
        vPlace = position * vHalf * 2.;
        vFace = normal;
        vBrick = instanceMatrix[3].xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPlace;
        varying vec3 vHalf;
        varying vec3 vFace;
        varying vec3 vBrick;
        uniform mat3 normalMatrix;

        vec4 hash4(float seed) {
          return fract(sin(vec4(seed, seed * 1.31 + 7.1, seed * .73 + 3.7, seed * 1.93 + 1.3)) * 43758.5453);
        }

        /** Fine scratches on a face, by its own coordinates and size: 1 on a scratch. */
        float scratches(vec2 at, vec2 extent, float seed) {
          float marks = 0.;
          for (int i = 0; i < 5; i++) {
            vec4 r = hash4(seed + float(i) * 17.3);
            if (r.w < .45) continue;
            vec2 from = (r.xy * 2. - 1.) * extent;
            float angle = r.z * 6.2832;
            vec2 along = vec2(cos(angle), sin(angle));
            vec2 to = at - from;
            float away = length(to - clamp(dot(to, along), 0., .15 + r.w * .7) * along);
            float pixel = fwidth(away);
            // thinner than a pixel, a scratch fades instead of growing
            marks = max(marks, (1. - smoothstep(.004, .004 + pixel * 1.5, away)) * min(1., .012 / max(pixel, 1e-4)));
          }
          return marks;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        const float SEAM = ${SEAM};
        vec4 brick = hash4(dot(vBrick, vec3(12.9898, 78.233, 37.719)));
        // no two bricks quite the same: a slightly different tint each
        diffuseColor.rgb *= 1. + ${VARIANCE.toFixed(3)} * (brick.xyz - .5) * vec3(.07, .05, .07);
        vec2 onFace = abs(vFace.z) > .5 ? vPlace.xy : abs(vFace.x) > .5 ? vPlace.zy : vPlace.xz;
        vec2 faceHalf = abs(vFace.z) > .5 ? vHalf.xy : abs(vFace.x) > .5 ? vHalf.zy : vHalf.xz;
        float worn = ${SCRATCHES.toFixed(3)} * scratches(onFace, faceHalf, dot(vBrick + vFace * 3.1, vec3(3.17, 5.71, 7.13)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.2 + .05, .35 * worn);
        vec3 across = 1. - abs(vFace);
        vec3 toEdge = vHalf - abs(vPlace) + (1. - across) * 9.;
        float nearest = min(toEdge.x, min(toEdge.y, toEdge.z));
        float pixel = fwidth(nearest);
        diffuseColor.rgb *= 1. - SEAM * (1. - smoothstep(.006, .018 + pixel, nearest)) * min(1., .05 / max(pixel, 1e-4));`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + ${VARIANCE.toFixed(3)} * (brick.w - .5) * .25 + worn * .35, .05, 1.);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 bend = across * sign(vPlace) * (1. - smoothstep(vec3(0.), vec3(.05), toEdge));
        normal = normalize(normalMatrix * (vFace + bend * .4));`
      );
  };
};

const createMesh = (geometry: BufferGeometry, material: MeshStandardMaterial, most: number) => {
  const mesh = new InstancedMesh(geometry, material, most);
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
};

const colors = new Map<string, RgbColor>();
const rgb = (color: string) => {
  if (!colors.has(color)) colors.set(color, new RgbColor(color));
  return colors.get(color)!;
};

const put = (mesh: InstancedMesh, i: number, size: number[], place: number[], color: RgbColor, shade: number) => {
  const matrix = mesh.instanceMatrix.array;
  const at = i * 16;
  matrix[at] = size[0];
  matrix[at + 5] = size[1];
  matrix[at + 10] = size[2];
  matrix[at + 12] = place[0];
  matrix[at + 13] = place[1];
  matrix[at + 14] = place[2];
  matrix[at + 15] = 1;
  mesh.instanceColor!.setXYZ(i, color.r * shade, color.g * shade, color.b * shade);
};

/** No two bricks are quite the same. */
const shadeOf = ({ x, y, z }: Brick) => {
  const noise = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return 0.9 + 0.15 * (noise - Math.floor(noise));
};

/** Draws bricks; `lay` replaces the ones that lie there. */
export const useBricks = () => {
  const bricks = useMemo(() => {
    const plastic = { roughness: 0.38, metalness: 0 };
    const boxMaterial = new MeshStandardMaterial(plastic);
    roundEdges(boxMaterial);
    const boxes = createMesh(new BoxGeometry(1, 1, 1), boxMaterial, MOST_BRICKS);
    const studs = createMesh(new CylinderGeometry(1, 1, 1, 18), new MeshStandardMaterial(plastic), MOST_STUDS);
    const lay = (laid: Brick[]) => {
      let stud = 0;
      const count = Math.min(laid.length, MOST_BRICKS);
      for (let i = 0; i < count; i++) {
        const brick = laid[i];
        const { x, y, z, width, depth } = brick;
        const color = rgb(brick.color);
        const shade = shadeOf(brick);
        put(boxes, i, [width, ROW, depth], [x + width / 2, (y + 0.5) * ROW, z + depth / 2], color, shade);
        for (let along = 0; along < width; along++) {
          if (!brick.studs[along]) continue;
          for (let back = 0; back < depth && stud < MOST_STUDS; back++) {
            const place = [x + along + 0.5, (y + 1) * ROW + STUD.height / 2, z + back + 0.5];
            put(studs, stud++, [STUD.radius, STUD.height, STUD.radius], place, color, shade);
          }
        }
      }
      [boxes, studs].forEach((mesh, i) => {
        mesh.count = [count, stud][i];
        [mesh.instanceMatrix, mesh.instanceColor!].forEach(attribute => {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
          attribute.needsUpdate = true;
        });
      });
    };
    return { meshes: [boxes, studs], lay };
  }, []);

  useEffect(
    () => () =>
      bricks.meshes.forEach(mesh => {
        mesh.geometry.dispose();
        (mesh.material as MeshStandardMaterial).dispose();
        mesh.dispose();
      }),
    [bricks]
  );
  return bricks;
};
