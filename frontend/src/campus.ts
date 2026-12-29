import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const centers = [
  [-5.2, -3.05, 2.6],
  [0, -3.6, 3.75],
  [5.1, -3.1, 3.05],
  [0.1, -0.45, 1.9],
  [-5, 0.45, 1.65],
  [5.1, 1.2, 0.4],
  [-4.25, 3.25, 1.7],
  [1.3, 4.6, 1.1],
];
const clay = "#d9754a",
  tile = "#bd5434",
  white = "#fff4df",
  gold = "#efa246",
  ink = "#315158",
  light = "#a8d1ce";
export function mount(
  host: HTMLDivElement,
  canvas: HTMLCanvasElement,
  change: (index: number) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-10, 10, 7, -7, 0.1, 100);
  const sun = new T.DirectionalLight("#fff2dd", 2.38);
  sun.position.set(-10, 17, 8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -13,
    right: 13,
    top: 13,
    bottom: -13,
    near: 0.5,
    far: 45,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00018;
  sun.shadow.radius = 3;
  scene.add(new T.HemisphereLight("#fffdf3", "#f2dbc1", 1.83), sun);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  let pieces: T.BufferGeometry[] = [];
  function add(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    color: string,
    angle = 0,
    tilt = 0,
  ) {
    g.rotateX(tilt);
    g.rotateY(angle);
    g.translate(x, y, z);
    const c = new T.Color(color),
      a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    g.deleteAttribute("uv");
    pieces.push(g.index ? g.toNonIndexed() : g);
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    angle = 0,
    tilt = 0,
  ) {
    add(new T.BoxGeometry(w, h, d), x, y, z, c, angle, tilt);
  }
  function disk(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: string,
  ) {
    add(new T.CylinderGeometry(r, r, h, 32), x, y, z, c);
  }
  function finish(index = -1) {
    const mesh = new T.Mesh(mergeGeometries(pieces), mat);
    pieces.forEach((p) => p.dispose());
    pieces = [];
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.index = index;
    scene.add(mesh);
    return mesh;
  }
  add(
    new RoundedBoxGeometry(16.9, 0.48, 11.95, 3, 0.21),
    0,
    -0.34,
    0,
    "#d7c9ab",
  );
  add(
    new RoundedBoxGeometry(16.85, 0.21, 11.9, 3, 0.1),
    0,
    -0.095,
    0,
    "#b6cf8c",
  );
  box(0, 0.025, 0, 15.6, 0.035, 10.8, "#d8dbab");
  box(0, 0.055, 4.65, 16.5, 0.045, 1.65, "#878e87");
  for (let x = -8; x < 8; x += 0.95)
    box(x, 0.085, 4.66, 0.51, 0.01, 0.045, white);
  for (let i = 0; i < 7; i++)
    box(-0.9, 0.09, 4 + i * 0.207, 0.78, 0.018, 0.096, white);
  for (const x of [-2.6, 2.55])
    box(x, 0.065, -0.52, 0.85, 0.04, 8.9, "#f5dfbb");
  for (const z of [-1.57, 1.95, 3.65])
    box(0, 0.062, z, 15.7, 0.05, 0.62, "#f6e5c9");
  box(0, 0.06, 1.6, 4.8, 0.035, 3.65, "#eacea7");
  for (let i = -2; i <= 2; i++)
    box(i * 0.72, 0.085, 3.13, 0.6, 0.028, 0.45, white);
  disk(0, 0.115, 1.69, 1.15, 0.12, white);
  disk(0, 0.19, 1.69, 1, 0.1, "#78bbb6");
  disk(0, 0.35, 1.69, 0.23, 0.38, white);
  disk(0, 0.59, 1.69, 0.51, 0.12, "#ead3b0");
  disk(0, 0.665, 1.69, 0.41, 0.04, light);
  let seed = 17;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const greens = [
    "#66935e",
    "#90b350",
    "#4e8159",
    "#95b970",
    "#649f6d",
    "#adc563",
  ];
  function tree(x: number, z: number, s: number) {
    disk(x, 0.39 * s, z, 0.075 * s, 0.78 * s, "#8f6747");
    const c = greens[Math.floor(random() * greens.length)];
    const h = 0.65 + random() * 0.38;
    const g = new T.DodecahedronGeometry(0.52 * s, 1);
    g.scale(1, h * 1.6, 1);
    add(g, x, s * 1.08, z, c);
    if (random() > 0.55)
      add(
        new T.DodecahedronGeometry(0.32 * s, 1),
        x + s * 0.25,
        s * 0.85,
        z + 0.12,
        c,
      );
  }
  for (let i = 0; i < 16; i++) tree(-7.65 + i, -5.35, 0.75 + random() * 0.52);
  for (let i = 0; i < 9; i++) {
    tree(-7.85, -4 + i * 0.94, 0.7 + random() * 0.38);
    tree(7.87, -4 + i * 0.93, 0.6 + random() * 0.4);
  }
  for (const x of [-2.99, 3.03])
    for (const z of [-4.6, -2.1, -0.8, 1.33, 3.03])
      tree(x, z, 0.72 + random() * 0.26);
  for (const x of [-1.72, 1.72]) {
    box(x, 0.155, 1.72, 0.73, 0.19, 2.48, "#8db86c");
    for (const z of [0.88, 2.52]) tree(x, z, 0.66);
    for (let i = 0; i < 4; i++)
      box(x + i * 0.075 - 0.12, 0.27, 1.69, 0.061, 0.15, 0.83, "#bb7546");
  }
  for (const x of [-7.4, -5, -3, 0.7, 3.3, 5.5, 7.3])
    for (let i = 0; i < 4; i++)
      add(
        new T.DodecahedronGeometry(0.21 + random() * 0.1, 1),
        x + i * 0.32,
        0.2,
        5.62,
        greens[i],
      );
  for (const x of [-7.4, -2.12, 2.1, 7.4]) {
    disk(x, 0.65, 3.49, 0.036, 1.22, ink);
    disk(x, 1.28, 3.49, 0.11, 0.19, white);
  }
  finish();
  function building(
    x: number,
    z: number,
    w: number,
    d: number,
    levels: number,
    roof: string,
  ) {
    const h = levels * 0.76;
    box(x, h / 2 + 0.09, z, w, h, d, "#f9dfb6");
    for (let l = 0; l < levels; l++) {
      const y = 0.51 + 0.76 * l;
      box(x, y - 0.36, z, w + 0.16, 0.11, d + 0.16, white);
      for (let i = 0; i < Math.floor(w / 0.55); i++) {
        const xx = x + (i - (Math.floor(w / 0.55) - 1) * 0.5) * 0.55;
        box(xx, y, z + d / 2, 0.37, 0.42, 0.06, ink);
        box(xx, y + 0.055, z + d / 2 + 0.031, 0.3, 0.26, 0.03, "#679197");
        box(xx, y, z + d / 2 + 0.065, 0.03, 0.42, 0.03, white);
        box(xx, y - 0.225, z + d / 2 + 0.05, 0.45, 0.05, 0.15, white);
      }
      for (let i = 0; i < 3; i++)
        box(x + w / 2, y, z + (i - 1) * d * 0.26, 0.055, 0.42, 0.31, ink);
    }
    box(x, h + 0.12, z, w + 0.24, 0.16, d + 0.26, white);
    for (const sign of [-1, 1]) {
      box(
        x,
        h + 0.39,
        z + sign * d * 0.264,
        w + 0.35,
        0.145,
        d * 0.6,
        roof,
        0,
        sign * 0.34,
      );
      for (let i = 0; i < w * 6; i++)
        box(
          x - w / 2 + i / 6,
          h + 0.462,
          z + sign * d * 0.264,
          0.024,
          0.019,
          d * 0.6,
          tile,
          0,
          sign * 0.34,
        );
    }
    box(x, h + 0.27, z, w - 0.03, 0.25, d * 0.53, "#edbd8b");
    box(x, h + 0.61, z, w + 0.5, 0.14, 0.16, tile);
    box(x, 0.54, z + d * 0.5 + 0.08, 0.62, 0.92, 0.2, ink);
    box(x, 1.04, z + d * 0.5 + 0.16, 1, 0.105, 0.5, white);
    for (const k of [-1, 1])
      box(x + k * 0.414, 0.55, z + d * 0.5 + 0.29, 0.108, 0.91, 0.104, white);
  }
  const blocks = centers.map(([x, z], i) => {
    if (i === 5) {
      box(x, 0.095, z, 4.31, 0.08, 4.27, "#528f7b");
      box(x, 0.143, z, 3.85, 0.04, 2.79, "#db8059");
      for (let j = -1; j <= 1; j++) {
        box(x + j * 1.9, 0.172, z, 0.043, 0.012, 2.74, white);
        if (!j) continue;
        box(x, 0.17, z + j * 1.35, 3.84, 0.012, 0.043, white);
        box(x + j * 1.58, 0.174, z, 0.62, 0.012, 0.85, "#70ad9d");
        box(x + j * 2, 0.57, z, 0.06, 0.84, 0.06, ink);
        box(x + j * 1.92, 1, z, 0.074, 0.38, 0.68, white);
        disk(x + j * 1.74, 0.91, z, 0.13, 0.045, tile);
      }
      const ring = new T.RingGeometry(0.35, 0.39, 32);
      ring.rotateX(-Math.PI / 2);
      add(ring, x, 0.185, z, white);
      for (let j = 0; j < 10; j++)
        box(x - 1.98 + j * 0.44, 0.54, z - 1.98, 0.034, 0.85, 0.035, ink);
      for (let j = 0; j < 3; j++)
        box(x, 0.4 + j * 0.27, z - 1.98, 4, 0.025, 0.025, ink);
    } else if (i === 7) {
      for (const xx of [1.35, 4.6]) {
        box(xx, 0.53, z, 2.61, 0.66, 0.89, "#ffb51b");
        box(xx, 0.9, z, 2.49, 0.1, 0.86, "#ffd363");
        box(xx - 1.32, 0.66, z, 0.03, 0.34, 0.75, ink);
        for (let j = 0; j < 7; j++)
          box(xx - 1.08 + j * 0.35, 0.66, z, 0.295, 0.294, 0.91, ink);
        for (const side of [-1, 1]) {
          const g = new T.CylinderGeometry(0.207, 0.207, 1, 18);
          g.rotateX(Math.PI / 2);
          add(g, xx + side * 0.84, 0.267, z, "#303c3d");
          const hub = new T.CylinderGeometry(0.09, 0.09, 1.02, 18);
          hub.rotateX(Math.PI / 2);
          add(hub, xx + side * 0.84, 0.267, z, "#c1beb2");
        }
      }
    } else {
      building(
        x,
        z,
        [3.57, 4.08, 3.7, 3.02, 3.5, 0, 3.81][i],
        i === 6 ? 1.24 : 1.77,
        [2, 3, 3, 1, 1, 0, 1][i],
        i === 6 ? "#62928b" : clay,
      );
      if (i === 1) {
        box(x, 1.76, z + 0.99, 1.14, 3.35, 0.95, white);
        box(x, 3.48, z + 0.99, 1.36, 0.15, 1.18, clay);
        add(
          new T.ConeGeometry(0.99, 0.74, 4),
          x,
          3.9,
          z + 0.99,
          tile,
          Math.PI / 4,
        );
        disk(x, 4.55, z + 0.99, 0.025, 0.92, ink);
        box(x + 0.34, 4.79, z + 0.99, 0.63, 0.36, 0.045, clay);
        for (const [r, c, o] of [
          [0.39, ink, 0],
          [0.319, white, 0.04],
        ] as const) {
          const g = new T.CylinderGeometry(r, r, 0.05, 36);
          g.rotateX(Math.PI / 2);
          add(g, x, 2.91, z + 1.48 + o, c);
        }
        box(x, 3, z + 1.57, 0.035, 0.21, 0.032, ink);
        box(x + 0.092, 2.91, z + 1.57, 0.21, 0.035, 0.032, ink);
        box(x, 1.04, z + 1.485, 0.61, 1.93, 0.04, ink);
      }
      if (i === 4)
        for (let j = 0; j < 12; j++)
          box(
            x - 1.53 + j * 0.28,
            0.89,
            z + 1.05,
            0.28,
            0.095,
            0.69,
            j % 2 ? white : tile,
            0,
            0.21,
          );
    }
    return finish(i);
  });
  const pins = Array.from(host.querySelectorAll<HTMLButtonElement>(".pin"));
  const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let selected = -1,
    hover = -1,
    frame = 0,
    width = 0,
    height = 0,
    zoom = 1;
  const target = new T.Vector3(0, 0.88, 0),
    offset = new T.Vector3(8, 17, 26);
  function draw() {
    frame = 0;
    const [x, z] = centers[selected] || [0, 0];
    const goal = new T.Vector3(x * 0.48, 0.88, z * 0.48),
      scale = selected < 0 ? 1 : 1.32;
    const f = motion ? 0.16 : 1;
    target.lerp(goal, f);
    zoom += (scale - zoom) * f;
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    let moving =
      target.distanceTo(goal) > 0.004 || Math.abs(scale - zoom) > 0.001;
    blocks.forEach((m, i) => {
      const y = i === hover || i === selected ? 0.25 : 0;
      m.position.y += (y - m.position.y) * f;
      moving ||= Math.abs(y - m.position.y) > 0.002;
    });
    renderer.render(scene, camera);
    pins.forEach((p, i) => {
      const [x, z, h] = centers[i];
      const vec = new T.Vector3(x, h + blocks[i].position.y, z).project(camera);
      p.style.left = ((vec.x + 1) * width) / 2 + "px";
      p.style.top = ((1 - vec.y) * height) / 2 + "px";
      p.classList.toggle("hover", hover === i);
    });
    if (moving) request();
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    const w = Math.max(21, (12.1 * width) / height),
      h = (w * height) / width;
    Object.assign(camera, {
      left: -w / 2,
      right: w / 2,
      top: h / 2,
      bottom: -h / 2,
    });
    renderer.setSize(width, height, false);
    request();
  }
  const ray = new T.Raycaster();
  function hit(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - r.left)) / r.width - 1,
        1 - (2 * (e.clientY - r.top)) / r.height,
      ),
      camera,
    );
    return ray.intersectObjects(blocks, false)[0]?.object.userData.index ?? -1;
  }
  canvas.onpointermove = (e) => {
    const id = hit(e);
    if (hover !== id) {
      hover = id;
      canvas.style.cursor = id < 0 ? "default" : "pointer";
      request();
    }
  };
  canvas.onpointerleave = () => {
    hover = -1;
    request();
  };
  canvas.onclick = (e) => {
    const id = hit(e);
    change(id);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  return {
    choose(i: number) {
      selected = i;
      request();
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      sun.shadow.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}
