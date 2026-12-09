// PBR ground textures made in Material Maker (assets-src/*.ptex), shipped as KTX2 (Basis Universal).
// Loaded after the first frame; until then the island uses flat vertex colours.
// Each material has albedo (sRGB), ORM (R = AO, G = roughness) and a tangent-space normal map.
import * as THREE from "three";

export const MATERIALS = ["grass", "sand", "rock", "asphalt"];
export const GROUND_TILE = 9; // metres per texture repeat on the terrain

export async function loadGround(renderer, base = "./textures/") {
  const { KTX2Loader } = await import("three/addons/loaders/KTX2Loader.js");
  // No setTranscoderPath: three r187 points KTX2Loader at its own Basis transcoder and Vite bundles it.
  const loader = new KTX2Loader().detectSupport(renderer);
  const entries = await Promise.all(
    MATERIALS.flatMap((m) => ["albedo", "orm", "normal"].map(async (k) => {
      const t = await loader.loadAsync(`${base}${m}_${k}.ktx2`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      return [`${m}_${k}`, t];
    })),
  );
  loader.dispose();
  return Object.fromEntries(entries);
}

const repeatAll = (textures, x, y = x) => textures.map((t) => {
  const c = t.clone();
  c.repeat.set(x, y);
  c.needsUpdate = true;
  return c;
});

// Grass on the hills, sand by the water, rock on steep slopes: blended per pixel by height and slope,
// the same rule the flat vertex colours use.
export function texturedTerrain(material, tex, size) {
  const r = size / GROUND_TILE;
  const [grassA, grassO, grassN, sandA, sandO, sandN, rockA, rockO, rockN] = repeatAll(
    ["grass", "sand", "rock"].flatMap((m) => [tex[`${m}_albedo`], tex[`${m}_orm`], tex[`${m}_normal`]]), r,
  );
  Object.assign(material, { map: grassA, normalMap: grassN, roughnessMap: grassO, aoMap: grassO, roughness: 1, metalness: 0, aoMapIntensity: 0.8 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { sandMap: { value: sandA }, sandOrm: { value: sandO }, sandNormal: { value: sandN }, rockMap: { value: rockA }, rockOrm: { value: rockO }, rockNormal: { value: rockN } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vGroundY; varying float vGroundSlope;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGroundY = position.y; vGroundSlope = 1.0 - normal.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D sandMap; uniform sampler2D sandOrm; uniform sampler2D sandNormal;
        uniform sampler2D rockMap; uniform sampler2D rockOrm; uniform sampler2D rockNormal;
        varying float vGroundY; varying float vGroundSlope;
        vec3 groundWeights() {
          float sand = 1.0 - smoothstep(0.6, 2.2, vGroundY);
          float rock = smoothstep(0.12, 0.3, vGroundSlope);
          vec3 w = vec3((1.0 - sand) * (1.0 - rock), sand * (1.0 - rock), rock);
          return w / max(w.x + w.y + w.z, 1e-3);
        }`)
      // One ORM fetch per material feeds both roughness (G) and AO (R): every map shares the same UVs.
      .replace("#include <map_fragment>", `vec3 gw = groundWeights();
        diffuseColor *= texture2D(map, vMapUv) * gw.x + texture2D(sandMap, vMapUv) * gw.y + texture2D(rockMap, vMapUv) * gw.z;
        vec2 groundOrm = (texture2D(roughnessMap, vMapUv) * gw.x + texture2D(sandOrm, vMapUv) * gw.y + texture2D(rockOrm, vMapUv) * gw.z).rg;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = roughness * groundOrm.g;`)
      .replace("#include <aomap_fragment>", `{
          float ao = groundOrm.r;
          float ambientOcclusion = (ao - 1.0) * aoMapIntensity + 1.0;
          reflectedLight.indirectDiffuse *= ambientOcclusion;
          #if defined( USE_ENVMAP ) && defined( STANDARD )
            reflectedLight.indirectSpecular *= ambientOcclusion;
          #endif
        }`)
      .replace("#include <normal_fragment_maps>", `vec3 mapN = (texture2D(normalMap, vNormalMapUv).xyz * gw.x + texture2D(sandNormal, vNormalMapUv).xyz * gw.y + texture2D(rockNormal, vNormalMapUv).xyz * gw.z) * 2.0 - 1.0;
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);`);
  };
  material.customProgramCacheKey = () => "terrain-blend";
  material.needsUpdate = true;
}

// Road ribbon: u runs across (0..1 over 11 m), v along the track (1 per 7 m).
export function texturedRoad(material, tex) {
  const [map, orm, normalMap] = repeatAll([tex.asphalt_albedo, tex.asphalt_orm, tex.asphalt_normal], 2, 1.3);
  Object.assign(material, { map, normalMap, roughnessMap: orm, aoMap: orm, roughness: 1, metalness: 0 });
  material.color.set(0xd9d2de);
  material.needsUpdate = true;
}

export function texturedRock(material, tex) {
  const [map, orm, normalMap] = repeatAll([tex.rock_albedo, tex.rock_orm, tex.rock_normal], 1);
  Object.assign(material, { map, normalMap, roughnessMap: orm, roughness: 1, metalness: 0 });
  material.needsUpdate = true;
}
