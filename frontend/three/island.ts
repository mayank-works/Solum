import * as THREE from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { normalMap, surfaces } from "./textures";
import type { WorldState } from "../src/types/world";

export type Pick = { tile?: [number, number]; npc?: number };

const LOCKED: Record<string, number[]> = { highlands: [13, 3, 19, 9], harbor: [13, 13, 19, 19] };
const GROUND: Record<string, [number, number]> = { // colour, height
  s: [0xd9c58c, 0.25], g: [0x6a9e4b, 0.45], f: [0x47803a, 0.45], a: [0x8a6236, 0.4],
  r: [0x8a8d92, 0.7], "=": [0xb39a73, 0.47], h: [0xb59a6a, 0.45],
};
const JOB: Record<string, number> = {
  Farmer: 0xf4c95d, Fisher: 0x5ec8e5, Lumberjack: 0xc98b55, Miner: 0xe4e7ec,
  Builder: 0xf28c52, Craftsman: 0xc792ea, Merchant: 0x7ee08a,
};

export function createIsland(host: HTMLElement, onPick: (pick: Pick) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0xcfd8dc, 40, 110);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(40, host.clientWidth / host.clientHeight, 0.5, 2000);
  camera.position.set(0, 24, 18);
  const controls = new MapControls(camera, renderer.domElement);
  controls.minDistance = 8;
  controls.maxDistance = 45;
  controls.enableDamping = true;

  const sky = new Sky();
  sky.scale.setScalar(1000);
  const ambient = new THREE.HemisphereLight(0xbcd4ff, 0x5a4a38, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4; // soft edges
  sun.shadow.bias = -0.001;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 100 });
  scene.add(sky, ambient, sun);

  // water: real reflections on High, a plain glossy surface on Low
  const sea = new THREE.PlaneGeometry(400, 400);
  const ripples = normalMap();
  const mirror = new Water(sea, {
    textureWidth: 512, textureHeight: 512, waterNormals: ripples,
    waterColor: 0x0a5566, distortionScale: 0.8, fog: true,
  });
  mirror.material.uniforms.size.value = 3;
  // the stock shader reflects 30% head-on, which washes the sea out; real water is about 2%
  mirror.material.fragmentShader = mirror.material.fragmentShader.replace("float rf0 = 0.3;", "float rf0 = 0.02;");
  const plain = new THREE.Mesh(sea, new THREE.MeshStandardMaterial({ color: 0x1d6d83, roughness: 0.25 }));
  for (const water of [mirror, plain]) {
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.1;
    scene.add(water);
  }
  plain.visible = false;

  const detail = surfaces();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  function material(color: number, glow = 0) {
    const key = `${color}:${glow}`;
    let found = materials.get(key);
    if (!found) {
      found = new THREE.MeshStandardMaterial({ color, ...detail,
        // foliage glows a little, a cheap stand-in for subsurface scattering
        emissive: color, emissiveIntensity: glow });
      materials.set(key, found);
    }
    return found;
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  const cone = new THREE.ConeGeometry(1, 1, 8);
  const roof = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4);
  const body = new THREE.CapsuleGeometry(0.1, 0.18, 4, 8);

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material,
    x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const land = new THREE.Group();
  const cursor = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }));
  cursor.scale.set(1, 0.05, 1);
  cursor.visible = false;
  scene.add(land, cursor);

  function rebuild(world: WorldState) {
    land.clear();
    world.tiles.forEach((row, y) => [...row].forEach((tile, x) => {
      if (!GROUND[tile]) return;
      const locked = Object.entries(LOCKED).some(([name, [x0, y0, x1, y1]]) =>
        !world.unlocked.includes(name) && x >= x0 && x < x1 && y >= y0 && y < y1);
      const shade = (color: number) =>
        locked ? new THREE.Color(color).multiplyScalar(0.45).getHex() : color;
      const [color, top] = GROUND[tile];
      const cx = x - 9.5, cz = y - 9.5;
      add(land, box, material(shade(color)), cx, top / 2, cz, 1, top, 1).userData.tile = [x, y];
      if (tile === "f") for (const [dx, dz] of [[-0.22, -0.18], [0.24, 0.02], [-0.05, 0.26]]) {
        add(land, cone, material(shade(0x2f6b33), 0.08), cx + dx, top + 0.35, cz + dz, 0.2, 0.7, 0.2);
      }
      if (tile === "r") add(land, cone, material(shade(0x777b83)), cx, top + 0.35, cz, 0.5, 0.7, 0.5);
      if (tile === "a") for (const dz of [-0.3, 0, 0.3]) {
        add(land, box, material(shade(0xe0b94a), 0.1), cx, top + 0.08, cz + dz, 0.85, 0.16, 0.12);
      }
      if (tile === "h") {
        add(land, box, material(shade(0xe3d3b3)), cx, top + 0.25, cz, 0.6, 0.5, 0.6);
        add(land, roof, material(shade(0xa4483a)), cx, top + 0.7, cz, 0.55, 0.4, 0.55);
        // bright window: this is what bloom picks up at night
        add(land, box, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) }),
          cx, top + 0.25, cz + 0.31, 0.14, 0.14, 0.02);
      }
    }));
  }

  const composer = new EffectComposer(renderer);
  const ao = new GTAOPass(scene, camera, host.clientWidth, host.clientHeight);
  const bloom = new UnrealBloomPass(new THREE.Vector2(host.clientWidth, host.clientHeight), 0.35, 0.4, 0.95);
  for (const pass of [new RenderPass(scene, camera), ao, bloom, new OutputPass()]) composer.addPass(pass);

  const people = new Map<number, THREE.Mesh>();
  let world: WorldState | null = null;
  let drawn = "";
  let high = true;

  function update(next: WorldState) {
    world = next;
    const key = next.tiles.join() + next.unlocked.join();
    if (key !== drawn) {
      drawn = key;
      rebuild(next);
    }
    for (const n of next.npcs) {
      if (!people.has(n.id)) {
        const mesh = add(scene, body, material(JOB[n.occupation] ?? 0xf5f1e8), n.x / 5 - 10, 0.7, n.y / 5 - 10);
        mesh.userData.npc = n.id;
        people.set(n.id, mesh);
      }
    }
    for (const [id, mesh] of people) {
      if (!next.npcs.some((n) => n.id === id)) {
        scene.remove(mesh);
        people.delete(id);
      }
    }
  }

  const ray = new THREE.Raycaster();
  const under = (e: PointerEvent): Pick => {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const hit = ray.intersectObjects([...people.values(), ...land.children, plain], false)[0];
    if (!hit) return {};
    if (hit.object.userData.npc) return { npc: hit.object.userData.npc };
    return { tile: [Math.floor(hit.point.x + 10), Math.floor(hit.point.z + 10)] };
  };
  let down = [0, 0];
  renderer.domElement.onpointerdown = (e) => (down = [e.clientX, e.clientY]);
  renderer.domElement.onpointerup = (e) => {
    if (e.button === 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(under(e));
  };
  renderer.domElement.onpointermove = (e) => {
    const { tile } = under(e);
    cursor.visible = !!tile;
    if (tile) cursor.position.set(tile[0] - 9.5, 0.75, tile[1] - 9.5);
  };

  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  resize.observe(host);

  const direction = new THREE.Vector3();
  const orange = new THREE.Color(0xff8a3d), white = new THREE.Color(0xfff4e0);
  renderer.setAnimationLoop((time) => {
    // far away looks down from above, close up tilts towards the horizon
    const zoom = (controls.getDistance() - 8) / 37;
    controls.minPolarAngle = controls.maxPolarAngle = 1.2 - Math.min(1, Math.max(0, zoom)) * 1.1;
    controls.update();

    if (world) {
      const hour = world.hour + world.minute / 60;
      const height = Math.sin((Math.PI * (hour - 5.5)) / 14); // sunrise 5:30, sunset 19:30
      const day = Math.min(1, Math.max(0, height * 4));
      const golden = 1 - Math.min(1, Math.max(0, height * 1.6));
      direction.set(Math.cos((Math.PI * (hour - 5.5)) / 14), Math.max(0.15, height), 0.45).normalize();
      sun.position.copy(direction).multiplyScalar(40);
      sun.color.copy(white).lerp(orange, golden);
      sun.intensity = 0.3 + day * 3;
      ambient.intensity = 0.6 + day * 1.2;
      renderer.toneMappingExposure = 0.45 + day * 0.25;
      const uniforms = sky.material.uniforms;
      uniforms.sunPosition.value.set(direction.x, height, direction.z);
      uniforms.turbidity.value = 2;
      uniforms.rayleigh.value = 1.5 + golden;
      mirror.material.uniforms.sunDirection.value.copy(direction);
      mirror.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar(day);
      fog.color.set(0x101a33).lerp(new THREE.Color(0xcfdbe2).lerp(orange, golden * 0.5), day);
      const murky = world.weather !== "clear";
      fog.near = murky ? 15 : 40;
      fog.far = murky ? 60 : 110;

      for (const n of world.npcs) {
        const mesh = people.get(n.id)!;
        mesh.position.x += (n.x / 5 - 10 - mesh.position.x) * 0.08;
        mesh.position.z += (n.y / 5 - 10 - mesh.position.z) * 0.08;
        const tile = world.tiles[Math.floor(mesh.position.z + 10)]?.[Math.floor(mesh.position.x + 10)];
        mesh.position.y = (GROUND[tile ?? "g"]?.[1] ?? 0.2) + 0.19;
      }
    }
    mirror.material.uniforms.time.value = time / 2000;
    if (high) composer.render();
    else renderer.render(scene, camera);
  });

  return {
    update,
    setQuality(value: boolean) {
      high = value;
      mirror.visible = value;
      plain.visible = !value;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      controls.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}