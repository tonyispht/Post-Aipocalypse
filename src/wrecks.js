// The vehicles: one wrecked saloon repainted several ways, rusted and mossed, and a motorcycle. Both are built in
// code (src/models/vehicles-model.js); the dents and grime are drawn on a canvas.
import * as THREE from 'three';
import { buildCar, buildBike, carGrime } from './models/vehicles-model.js';
import { NOISE_GLSL } from './shared.js';

export const SCALE = 1.25; // the model is a little smaller than life
const PAINTS = ['#8e2a20', '#b88a22', '#1f6a6e', '#aeaca0', '#a04f1e', '#3d6130', '#26447c', '#6c7478', '#5e2646'];

export function makeWrecks(environment) {
  const near = buildCar(1), far = buildCar(0);
  const map = carGrime();

  const materials = PAINTS.map((paint) => {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82, metalness: 0.05, envMap: environment, side: THREE.DoubleSide });
    // centuries of sun and rain: paint drained of colour and dark
    const faded = new THREE.Color(paint), hsl = {};
    faded.getHSL(hsl);
    faded.setHSL(hsl.h, hsl.s * 0.4, hsl.l * 0.52);
    const colour = { value: faded };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uPaint = colour;
      shader.vertexShader = 'attribute float paint; attribute float glass; varying float vPaint, vGlass; varying vec3 vOn, vUp, vCar;\n' + shader.vertexShader
        .replace('#include <project_vertex>', `#include <project_vertex>
          vPaint = paint;
          vGlass = glass;
          vCar = position;
          vOn = position + modelMatrix[3].xyz * 0.37; // each car rusts in its own places
          vUp = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = 'uniform vec3 uPaint; varying float vPaint, vGlass; varying vec3 vOn, vUp, vCar;\n' + NOISE_GLSL + '\n' + shader.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float rust, moss, glass;
          {
            vec3 scan = diffuseColor.rgb; // vertex colour times the grime picture
            float lum = dot(scan, vec3(0.2126, 0.7152, 0.0722));
            glass = vGlass;
            float w = vPaint;
            vec3 painted = uPaint * clamp(pow(max(lum, 0.0) / 0.62, 1.6), 0.3, 1.2);
            diffuseColor.rgb = mix(scan * mix(1.0, 0.6, glass), painted, w);
            float n = noise2(vOn.xz * 3.1 + vOn.y * 2.3) * 0.65 + noise2(vOn.zy * 11.0 + vOn.x * 7.0) * 0.35;
            rust = smoothstep(0.52, 0.72, n) * (1.0 - glass);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.05, 0.012) * (0.45 + noise2(vOn.xz * 31.0 + vOn.y * 23.0)), rust * 0.9);
            moss = smoothstep(0.62, 0.8, noise2(vOn.xz * 2.2 + 5.0) * 0.7 + noise2(vOn.xz * 9.0) * 0.3 + (vUp.y - 0.7) * 0.35);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.085, 0.012) * (0.5 + noise2(vOn.xz * 40.0)), moss);
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.14, glass), 0.9, max(rust, moss));');
    };
    m.customProgramCacheKey = () => 'wreck';
    return m;
  });

  const bikeMap = carGrime();
  const bike = new THREE.MeshStandardMaterial({ map: bikeMap, vertexColors: true, roughness: 0.55, metalness: 0.6, envMap: environment });
  bike.color.setScalar(0.85); // weathered like the cars

  return {
    near, far, materials,
    bike: { near: buildBike(1), far: buildBike(0), material: bike },
    gleam(k) {
      materials.forEach((m) => { m.envMapIntensity = k * 0.55; });
      bike.envMapIntensity = k * 1.1;
    },
  };
}
