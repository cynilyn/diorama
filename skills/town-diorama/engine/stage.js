import {
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  PCFSoftShadowMap,
  Scene,
  WebGLRenderer,
} from "three";
import { shadowOffset } from "./quality.js";

/**
 * Renderer, camera and lights for the regional map, without a local model. The environment sets the colours of the lights.
 */
export function createStage(canvas, quality) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: quality.antialias,
    powerPreference: quality.power,
  });
  const { shadowMap } = renderer;
  shadowMap.enabled = true;
  shadowMap.type = PCFSoftShadowMap;
  shadowMap.autoUpdate = false;
  const scene = new Scene();
  const camera = new OrthographicCamera(-20, 20, 13, -13, 0.1, 150);
  const sky = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(-18, 22, 13);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -64,
    right: 64,
    top: 64,
    bottom: -64,
    near: -90,
    far: 170,
  });
  const offset = shadowOffset(quality);
  sun.shadow.mapSize.setScalar(quality.shadows);
  sun.shadow.bias = -0.0002 * offset;
  sun.shadow.normalBias = 0.03 * offset;
  const fill = new DirectionalLight();
  fill.position.set(15, 12, -20);
  scene.add(sky, sun, sun.target, fill);
  const refresh = () => {
    shadowMap.needsUpdate = true;
  };
  return {
    scene,
    camera,
    renderer,
    sky,
    sun,
    fill,
    update() {},
    settle() {},
    setNight: refresh,
    setRegion: refresh,
  };
}
