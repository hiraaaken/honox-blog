// ヒーローの 3D 背景とマスコット（three.js の WebGPU 版）。ブラウザ専用。
// island から動的 import されるので、three.js はこのモジュールと一緒に別チャンクになり、
// ホームを開いて WebGPU か WebGL2 が使えるときにしか読み込まれない。
//
// WebGPURenderer は WebGPU が使えなければ WebGL2 で描く（Firefox は WebGPU が標準で無効）。
// どちらで描いているかは canvas の data-backend に出す。

import {
  AmbientLight,
  BackSide,
  type BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  OrthographicCamera,
  PerspectiveCamera,
  RedFormat,
  SRGBColorSpace,
  Scene,
  Shape,
  SphereGeometry,
  TorusGeometry,
  WebGPURenderer,
} from "three/webgpu";
import { MASCOT_VIEWBOX, fitViewBox } from "./mascot";
import { createMascot, type MascotModel } from "./mascot-model";
import {
  SCENE_ITEMS,
  approach,
  popIn,
  toWorld,
  type SceneItem,
  type SceneShape,
  type SceneTone,
  type Viewport,
} from "./layout";

// ─── 型 ──────────────────────────────────────────────────────────────────────

export interface HeroSceneOptions {
  /** 動かすか、1 枚だけ描くか（"off" のときは呼ばれない） */
  mode: "animate" | "static";
  /** 最初から止めておく（保存された「動きを止める」） */
  paused: boolean;
  /** 3D に差し替える SVG のマスコット。位置と大きさをここから採る。無ければ飾りだけ描く */
  mascot: Element | null;
}

export interface HeroSceneHandle {
  /** 実際に使っている描画の土台 */
  backend: "webgpu" | "webgl";
  /** 3D のマスコットを描いているか */
  hasMascot: boolean;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
}

/** WebGPU の初期化は非同期なので、Promise で返す */
export type MountHeroScene = (
  canvas: HTMLCanvasElement,
  options: HeroSceneOptions,
) => Promise<HeroSceneHandle>;

type Palette = Record<SceneTone | "ink", Color>;

interface Actor {
  item: SceneItem;
  group: Group;
  base: { x: number; y: number; z: number };
}

// ─── 定数 ────────────────────────────────────────────────────────────────────

const FOV = 35;
const CAMERA_Z = 14;
/** 輪郭（裏返した殻）の太さ。1 に対する比 */
const OUTLINE_SCALE = 1.09;
/** 出現の「ポン」の長さと、1 つずつずらす間隔（秒） */
const POP_DURATION = 0.7;
const POP_STAGGER = 0.09;
const POP_DELAY = 0.35;
/** ポインタに付いてくる量（ワールド単位）と、寄る速さ */
const PARALLAX = { x: 0.9, y: 0.6, rate: 4 };

// ─── 色 ──────────────────────────────────────────────────────────────────────

/**
 * --hero-scene-* を読んで three.js の色にする。
 * 値は oklch で書かれていて three.js は解釈できないので、2D キャンバスに一度塗って
 * sRGB に解決させる（ブラウザ自身の色変換を使うので、書式が何でも同じに読める）。
 */
const readPalette = (el: Element): Palette => {
  const style = getComputedStyle(el);
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const resolve = (name: string) => {
    const color = new Color();
    if (!probe) return color;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = style.getPropertyValue(name).trim() || "#000";
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    return color.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  };
  return {
    ink: resolve("--hero-scene-ink"),
    paper: resolve("--hero-scene-paper"),
    accent: resolve("--hero-scene-accent"),
    pop: resolve("--hero-scene-pop"),
  };
};

// ─── 形 ──────────────────────────────────────────────────────────────────────

const polygon = (points: ReadonlyArray<readonly [number, number]>) => {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return shape;
};

const starShape = () =>
  polygon(
    Array.from({ length: 10 }, (_, i): [number, number] => {
      const r = i % 2 === 0 ? 1 : 0.46;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      return [Math.cos(a) * r, Math.sin(a) * r];
    }),
  );

const boltShape = () =>
  polygon([
    [0.15, 1],
    [-0.55, -0.05],
    [-0.05, -0.05],
    [-0.25, -1],
    [0.55, 0.15],
    [0.05, 0.15],
    [0.35, 1],
  ]);

/** </> の 3 本。漫画の効果記号ではないが、技術ブログの「描き文字」として */
const bracketShapes = () => {
  const chevron = (dir: 1 | -1, cx: number) =>
    polygon([
      [cx + dir * 0.35, 0.6],
      [cx - dir * 0.25, 0],
      [cx + dir * 0.35, -0.6],
      [cx + dir * 0.55, -0.45],
      [cx + dir * 0.1, 0],
      [cx + dir * 0.55, 0.45],
    ]);
  const slash = polygon([
    [0.12, 0.7],
    [0.3, 0.7],
    [-0.12, -0.7],
    [-0.3, -0.7],
  ]);
  return [chevron(1, -0.85), slash, chevron(-1, 0.85)];
};

/** 楕円の吹き出しに、左下へ尻尾を 1 本出す */
const bubbleShape = () => {
  const steps = 40;
  const tailAt = Math.round(steps * 0.66);
  return polygon(
    Array.from({ length: steps }, (_, i): [number, number] => {
      if (i === tailAt) return [-0.75, -1.25];
      const a = (i / steps) * Math.PI * 2;
      return [Math.cos(a) * 1.15, Math.sin(a) * 0.8];
    }),
  );
};

const extrude = (shapes: Shape | Shape[], depth: number) =>
  new ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });

const GEOMETRY: Record<SceneShape, () => BufferGeometry> = {
  star: () => extrude(starShape(), 0.3),
  bolt: () => extrude(boltShape(), 0.28),
  brackets: () => extrude(bracketShapes(), 0.28),
  bubble: () => extrude(bubbleShape(), 0.3),
  ring: () => new TorusGeometry(0.75, 0.26, 16, 48),
  gem: () => new IcosahedronGeometry(0.9, 0),
  dot: () => new SphereGeometry(0.9, 24, 16),
};

/** 中心を原点に、外接球の半径を 1 に揃える。size がそのまま見た目の大きさになる */
const normalize = (geometry: BufferGeometry) => {
  geometry.center();
  geometry.computeBoundingSphere();
  const r = geometry.boundingSphere?.radius ?? 1;
  geometry.scale(1 / r, 1 / r, 1 / r);
  return geometry;
};

/** 3 段の階調。漫画のベタ・トーン・白に相当する */
const createToonGradient = () => {
  const texture = new DataTexture(new Uint8Array([110, 190, 255]), 3, 1, RedFormat);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
};

// ─── 本体 ────────────────────────────────────────────────────────────────────

export const mountHeroScene: MountHeroScene = async (
  canvas,
  { mode, paused: initiallyPaused, mascot: mascotElement },
) => {
  const renderer = new WebGPURenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  await renderer.init();
  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
    ? "webgpu"
    : "webgl";
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // 飾り（透視）とマスコット（正射影）を、カメラを替えて 2 回描く。間で深度だけ消す
  renderer.autoClear = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAMERA_Z);

  scene.add(new AmbientLight(0xffffff, 1.6));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 6, 8);
  scene.add(sun);

  const palette = readPalette(canvas);
  const gradientMap = createToonGradient();
  const outlineMaterial = new MeshBasicMaterial({ color: palette.ink, side: BackSide });
  const fillMaterials = new Map<SceneTone, MeshToonMaterial>();
  const fillFor = (tone: SceneTone) => {
    let material = fillMaterials.get(tone);
    if (!material) {
      material = new MeshToonMaterial({ color: palette[tone], gradientMap });
      fillMaterials.set(tone, material);
    }
    return material;
  };
  const geometries: BufferGeometry[] = [];

  const world = new Group();
  scene.add(world);

  const actors: Actor[] = SCENE_ITEMS.map((item) => {
    const geometry = normalize(GEOMETRY[item.shape]());
    geometries.push(geometry);
    const group = new Group();
    group.add(new Mesh(geometry, fillFor(item.tone)));
    const outline = new Mesh(geometry, outlineMaterial);
    outline.scale.setScalar(OUTLINE_SCALE);
    group.add(outline);
    // 平たい形は正面を少し外して置く。真正面だと厚みが見えず 2D の絵と変わらない
    group.rotation.set(0.25, -0.35 + item.phase * 0.1, item.phase * 0.2);
    world.add(group);
    return { item, group, base: { x: 0, y: 0, z: item.z } };
  });

  // ─── マスコット ─────────────────────────────────────────────────────────
  // 正射影で、canvas の CSS ピクセルをそのままワールド座標にする（y は上向きなので負）。
  // SVG と同じ位置・大きさに重ねるので、ポインタやスクロールで飾りと一緒には動かさない

  const mascotScene = new Scene();
  const mascotCamera = new OrthographicCamera(0, 1, 0, -1, 1, 4000);
  mascotCamera.position.z = 2000;
  const mascot: MascotModel | null = mascotElement
    ? createMascot({ ink: palette.ink, paper: palette.paper })
    : null;
  if (mascot) mascotScene.add(mascot.root);

  // ─── レイアウト ─────────────────────────────────────────────────────────

  const layout = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const view: Viewport = { aspect: camera.aspect, fov: FOV, cameraZ: CAMERA_Z };
    for (const actor of actors) {
      actor.base = toWorld(actor.item, view);
      actor.group.visible =
        actor.item.minAspect === undefined || camera.aspect >= actor.item.minAspect;
    }

    mascotCamera.right = w;
    mascotCamera.bottom = -h;
    mascotCamera.updateProjectionMatrix();
    if (mascot && mascotElement) {
      const stage = canvas.getBoundingClientRect();
      const rect = mascotElement.getBoundingClientRect();
      const fit = fitViewBox(
        {
          left: rect.left - stage.left,
          top: rect.top - stage.top,
          width: rect.width,
          height: rect.height,
        },
        MASCOT_VIEWBOX,
      );
      mascot.root.position.set(fit.x0, -fit.y0, 0);
      mascot.root.scale.setScalar(fit.scale);
    }
  };

  const render = () => {
    renderer.clear();
    renderer.render(scene, camera);
    if (!mascot) return;
    renderer.clearDepth();
    renderer.render(mascotScene, mascotCamera);
  };

  // ─── 動き ───────────────────────────────────────────────────────────────

  const pointer = { x: 0, y: 0 };
  const lookAt = { x: 0, y: 0 };
  const followPointer = mode === "animate" && matchMedia("(pointer: fine)").matches;
  const onPointerMove = (event: PointerEvent) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };

  /** elapsed は出現アニメーションの経過、t は揺れの時計（止めている間は進めない） */
  const pose = (elapsed: number, t: number, dt: number) => {
    lookAt.x = approach(lookAt.x, pointer.x * PARALLAX.x, PARALLAX.rate, dt);
    lookAt.y = approach(lookAt.y, -pointer.y * PARALLAX.y, PARALLAX.rate, dt);
    camera.position.x = lookAt.x;
    camera.position.y = lookAt.y;
    camera.lookAt(0, 0, 0);

    // スクロールで奥へ流す。ヒーローを抜けるころに少し持ち上がって離れていく
    const scroll = mode === "animate" ? Math.min(window.scrollY / window.innerHeight, 1.5) : 0;
    world.position.y = scroll * 2.2;
    world.rotation.x = scroll * 0.25;

    actors.forEach(({ item, group, base }, i) => {
      const grow = popIn((elapsed - POP_DELAY - i * POP_STAGGER) / POP_DURATION);
      group.scale.setScalar(item.size * grow);
      group.position.set(base.x, base.y + Math.sin(t * 1.1 + item.phase) * item.bob, base.z);
      group.rotation.y += item.spin * dt;
      group.rotation.z = Math.sin(t * 0.6 + item.phase) * 0.15;
    });

    mascot?.pose(t);
  };

  let frame = 0;
  let last = 0;
  let elapsed = 0;
  let clock = 0;
  let paused = initiallyPaused;
  let visible = true;

  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;
    clock += dt;
    pose(elapsed, clock, dt);
    render();
    frame = requestAnimationFrame(tick);
  };

  const running = () => mode === "animate" && !paused && visible;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const sync = () => {
    if (running() && frame === 0) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!running() && frame !== 0) {
      stop();
    }
  };

  /** 止まっているときの 1 枚。出現は済ませた状態で描く */
  const still = () => {
    if (frame !== 0) return;
    pose(Math.max(elapsed, 10), clock, 0);
    render();
  };

  layout();
  if (mode === "static" || paused) still();

  const resizeObserver = new ResizeObserver(() => {
    layout();
    still();
  });
  resizeObserver.observe(canvas);
  // マスコットの箱は canvas と別に伸び縮みする（--hero-mascot-size は clamp() で幅に追従）
  if (mascotElement) resizeObserver.observe(mascotElement);

  // 画面外では描かない。タブが裏に回ったときは rAF 自体が止まる
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    sync();
  });
  intersectionObserver.observe(canvas);

  if (followPointer) window.addEventListener("pointermove", onPointerMove, { passive: true });

  const onContextLost = (event: Event) => {
    event.preventDefault();
    stop();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  // WebGPU のデバイスを失ったとき（GPU のリセットなど）。止めるだけで、ページは読める
  renderer.onDeviceLost = () => stop();

  sync();

  return {
    backend,
    hasMascot: mascot !== null,
    setPaused(next) {
      paused = next;
      sync();
      still();
    },
    dispose() {
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      geometries.forEach((g) => g.dispose());
      fillMaterials.forEach((m) => m.dispose());
      outlineMaterial.dispose();
      gradientMap.dispose();
      mascot?.dispose();
      // WebGPU 版は Promise を返す。破棄の完了を待つ相手はいない
      void renderer.dispose();
    },
  };
};
