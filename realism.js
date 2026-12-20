import * as THREE from 'three';

/**
 * Procedural realism for tissue materials (no textures to download). All patterns live in WORLD space (1 unit = 1 cm), so detail has a
 * real size and does not stretch with a mesh's UVs or scale, and fades out with camera distance (no shimmer when zoomed out).
 *   fibre(mat, mesh)  skeletal muscle: parallel fibre bundles along the muscle's long axis (bump + colour streaks), pale tendon at both ends
 *   grain(mat, o)     any tissue or bone: soft 3-octave surface bump and mottled colour
 *   tissue(color, o)  wet organ material: MeshPhysicalMaterial with a clear coat (glossy surface, matte bump underneath) + grain
 * Bump perturbs the base normal only, so the clear coat stays smooth: that is what gives organs their wet look.
 */
const GLSL = /* glsl */ `
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const VERT_PARS = 'varying vec3 vWP;\n';
const VERT_SET = '\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;';

function patch(mat, key, fragPars, heightFn, colourFn, uniforms) {
  const decl = Object.keys(uniforms).map(k => `uniform ${uniforms[k].t} ${k};`).join('\n');
  for (const u of Object.values(uniforms)) delete u.t; // type tag is only for the declaration
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + VERT_SET);
    shader.fragmentShader = 'varying vec3 vWP;\n' + decl + '\n' + GLSL + fragPars + '\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n  float dFade = 1.0 - smoothstep(60.0, 170.0, length(vViewPosition));\n  if (dFade > 0.003) { ${colourFn} }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float fr = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += uSSS * diffuseColor.rgb * vec3(1.0, 0.5, 0.4) * fr * fr; }`) // fake subsurface: light bleeding through thin edges, visible at any distance
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (dFade > 0.003) { vec3 g = ${heightFn};
    vec3 gv = (viewMatrix * vec4(g, 0.0)).xyz;
    normal = normalize(normal - uBump * dFade * (gv - dot(gv, normal) * normal)); }`);
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}
const U = (t, value) => ({ t, value });

// gradient of a scalar field by central differences (4 samples)
const grad = f => `vec3(${f}(vWP + vec3(0.04,0,0)) - ${f}(vWP - vec3(0.04,0,0)), ${f}(vWP + vec3(0,0.04,0)) - ${f}(vWP - vec3(0,0.04,0)), ${f}(vWP + vec3(0,0,0.04)) - ${f}(vWP - vec3(0,0,0.04))) / 0.08`;

/** soft mottled surface for organs and bone. bump: 0.2–0.6, scale: features per cm (≈1.5 organs, ≈3 bone) */
export function grain(mat, { bump = 0.35, scale = 1.6, mottle = 0.12, sss = 0.2 } = {}) {
  const u = { uSSS: U('float', sss), uBump: U('float', bump), uScale: U('float', scale), uMottle: U('float', mottle) };
  patch(mat, `grain`, `float gH(vec3 p){ p *= uScale; return vn(p) * 0.6 + vn(p * 2.7 + 7.0) * 0.28 + vn(p * 6.5 + 3.0) * 0.12; }`, grad('gH') + ' * 0.35',
    'diffuseColor.rgb *= 1.0 + uMottle * dFade * (vn(vWP * uScale * 0.45) * 2.0 - 1.0);', u);
  return mat;
}

/** wet organ material: clear coat on top, grain below */
export function tissue(color, o = {}) {
  const { bump = 0.3, scale = 1.5, mottle = 0.1, sss = 0.3, ...rest } = o;
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28, transparent: true, ...rest });
  return grain(m, { bump, scale, mottle, sss });
}

// long axis, centre and half-length of a mesh in world space (principal axis of a vertex sample)
function axisOf(mesh) {
  mesh.updateWorldMatrix(true, false);
  const a = mesh.geometry.attributes.position, step = Math.max(1, Math.floor(a.count / 300)), vs = [], c = new THREE.Vector3();
  for (let i = 0; i < a.count; i += step) vs.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld));
  vs.forEach(p => c.add(p)); c.divideScalar(vs.length);
  let ax = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 8; k++) { const s = new THREE.Vector3(); for (const p of vs) { const d = p.clone().sub(c); s.addScaledVector(d, d.dot(ax)); } if (s.lengthSq() < 1e-12) break; ax = s.normalize(); }
  let lo = 1e9, hi = -1e9; for (const p of vs) { const t = p.clone().sub(c).dot(ax); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  return { ax, c: c.add(ax.clone().multiplyScalar((lo + hi) / 2)), half: Math.max((hi - lo) / 2, 0.5) };
}

/** skeletal muscle: fibre bundles along the mesh's long axis + tendon ends. Call once per mesh material. */
export function fibre(mat, mesh, { bump = 0.5, tendon = 0xe8dcc6, sss = 0.35 } = {}) {
  const { ax, c, half } = axisOf(mesh), e1 = new THREE.Vector3(1, 0, 0).cross(ax).lengthSq() > 0.05 ? new THREE.Vector3(1, 0, 0).cross(ax).normalize() : new THREE.Vector3(0, 0, 1).cross(ax).normalize(), e2 = ax.clone().cross(e1);
  const u = { uSSS: U('float', sss), uBump: U('float', bump), uAx: U('vec3', ax), uC: U('vec3', c), uE1: U('vec3', e1), uE2: U('vec3', e2), uHalf: U('float', half), uTendon: U('vec3', new THREE.Color(tendon)) };
  patch(mat, 'fibre', `
    float fH(vec3 p){ vec3 d = p - uC; float s = dot(d, uAx); vec3 q = vec3(dot(d, uE1) * 5.0, dot(d, uE2) * 5.0, s * 0.10);
      return vn(q) * 0.55 + vn(q * 2.3 + 5.0) * 0.3 + vn(vec3(q.xy * 5.5, q.z * 0.6) + 9.0) * 0.15; }
    float tendonAmt(vec3 p){ float t = abs(dot(p - uC, uAx)) / uHalf; return smoothstep(0.80, 0.97, t); }`,
    grad('fH') + ' * 0.3',
    `{ vec3 d = vWP - uC; float f = vn(vec3(dot(d, uE1) * 3.2, dot(d, uE2) * 3.2, dot(d, uAx) * 0.07)); float t = tendonAmt(vWP);
      diffuseColor.rgb *= mix(1.0, 0.78 + 0.5 * f, dFade);
      diffuseColor.rgb = mix(diffuseColor.rgb, uTendon * (0.9 + 0.1 * f), t * 0.85); }`, u);
  return mat;
}
