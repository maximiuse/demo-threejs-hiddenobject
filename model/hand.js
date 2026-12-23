// Shared hand layout. Local frame: origin at the wrist, -Y fingers, +X back of the hand, +Z thumb side.
import * as THREE from 'three';
export const FINGERS = [ // root position, phalange lengths, radii, curl per joint (degrees), spread
  { id: 'index', ru: 'Указательный палец', en: 'Index Finger', root: [0.06, -1.5, 0.5], len: [0.66, 0.42, 0.34], r: [0.155, 0.135, 0.118], curl: [16, 26, 16], spread: 5 },
  { id: 'middle', ru: 'Средний палец', en: 'Middle Finger', root: [0.1, -1.58, 0.16], len: [0.72, 0.46, 0.36], r: [0.16, 0.14, 0.12], curl: [22, 30, 18], spread: 1 },
  { id: 'ring', ru: 'Безымянный палец', en: 'Ring Finger', root: [0.07, -1.52, -0.18], len: [0.67, 0.43, 0.35], r: [0.152, 0.134, 0.115], curl: [28, 34, 20], spread: -3 },
  { id: 'pinky', ru: 'Мизинец', en: 'Little Finger', root: [0.0, -1.38, -0.49], len: [0.52, 0.33, 0.3], r: [0.135, 0.118, 0.102], curl: [32, 34, 22], spread: -8 },
  { id: 'thumb', ru: 'Большой палец', en: 'Thumb', root: [-0.2, -0.5, 0.46], len: [0.56, 0.5, 0.4], r: [0.21, 0.165, 0.14], curl: [0, 14, 16], thumb: true },
];
const rad = Math.PI / 180, V = (a) => new THREE.Vector3(...a);
/** Local quaternion of each joint, then world positions (hand frame) of the joint chain. */
export function chainOf(f) {
  const q0 = f.thumb ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-38 * rad, 0, -14 * rad, 'XYZ')).multiply(new THREE.Quaternion().setFromAxisAngle(V([0, 1, 0]), 40 * rad)) : new THREE.Quaternion().setFromEuler(new THREE.Euler(-f.spread * rad, 0, -f.curl[0] * rad, 'XYZ'));
  const quats = [q0, ...[1, 2].map((i) => new THREE.Quaternion().setFromAxisAngle(V([0, 0, 1]), -f.curl[i] * rad))];
  const pts = [V(f.root)], frames = []; const q = new THREE.Quaternion();
  quats.forEach((r, i) => { q.multiply(r); frames.push(q.clone()); pts.push(pts[i].clone().add(V([0, -f.len[i], 0]).applyQuaternion(q))); });
  return { quats, pts: pts.map((p) => p.toArray()), frames };
}
