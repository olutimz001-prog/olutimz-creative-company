import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/*
 * A 3D camera hanging from its strap. Everything is built here from simple
 * shapes, so there is no model file to download or license.
 * In the model's own space: x is width, y is up, and the lens points along z.
 */

const REST_ANGLE = -0.75; // which side faces the visitor when it hangs still

type Canvas2D = CanvasRenderingContext2D;

function texture(w: number, h: number, draw: (c: Canvas2D) => void, colour = true) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const t = new THREE.CanvasTexture(canvas);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function grain(size: number, dots: number, radius: number, repeat: number) {
  const t = texture(size, size, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < dots; i++) {
      c.fillStyle = Math.random() > 0.5 ? "rgb(255 255 255 / 0.35)" : "rgb(0 0 0 / 0.35)";
      c.beginPath();
      c.arc(Math.random() * size, Math.random() * size, radius * (0.5 + Math.random()), 0, 7);
      c.fill();
    }
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

function buildCamera() {
  const model = new THREE.Group();
  const fine = grain(256, 5000, 1, 2);
  const leather = grain(256, 900, 4, 2.5);
  const shell = new THREE.MeshStandardMaterial({ color: 0x0f1011, roughness: 0.5, metalness: 0.35, bumpMap: fine, bumpScale: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.8, bumpMap: leather, bumpScale: 2.5 });
  const barrel = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.42, metalness: 0.45 });
  const ridge = new THREE.MeshStandardMaterial({ color: 0x1f2022, roughness: 0.6, metalness: 0.2 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xc9cbce, roughness: 0.22, metalness: 1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x5b5e62, roughness: 0.35, metalness: 1 });
  const black = new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.7 });
  const gloss = new THREE.MeshPhysicalMaterial({ color: 0x07080a, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = model) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 5, r);
  /** Many small bars around a circle: grip ribs and dial edges. The axis is y. */
  const ribs = (parent: THREE.Object3D, count: number, radius: number, length: number, y: number, width: number, material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(width, length, 0.035), material, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      o.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius);
      o.rotation.y = a;
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    parent.add(mesh);
  };

  // Body: one outline with sloping shoulders and the viewfinder hump
  const s = new THREE.Shape();
  s.moveTo(-1.2, -0.82);
  s.lineTo(1.18, -0.82);
  s.quadraticCurveTo(1.32, -0.82, 1.32, -0.68);
  s.lineTo(1.32, 0.42);
  s.quadraticCurveTo(1.32, 0.58, 1.16, 0.59);
  s.lineTo(0.66, 0.62);
  s.lineTo(0.42, 0.94);
  s.quadraticCurveTo(0.38, 1, 0.28, 1);
  s.lineTo(-0.16, 1);
  s.quadraticCurveTo(-0.26, 1, -0.3, 0.94);
  s.lineTo(-0.5, 0.64);
  s.lineTo(-1.2, 0.6);
  s.quadraticCurveTo(-1.34, 0.58, -1.34, 0.44);
  s.lineTo(-1.34, -0.68);
  s.quadraticCurveTo(-1.34, -0.82, -1.2, -0.82);
  const body = new THREE.ExtrudeGeometry(s, { depth: 0.52, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.07, bevelSegments: 5, curveSegments: 10 });
  add(body, shell, 0, 0, -0.26);
  add(box(2.72, 0.98, 0.7, 0.08), rubber, -0.01, -0.2, 0); // wrap-around leather
  add(box(0.62, 1.42, 0.8, 0.26), rubber, -1.1, -0.1, 0.36); // hand grip
  add(box(0.56, 0.2, 0.62, 0.09), shell, -1.1, 0.58, 0.32);
  add(box(0.42, 0.62, 0.2, 0.08), rubber, -1.02, 0.02, -0.36); // thumb rest

  // Lens, built along y and then turned to face forward
  const lens = new THREE.Group();
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0.12, -0.06, 0.3);
  model.add(lens);
  const profile = (points: [number, number][], material: THREE.Material) =>
    add(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 96), material, 0, 0, 0, lens);
  profile([[0.74, 0], [0.76, 0.03], [0.76, 0.1], [0.72, 0.13]], silver);
  profile([[0.71, 0.1], [0.71, 0.2], [0.68, 0.24], [0.68, 0.56], [0.7, 0.58], [0.7, 1.12], [0.67, 1.14]], barrel);
  ribs(lens, 84, 0.705, 0.48, 0.86, 0.03, ridge);
  profile([[0.68, 1.13], [0.705, 1.14], [0.705, 1.165], [0.68, 1.175]], silver);
  profile([[0.68, 1.17], [0.7, 1.19], [0.7, 1.42], [0.74, 1.46], [0.76, 1.48], [0.76, 1.68], [0.74, 1.7], [0.69, 1.7], [0.67, 1.66], [0.62, 1.5], [0.52, 1.46]], barrel);
  ribs(lens, 120, 0.7, 0.18, 1.3, 0.018, ridge);
  profile([[0.53, 1.47], [0.52, 1.485], [0.49, 1.485]], steel);
  const markings = texture(2048, 128, (c) => {
    c.fillStyle = "#18191b";
    c.fillRect(0, 0, 2048, 128);
    c.fillStyle = "#e9e6dd";
    c.textAlign = "center";
    c.font = "600 62px Arial, sans-serif";
    for (let set = 0; set < 2; set++) ["24", "35", "50", "70", "85", "105"].forEach((t, i) => {
      const x = 90 + set * 1024 + i * 150;
      c.fillText(t, x, 74);
      c.fillRect(x - 3, 92, 6, 30);
    });
  });
  add(new THREE.CylinderGeometry(0.684, 0.684, 0.17, 96, 1, true), new THREE.MeshStandardMaterial({ map: markings, roughness: 0.45, metalness: 0.3 }), 0, 0.46, 0, lens);
  // Glass: a dark tunnel with coated elements at different depths
  const coated = (tint: number, opacity: number) =>
    new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.03, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.7, transparent: opacity < 1, opacity });
  const dome = (radius: number, y: number, bulge: number, material: THREE.Material) => {
    const m = add(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), material, 0, y, 0, lens);
    m.scale.set(radius, bulge, radius);
  };
  add(new THREE.CylinderGeometry(0.5, 0.3, 0.7, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.6, side: THREE.BackSide }), 0, 1.12, 0, lens);
  dome(0.3, 0.86, 0.12, coated(0x07123d, 1));
  for (const [r, y] of [[0.36, 1.02], [0.42, 1.18]]) add(new THREE.TorusGeometry(r, 0.02, 10, 64), steel, 0, y, 0, lens).rotation.x = Math.PI / 2;
  dome(0.5, 1.4, 0.12, coated(0x10308a, 0.42));

  // Top controls
  const dial = (x: number, z: number, radius: number, height: number, y: number, top?: THREE.Texture) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    model.add(g);
    const face = top ? new THREE.MeshStandardMaterial({ map: top, roughness: 0.5, metalness: 0.3 }) : steel;
    add(new THREE.CylinderGeometry(radius, radius, height, 48), [barrel, face, barrel], 0, 0, 0, g);
    ribs(g, Math.round(radius * 200), radius, height * 0.86, 0, 0.014, ridge);
  };
  const modes = texture(256, 256, (c) => {
    c.fillStyle = "#26282b";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#e9e6dd";
    c.font = "600 34px Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    ["M", "A", "S", "P", "B", "C1", "C2", "V"].forEach((t, i) => {
      c.save();
      c.translate(128, 128);
      c.rotate((i * Math.PI) / 4);
      c.fillText(t, 0, -92);
      c.restore();
    });
    c.strokeStyle = "#5b5e62";
    c.lineWidth = 4;
    c.beginPath();
    c.arc(128, 128, 56, 0, 7);
    c.stroke();
  });
  dial(-0.72, -0.08, 0.2, 0.16, 0.74, modes);
  dial(1.0, -0.02, 0.19, 0.13, 0.7);
  dial(-1.12, 0.02, 0.13, 0.1, 0.72);
  add(new THREE.CylinderGeometry(0.12, 0.13, 0.05, 40), steel, -1.12, 0.7, 0.42);
  add(new THREE.CylinderGeometry(0.085, 0.09, 0.07, 40), silver, -1.12, 0.72, 0.42);
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0xe62200, roughness: 0.35 }), -0.86, 0.68, 0.22);
  // Flash shoe
  add(box(0.42, 0.03, 0.4, 0.01), steel, 0.06, 1.07, -0.06);
  for (const x of [-0.17, 0.17]) {
    add(box(0.05, 0.07, 0.38, 0.012), silver, 0.06 + x, 1.1, -0.06);
    add(box(0.09, 0.02, 0.38, 0.008), silver, 0.06 + x * 0.88, 1.135, -0.06);
  }
  for (const [x, z] of [[0, 0.02], [0.07, -0.1], [-0.07, -0.1]]) add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), silver, 0.06 + x, 1.095, -0.06 + z);

  // Back: screen, viewfinder and buttons
  add(box(1.5, 1.02, 0.1, 0.05), shell, 0.32, -0.18, -0.37);
  add(box(1.34, 0.88, 0.03, 0.012), gloss, 0.32, -0.18, -0.42);
  add(box(0.62, 0.42, 0.24, 0.1), rubber, 0.06, 0.74, -0.4);
  add(box(0.4, 0.24, 0.05, 0.02), gloss, 0.06, 0.74, -0.51);
  const pad = add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 48), steel, -0.76, -0.36, -0.37);
  pad.rotation.x = Math.PI / 2;
  const middle = add(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 32), black, -0.76, -0.36, -0.37);
  middle.rotation.x = Math.PI / 2;
  for (const [x, y] of [[-0.62, -0.02], [-0.6, -0.68], [-0.92, -0.68], [-0.62, 0.38]]) add(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 24), barrel, x, y, -0.36).rotation.x = Math.PI / 2;

  // Strap loops on both sides
  for (const x of [-1.42, 1.4]) add(new THREE.TorusGeometry(0.075, 0.02, 12, 32), silver, x, 0.42, 0).rotation.y = Math.PI / 2;
  return model;
}

/** Cord, buckle and braided strap, rising from the origin. */
function buildStrap() {
  const strap = new THREE.Group();
  const cord = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.85 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.38 });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y: number, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(0, y, z);
    strap.add(o);
    return o;
  };
  mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 12), cord, 0.2);
  mesh(new RoundedBoxGeometry(0.36, 0.72, 0.15, 5, 0.07), plastic, 0.72);
  for (const z of [0.08, -0.08]) {
    const button = mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.03, 40), plastic, 0.56, z);
    button.rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.13, 0.014, 10, 48), new THREE.MeshStandardMaterial({ color: 0xe62200, roughness: 0.4 }), 0.56, z);
  }
  class Strand extends THREE.Curve<THREE.Vector3> {
    constructor(private phase: number) { super(); }
    getPoint(t: number, target = new THREE.Vector3()) {
      const a = t * Math.PI * 16 + this.phase;
      return target.set(Math.sin(a) * 0.115, 1.0 + t * 3, Math.sin(a * 2) * 0.045);
    }
  }
  for (const phase of [0, 1, 2]) mesh(new THREE.TubeGeometry(new Strand((phase * Math.PI * 2) / 3), 260, 0.058, 8), cord, 0);
  return strap;
}

/** Starts drawing into the canvas, or draws it once if `still`. Throws if 3D isn't available. Returns a function that stops it. */
export function startCameraScene(canvas: HTMLCanvasElement, onLost: () => void, still = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.03);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.75;
  const light = (colour: number, strength: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(colour, strength);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(0xffffff, 2.8, -3, 4, 6); // main light
  light(0xffffff, 1.2, 5, 1, 4);
  light(0xc4e8ff, 4, 5, 2, -5); // pale blue edges, so the black stands out
  light(0xc4e8ff, 3.4, -5, -1, -5);

  // Hang it the way a real one would: the strap loop straight above the centre of weight.
  const loop = new THREE.Vector3(-1.42, 0.5, 0);
  const weight = new THREE.Vector3(0.05, -0.08, 0.5);
  const model = buildCamera();
  model.quaternion.setFromUnitVectors(weight.clone().sub(loop).normalize(), new THREE.Vector3(0, -1, 0));
  model.position.copy(loop).applyQuaternion(model.quaternion).negate();
  const hanging = new THREE.Group();
  hanging.add(model, buildStrap());
  hanging.position.y = 1.3;
  hanging.rotation.y = REST_ANGLE;
  scene.add(hanging);

  const view = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    view.aspect = w / h;
    const half = Math.tan(THREE.MathUtils.degToRad(view.fov / 2));
    view.position.z = Math.max(1.87 / half, 1.8 / (half * view.aspect)) + 0.6; // fits the height and the widest point of the turn
    view.updateProjectionMatrix();
    if (still) renderer.render(scene, view);
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  // How the camera answers the cursor. It listens to the whole panel around it.
  const panel = canvas.closest<HTMLElement>(".stage-panel") ?? canvas;
  const full = Math.PI * 2;
  let angle = 0;
  let speed = 0; // radians a second
  let push = 0; // extra speed from moving the cursor, which fades away
  let direction = 1; // follows the way the cursor came in
  let near = 0; // 0 away from the camera, 1 on it
  let target = 0; // the forward-facing angle to settle at
  let lean = { x: 0, y: 0 };
  let last: { x: number; y: number } | undefined;

  const closeness = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const size = Math.min(r.width, r.height) * 0.44;
    const distance = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height * 0.56)) / size;
    return 1 - THREE.MathUtils.smoothstep(distance, 0.85, 1.2);
  };
  /** The next forward-facing angle in the direction it is already turning. */
  const settle = () => {
    near = 0;
    const ahead = (angle + speed * 0.35) / full;
    target = (Math.abs(speed) < 0.4 ? Math.round(ahead) : speed > 0 ? Math.ceil(ahead) : Math.floor(ahead)) * full;
  };
  const move = (e: PointerEvent) => {
    const r = panel.getBoundingClientRect();
    lean = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
    panel.style.setProperty("--shift-x", `${lean.x * 7}%`);
    panel.style.setProperty("--shift-y", `${lean.y * 9}%`);
    const now = closeness(e);
    if (now > 0) {
      const dx = last ? e.clientX - last.x : 0;
      const dy = last ? e.clientY - last.y : 0;
      if (near === 0) direction = dx < 0 ? -1 : 1;
      push = Math.min(push + Math.hypot(dx, dy) * 0.02, 8); // any movement adds speed, whichever way it goes
      near = now;
    } else if (near > 0) settle();
    last = { x: e.clientX, y: e.clientY };
  };
  const leave = () => {
    lean = { x: 0, y: 0 };
    last = undefined;
    panel.style.removeProperty("--shift-x");
    panel.style.removeProperty("--shift-y");
    if (near > 0) settle();
  };
  // Touch screens have no cursor, so a tap gives one full turn.
  const tap = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" && closeness(e) > 0) target = (Math.round(target / full) + 1) * full;
  };
  const moveMouse = (e: PointerEvent) => { if (e.pointerType === "mouse") move(e); };
  if (!still) {
    panel.addEventListener("pointermove", moveMouse);
    panel.addEventListener("pointerleave", leave);
    panel.addEventListener("pointerup", tap);
  }

  let before = performance.now();
  const draw = () => {
    const time = performance.now();
    const dt = Math.min((time - before) / 1000, 0.05);
    before = time;
    push *= Math.exp(-dt * 1.6);
    if (near > 0) {
      speed += (direction * (1.5 * near + push) - speed) * Math.min(1, dt * 5);
    } else speed += (-7 * (angle - target) - 5.3 * speed) * dt; // a soft spring, without overshoot
    angle += speed * dt;

    const follow = Math.min(1, dt * 4);
    hanging.rotation.y = REST_ANGLE + angle;
    hanging.rotation.x += (lean.y * 0.12 - hanging.rotation.x) * follow;
    hanging.rotation.z += (lean.x * 0.09 + Math.sin(time / 900) * 0.012 - hanging.rotation.z) * follow;
    hanging.scale.setScalar(hanging.scale.x + (1 + near * 0.05 - hanging.scale.x) * follow);
    canvas.dataset.angle = String(Math.round(THREE.MathUtils.radToDeg(angle)));
    renderer.render(scene, view);
  };
  if (!still) draw();
  // Only draw while it is on screen, to save battery.
  const visible = new IntersectionObserver(([entry]) => renderer.setAnimationLoop(entry.isIntersecting ? draw : null));
  if (!still) visible.observe(canvas);
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener("webglcontextlost", lost);

  return () => {
    panel.removeEventListener("pointermove", moveMouse);
    panel.removeEventListener("pointerleave", leave);
    panel.removeEventListener("pointerup", tap);
    canvas.removeEventListener("webglcontextlost", lost);
    visible.disconnect();
    watcher.disconnect();
    renderer.setAnimationLoop(null);
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        m.map?.dispose();
        m.bumpMap?.dispose();
        m.dispose();
      }
    });
    environment.dispose();
    pmrem.dispose();
    room.dispose();
    renderer.dispose();
  };
}
