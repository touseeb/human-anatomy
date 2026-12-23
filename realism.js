import * as THREE from 'three';

/**
 * Procedural realism for tissue materials (no textures to download). All patterns live in WORLD space (1 unit = 1 cm), so detail has a
 * real size and does not stretch with a mesh's UVs or scale, and fades out with camera distance (no shimmer when zoomed out).
 *   fibre(mat, mesh)  skeletal muscle: parallel fibre bundles along the muscle's long axis (bump + colour streaks), pale tendon at both ends
 *   grain(mat, o)     any tissue or bone: soft 3-octave surface bump and mottled colour; o.pattern + o.second draw the organ's own surface in a second colour
 *   LOOK              colours, gloss and pattern of the real organs: tissue(LOOK.liver.color, LOOK.liver)
 *   tissue(color, o)  wet organ material: MeshPhysicalMaterial with a clear coat (glossy surface, matte bump underneath) + grain
 * Bump perturbs the base normal only, so the clear coat stays smooth: that is what gives organs their wet look.
 */
const GLSL = /* glsl */ `
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// Surface patterns, 0..1 = share of the second colour. uSize = features per cm. `vOcc` = baked groove shading (load-bp3d.js)
const CELL = `vec3 h33(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6)))) * 43758.5453); }
float edge(vec3 x){ vec3 i = floor(x - 0.5), f = x - i; float a = 9.0, b = 9.0; // distance to the wall between the two nearest cells
  for (int k = 0; k < 8; k++) { vec3 g = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), r = g + 0.5 + (h33(i + g) - 0.5) * 0.85 - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a); }
`;
const VEIN = `float ridge(vec3 p){ p += 0.55 * vec3(vn(p * 1.4), vn(p * 1.4 + 5.0), vn(p * 1.4 + 11.0)); return 1.0 - abs(2.0 * vn(p) - 1.0); }
`;
const PATTERN = {
  lobule: [CELL, 'pat = (1.0 - smoothstep(0.03, 0.26, edge(vWP * uSize))) * 0.75;'], // liver, pancreas, fat, lung surface
  vessels: [VEIN, 'pat = max(smoothstep(0.88, 0.975, ridge(vWP * uSize)) * 0.8, smoothstep(0.91, 0.985, ridge(vWP * uSize * 2.4 + 4.0)) * 0.5);'], // small surface vessels
  heart: ['', 'pat = smoothstep(0.42, 0.72, vn(vWP * 0.55) * 0.45 + vn(vWP * 1.7) * 0.15 + vOcc * 0.85) * smoothstep(0.0, 0.3, dot(normalize(cross(dFdx(vWP), dFdy(vWP)) + 1e-12), normalize(vWP + vec3(0.0, 1.0, 0.0))));'], // fat lying in the grooves of the outer surface, none on the walls of the chambers
  groove: ['', 'pat = smoothstep(0.08, 0.6, vOcc);'], // brain
  pits: ['', 'pat = smoothstep(0.66, 0.86, vn(vWP * uSize)) * 0.6;'], // bone
};
const VERT_PARS = 'varying vec3 vWP;\n';
const VERT_SET = '\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;';

function patch(mat, key, fragPars, heightFn, colourFn, uniforms, pattern = '') {
  const decl = Object.keys(uniforms).map(k => `uniform ${uniforms[k].t} ${k};`).join('\n');
  for (const u of Object.values(uniforms)) delete u.t; // type tag is only for the declaration
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + VERT_SET);
    shader.fragmentShader = 'varying vec3 vWP;\n' + decl + '\n' + GLSL + fragPars + '\n' + shader.fragmentShader
      // the cut comes last: dFdx/dFdy beside an already discarded pixel are garbage (black dots along every cut edge)
      .replace('#include <clipping_planes_fragment>', '').replace('#include <opaque_fragment>', '#include <clipping_planes_fragment>\n#include <opaque_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>\n  float dFade = 1.0 - smoothstep(60.0, 170.0, length(vViewPosition));\n  if (dFade > 0.003) { ${colourFn} }
  ${pattern}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  if (dFade > 0.003) roughnessFactor = clamp(roughnessFactor + (vn(vWP * 2.1 + 17.0) - 0.5) * 0.24 * dFade, 0.08, 1.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float fr = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += uSSS * diffuseColor.rgb * vec3(1.0, 0.5, 0.4) * fr * fr; }`) // fake subsurface: light bleeding through thin edges, visible at any distance
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (dFade > 0.003) { vec3 g = ${heightFn};
    vec3 gv = (viewMatrix * vec4(g, 0.0)).xyz;
    normal = normalize(normal - uBump * dFade * (gv - dot(gv, normal) * normal)); }${pattern && `
  { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; // the pattern lies a little deeper
    normal = normalize((abs(det) + 1e-12) * normal + sign(det) * 0.012 * (dFdx(pat) * r1 + dFdy(pat) * r2)); }`}`);
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}
const U = (t, value) => ({ t, value });

// gradient of a scalar field by central differences (4 samples)
// slope from four samples at the corners of a tetrahedron
const grad = f => '(' + ['1,-1,-1', '-1,-1,1', '-1,1,-1', '1,1,1'].map(k => `vec3(${k}) * ${f}(vWP + vec3(${k}) * 0.04)`).join(' + ') + ') / 0.16';

/** soft mottled surface for organs and bone. bump: 0.2–0.6, scale: features per cm (≈1.5 organs, ≈3 bone) */
export function grain(mat, { bump = 0.35, scale = 1.6, mottle = 0.12, sss = 0.2, pattern, second = 0, size = 1 } = {}) {
  const u = { uSSS: U('float', sss), uBump: U('float', bump), uScale: U('float', scale), uMottle: U('float', mottle) };
  const [pars, draw] = PATTERN[pattern] ?? ['', ''];
  if (draw) Object.assign(u, { uSecond: U('vec3', new THREE.Color(second)), uSize: U('float', size) });
  patch(mat, `grain-${pattern}`, pars + `float gH(vec3 p){ p *= uScale; return vn(p) * 0.6 + vn(p * 2.7 + 7.0) * 0.28 + vn(p * 6.5 + 3.0) * 0.12; }`, grad('gH') + ' * 0.35',
    'diffuseColor.rgb *= 1.0 + uMottle * dFade * (vn(vWP * uScale * 0.45) * 2.0 - 1.0);', u,
    // a pattern finer than the screen can show fades out instead of shimmering
    draw && `float pat = 0.0; { ${draw} pat *= 1.0 - smoothstep(0.3, 0.9, length(fwidth(vWP)) * uSize); diffuseColor.rgb = mix(diffuseColor.rgb, uSecond, pat); }`);
  return mat;
}

const look = (color, second, roughness, clearcoat, pattern, size, o) => ({ color, second, roughness, clearcoat, pattern, size, ...o });
export const LOOK = {
  liver: look(0x7a3428, 0x5c241c, 0.38, 0.55, 'lobule', 6),
  kidney: look(0x8a3a30, 0x6e2a24, 0.35, 0.55, 'vessels', 1.1),
  heart: look(0x8e3a34, 0xe3c27a, 0.42, 0.5, 'heart'),
  bowel: look(0xd3a08f, 0xb8746a, 0.4, 0.6, 'vessels', 1.2),
  lung: look(0xd9a09a, 0x8b7f86, 0.55, 0.3, 'lobule', 0.75),
  spleen: look(0x5e2a35, 0x4a1f2b, 0.4, 0.5, 'lobule', 1.2),
  pancreas: look(0xd9b07c, 0xc29562, 0.55, 0.3, 'lobule', 2.5),
  brain: look(0xd8b7a6, 0xb98a80, 0.45, 0.55, 'groove'),
  fat: look(0xe6c56f, 0xd4ad55, 0.5, 0.4, 'lobule', 2),
  bone: look(0xe3d8c0, 0xcbb893, 0.7, 0, 'pits', 14),
};

/** wet organ material: clear coat on top, grain below */
export function tissue(color, o = {}) {
  const { bump = 0.3, scale = 1.5, mottle = 0.1, sss = 0.3, pattern, second, size, color: _, ...rest } = o; // `o` may be a whole LOOK entry
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28, transparent: true, ...rest });
  return grain(m, { bump, scale, mottle, sss, pattern, second, size });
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
