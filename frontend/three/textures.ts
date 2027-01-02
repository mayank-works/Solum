import * as THREE from "three";

// Seamless procedural textures, so there are no image files to download.
const SIZE = 128;
// wrapping value noise: a random grid, smoothly interpolated, at several scales
const grid = Array.from({ length: 64 * 64 }, () => Math.random());
const at = (x: number, y: number) => grid[(y & 63) * 64 + (x & 63)];
function noise(u: number, v: number, cells: number) {
  const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
  const s = (x - ix) ** 2 * (3 - 2 * (x - ix)), t = (y - iy) ** 2 * (3 - 2 * (y - iy));
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const wrap = (n: number) => n % cells;
  return mix(mix(at(wrap(ix), wrap(iy)), at(wrap(ix + 1), wrap(iy)), s),
    mix(at(wrap(ix), wrap(iy + 1)), at(wrap(ix + 1), wrap(iy + 1)), s), t);
}
const bump = (u: number, v: number) =>
  noise(u, v, 8) + noise(u, v, 16) * 0.5 + noise(u, v, 32) * 0.25 - 0.875;

function texture(pixel: (u: number, v: number) => number[]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      image.data.set([...pixel(x / SIZE, y / SIZE), 255], (y * SIZE + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  const result = new THREE.CanvasTexture(canvas);
  result.wrapS = result.wrapT = THREE.RepeatWrapping;
  return result;
}

const grain = () => texture((u, v) => {
  const c = 235 + bump(u, v) * 25 + Math.random() * 10 - 5;
  return [c, c, c];
});

export const normalMap = () => texture((u, v) => {
  const e = 1 / SIZE;
  const dx = (bump(u + e, v) - bump(u - e, v)) * 3;
  const dy = (bump(u, v + e) - bump(u, v - e)) * 3;
  const length = Math.hypot(dx, dy, 1);
  return [128 - (dx / length) * 127, 128 + (dy / length) * 127, 128 + 127 / length];
});

export function surfaces() {
  const map = grain();
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: normalMap(), roughnessMap: grain() };
}