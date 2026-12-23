import * as THREE from '../../lib/three.min.js';
import { tile } from '../textures.js';

const cache = new Map();
let anisotropy = 4;
export const setAnisotropy = (v) => { anisotropy = Math.min(8, v); };

/** Материал по описанию отделки из каталога. UV граней заданы в метрах, поэтому масштаб текстуры везде одинаковый. */
export function finish(spec, { double = false } = {}) {
  const key = JSON.stringify([spec, double]);
  if (!cache.has(key)) {
    const m = new THREE.MeshStandardMaterial({
      roughness: spec.metal ? 0.55 : 0.85,
      metalness: spec.metal ? 0.15 : 0,
      side: double ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (spec.pattern === 'plain') m.color.set(spec.colors[0]);
    else {
      const t = tile(spec);
      const map = new THREE.CanvasTexture(t.canvas);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(1 / t.w, 1 / t.h);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = anisotropy;
      m.map = map;
    }
    cache.set(key, m);
  }
  return cache.get(key);
}

export function color(hex, { rough = 0.8, metal = 0, emissive = 0 } = {}) {
  const key = `${hex}|${rough}|${metal}|${emissive}`;
  if (!cache.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    if (emissive) {
      m.emissive.set(hex);
      m.emissiveIntensity = emissive;
    }
    cache.set(key, m);
  }
  return cache.get(key);
}

export function glass(hex = '#b9d3dd', opacity = 0.32) {
  const key = `glass|${hex}|${opacity}`;
  if (!cache.has(key)) {
    cache.set(key, new THREE.MeshStandardMaterial({
      color: hex, transparent: true, opacity, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false,
    }));
  }
  return cache.get(key);
}
