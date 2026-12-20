import * as THREE from 'three';
import { buildTaperedTube } from './geom-helpers.js';

// Enlarged transverse schematic. Dorsal is up, ventral is down.
export function createSpinalSection(center) {
  const group = new THREE.Group(), meshes = [], anchors = {}, notes = [];
  group.position.copy(center);
  const add = (id, geo, color, pos = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color, roughness: 0.55, side: THREE.DoubleSide,
    }));
    mesh.position.set(...pos); mesh.userData.id = id;
    group.add(mesh); meshes.push(mesh); return mesh;
  };
  const at = (id, p) => anchors[id] = [{ pos: new THREE.Vector3(...p).add(center), left: p[0] < 0, levels: [3] }];
  const extrude = shape => new THREE.ExtrudeGeometry(shape, {
    depth: 0.7, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 32,
  });
  const outline = new THREE.Shape();
  outline.absellipse(0, 0, 2.8, 2.35, 0, Math.PI * 2);
  add('cord-white-matter', extrude(outline), 0xe9d9bb);
  const grey = new THREE.Shape();
  grey.moveTo(0, 0.45);
  grey.bezierCurveTo(-0.5, 0.5, -0.7, 1.65, -1.25, 1.85);
  grey.bezierCurveTo(-1.2, 0.8, -0.85, 0.4, -0.78, 0.1);
  grey.bezierCurveTo(-1.8, -0.65, -1.6, -1.55, -0.95, -1.45);
  grey.bezierCurveTo(-0.4, -1.25, -0.55, -0.4, 0, -0.38);
  grey.bezierCurveTo(0.55, -0.4, 0.4, -1.25, 0.95, -1.45);
  grey.bezierCurveTo(1.6, -1.55, 1.8, -0.65, 0.78, 0.1);
  grey.bezierCurveTo(0.85, 0.4, 1.2, 0.8, 1.25, 1.85);
  grey.bezierCurveTo(0.7, 1.65, 0.5, 0.5, 0, 0.45);
  add('cord-grey-matter', extrude(grey), 0x9a6454, [0, 0, 0.72]);
  add('cord-central-canal', new THREE.SphereGeometry(0.18, 18, 12), 0x69b9d3, [0, 0.02, 1.55]);
  const root = (id, pts, color) => add(id, buildTaperedTube(pts, () => 0.15, 28, 10), color);
  for (const s of [-1, 1]) {
    root('cord-dorsal-root', [[s * 1.7, 1.25, 0.3], [s * 3.0, 1.5, 0.3], [s * 4.1, 0.65, 0.3]], 0xd5a343);
    root('cord-ventral-root', [[s * 1.8, -1.3, 0.3], [s * 3.0, -1.25, 0.3], [s * 4.5, 0.35, 0.3]], 0xd5a343);
    add('cord-dorsal-ganglion', new THREE.SphereGeometry(1, 24, 16).scale(0.65, 0.32, 0.32), 0xd19a4b, [s * 3.65, 0.95, 0.3]);
  }
  at('cord-white-matter', [-2.4, 0.5, 1]); at('cord-grey-matter', [-1, -0.9, 1.5]);
  at('cord-central-canal', [0, 0, 1.8]); at('cord-dorsal-root', [3.1, 1.8, 0.5]);
  at('cord-ventral-root', [3.1, -1.4, 0.5]); at('cord-dorsal-ganglion', [3.8, 1.1, 0.7]);
  notes.push({ text: 'Spinal cord · transverse section · schematic ×5', pos: center.clone().add(new THREE.Vector3(0, 3.4, 0)), levels: [3] });
  return { group, meshes, anchors, notes };
}
