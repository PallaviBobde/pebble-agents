import * as THREE from "three";

/**
 * Short, soft fur. The same surface is drawn several times, each copy a little
 * further out and with more gaps, so what is left reads as strands.
 */
export function furry(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, layers: number, length = 0.03) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 1 });
  material.customProgramCacheKey = () => `fur${layers}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.furLength = { value: length };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float furLength;\nvarying float vLayer;\nvarying vec3 vRoot;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vLayer = float(gl_InstanceID) / float(${layers});
        vRoot = position;
        transformed += normal * vLayer * furLength;
        transformed.y -= vLayer * vLayer * furLength * 0.7;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLayer;\nvarying vec3 vRoot;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 strand = vRoot * 85.0;
        float tall = fract(sin(dot(floor(strand), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        if (vLayer > 0.0 && (tall < vLayer || length(fract(strand) - 0.5) > 0.78 - 0.5 * vLayer)) discard;
        diffuseColor.rgb *= mix(0.72, 1.1, vLayer) * (0.93 + 0.14 * tall);`,
      );
  };
  const mesh = new THREE.InstancedMesh(geometry, material, layers);
  const still = new THREE.Matrix4();
  for (let i = 0; i < layers; i++) mesh.setMatrixAt(i, still);
  mesh.castShadow = true;
  // One layer is plenty for a shadow.
  mesh.onBeforeShadow = () => void (mesh.count = 1);
  mesh.onAfterShadow = () => void (mesh.count = layers);
  return mesh;
}
