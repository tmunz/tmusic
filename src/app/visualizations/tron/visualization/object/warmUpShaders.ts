import { Light, Material, Mesh, Object3D, OrthographicCamera, Scene, Vector4, WebGLRenderer } from 'three';
import { createWireframeCreateMaterial } from './useWireframeCreate';
import { createWireframeDestructMaterial } from './useWireframeDestruct';

// Draws the given objects once into a single pixel of the canvas, lit and fogged like the scene.
//
// A shader is compiled the first time something is drawn with it, and the browser then waits
// for the graphics driver: a visible hitch if it happens while driving. Drawing every variant
// once up front moves all of that to the moment of loading. It has to be a real draw to the
// canvas: an offscreen target uses differently configured programs (no tone mapping, another
// colour space), and merely compiling still leaves the wait for the first use.
export function drawOnceToWarmUp(gl: WebGLRenderer, scene: Scene, objects: Object3D[]) {
  const warmup = new Scene();
  warmup.fog = scene.fog;
  warmup.environment = scene.environment;
  scene.traverse(child => {
    if (child instanceof Light) warmup.add(child.clone());
  });
  objects.forEach(object => warmup.add(object));
  warmup.traverse(child => {
    child.frustumCulled = false;
  });
  const camera = new OrthographicCamera(-100, 100, 100, -100, 0.1, 1000);
  camera.position.set(0, 100, 150);
  camera.lookAt(0, 25, 0);

  const target = gl.getRenderTarget();
  const scissor = gl.getScissor(new Vector4());
  const scissorTest = gl.getScissorTest();
  try {
    gl.setRenderTarget(null);
    gl.setScissor(0, 0, 1, 1);
    gl.setScissorTest(true);
    gl.render(warmup, camera);
  } finally {
    gl.setScissor(scissor);
    gl.setScissorTest(scissorTest);
    gl.setRenderTarget(target);
    objects.forEach(object => warmup.remove(object));
  }
}

// Everything an object is drawn with while it is integrated or disintegrated: its own materials
// solid and fading, and the wireframes it appears from and dissolves into. Without this the
// first fade and the first crash of a battle each compile a batch of shaders mid-game.
export function warmUpTransitions(gl: WebGLRenderer, scene: Scene, object: Object3D) {
  const solid = object.clone(true);
  const materials = new Set<Material>();
  solid.traverse(child => {
    if (child instanceof Mesh) {
      (Array.isArray(child.material) ? child.material : [child.material]).forEach(material => materials.add(material));
    }
  });
  // Uniform values do not matter here, only which shaders exist for which kind of mesh.
  const wireframes = [
    createWireframeCreateMaterial('#ffffff', 0, 1),
    createWireframeDestructMaterial('#ffffff', 0, 1),
  ].map(material => {
    const wireframe = object.clone(true);
    wireframe.traverse(child => {
      if (child instanceof Mesh) child.material = material;
    });
    return wireframe;
  });
  drawOnceToWarmUp(gl, scene, [solid, ...wireframes]);

  // The clone shares its materials with the object, so the fading variants compiled here are
  // the ones the object finds when its transition starts.
  const transparency = [...materials].map(material => [material, material.transparent] as const);
  try {
    transparency.forEach(([material]) => {
      material.transparent = true;
      material.needsUpdate = true;
    });
    drawOnceToWarmUp(gl, scene, [solid]);
  } finally {
    transparency.forEach(([material, transparent]) => {
      material.transparent = transparent;
      material.needsUpdate = true;
    });
  }
}
