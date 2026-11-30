// ヒーローの 3D マスコット（three.js の WebGPU 版）。ブラウザ専用で、scene.ts からだけ読まれる。
//
// 形は MascotIcon.tsx の SVG を正面から見たときに重なるように作る。座標は viewBox の値を
// そのまま使い、y だけ上向きに反転する（three.js は y が上）。正射影のカメラで写すので、
// SVG を隠して差し替えても輪郭がずれない。

import {
  dot,
  float,
  mix,
  normalLocal,
  normalView,
  normalize,
  positionLocal,
  smoothstep,
  step,
  vec3,
} from "three/tsl";
import {
  BackSide,
  type BufferGeometry,
  type Color,
  CircleGeometry,
  CylinderGeometry,
  RingGeometry,
  TorusGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicNodeMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three/webgpu";
import {
  EYES,
  HEAD,
  HOLE,
  RIM_HANDS,
  type Point,
  blink,
  breath,
  clipBelow,
  ellipsePoints,
  lookAround,
} from "./mascot";

// ─── 型 ──────────────────────────────────────────────────────────────────────

export interface MascotPalette {
  /** 本体の黒 */
  ink: Color;
  /** 白目・輪郭・光沢の白 */
  paper: Color;
}

export interface MascotModel {
  /** viewBox 座標で組んだ全体。呼び出し側が位置と倍率を決める */
  root: Group;
  /** 時刻 t（秒）の姿勢にする */
  pose: (t: number) => void;
  dispose: () => void;
}

// ─── 定数 ────────────────────────────────────────────────────────────────────

/** SVG の白い縁取りの太さ（viewBox 単位） */
const OUTLINE = 2.6;
/** 見回すときの首の角度（rad）。正面の目が横顔に回り切らない程度に留める */
const LOOK_YAW = 0.55;
/** 胴は円錐を回して作るので、そのままだと奥行きが深すぎて頭の前に出る。前後に潰す */
const BODY_DEPTH = 0.5;
/** 胴は穴の面より奥に沈め、穴の外では見えないようにする（面は z = 0） */
const BODY_SINK = -55;
/** 頭と頬杖の手は面より手前に出す。こちらへ乗り出して見える */
const HEAD_Z = 26;
const HAND_Z = 58;
/** 乗り出す角度（rad）。上半身の上ほど手前に来る */
const LEAN = 0.16;
/** 穴の縁（輪）の太さと、奥へすぼまるトンネルの深さ・すぼまり方 */
const RIM_TUBE = 5.5;
const TUNNEL_DEPTH = 110;
const TUNNEL_NARROW = 0.5;

// ─── 材質 ────────────────────────────────────────────────────────────────────

/**
 * 黒い本体の塗り。光源に頼らず、視点空間の法線から色を決める（漫画の塗りを直接描く）。
 *   - 3 段の階調: 影 / ベタ / 光が当たる面
 *   - リム: 光の側の輪郭に沿った細い明るい帯（黒い球が黒い地に沈まない）
 *   - 光沢（頭だけ）: 左上の縁の内側に沿った白い三日月。漫画で黒い球や髪に入れる「ツヤ」。
 *     丸い点にすると目に見えてしまうので、縁に沿わせた弧にする
 * カメラは正射影なので、視線は視点空間で常に +z
 */
const createInkMaterial = ({ ink, paper }: MascotPalette, { gloss }: { gloss: boolean }) => {
  const material = new MeshBasicNodeMaterial();
  const n = normalize(normalView);
  const light = normalize(vec3(-0.5, 0.62, 0.6));
  const ndl = dot(n, light);
  /** 視線から外れている度合い。0 が正面、1 が輪郭 */
  const edge = float(1).sub(n.z);
  /** 法線が画面の上で光の方を向いている度合い */
  const facing = dot(normalize(n.xy), normalize(light.xy));

  const inkColor = vec3(ink.r, ink.g, ink.b);
  const paperColor = vec3(paper.r, paper.g, paper.b);
  // 混ぜるのは線形の色空間（three.js の作業空間）。黒に近い所では、少し白を混ぜただけで
  // sRGB では大きく明るくなる（14% で 1E → 6C のグレー）。比は小さく取る
  const shadow = inkColor.mul(0.55);
  const lit = mix(inkColor, paperColor, 0.03);

  const base = mix(mix(shadow, inkColor, step(-0.2, ndl)), lit, step(0.5, ndl));
  const rim = smoothstep(0.8, 0.84, edge).mul(smoothstep(0.2, 0.5, facing));
  const shaded = mix(base, mix(inkColor, paperColor, 0.16), rim);

  if (!gloss) {
    material.colorNode = shaded;
    return material;
  }
  const arc = smoothstep(0.5, 0.53, edge)
    .mul(float(1).sub(smoothstep(0.66, 0.69, edge)))
    .mul(smoothstep(0.86, 0.9, facing));
  material.colorNode = mix(shaded, paperColor, arc);
  return material;
};

/** 白目。陰影は付けない（SVG と同じく紙の白） */
const createPaperMaterial = ({ paper }: MascotPalette) => {
  const material = new MeshBasicNodeMaterial();
  material.colorNode = vec3(paper.r, paper.g, paper.b);
  return material;
};

/**
 * 白い縁取り。裏面だけを法線方向へ膨らませて描く（裏返した殻）。
 * 倍率で膨らませると、原点から遠い所ほど太くなるので、法線で押し出して太さを揃える
 */
const createOutlineMaterial = (color: Color, width = OUTLINE) => {
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  material.positionNode = positionLocal.add(normalLocal.mul(width));
  material.colorNode = vec3(color.r, color.g, color.b);
  return material;
};

/**
 * 穴の内側。縁の近くはわずかに明るく、奥へ行くほど黒に沈む。
 * 円錐台の内側を見ているので、局所座標の y（上が縁、下が奥）で濃さを決める
 */
const createTunnelMaterial = ({ ink, paper }: MascotPalette) => {
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  const inkColor = vec3(ink.r, ink.g, ink.b);
  const deep = inkColor.mul(0.25);
  const lip = mix(inkColor, vec3(paper.r, paper.g, paper.b), 0.05);
  const t = smoothstep(-TUNNEL_DEPTH / 2, TUNNEL_DEPTH / 2, positionLocal.y);
  material.colorNode = mix(deep, lip, t.mul(t));
  return material;
};

// ─── 形 ──────────────────────────────────────────────────────────────────────

/** viewBox の点（y 下向き）を three.js の向き（y 上向き）にする */
const up = ([x, y]: Point): [number, number] => [x, -y];

/**
 * 胴。SVG の山形を、中心 x = 105 の回転体で近似する。
 * 頂点は頭に隠れるので、見えるのは肩から下の裾の広がり
 */
const BODY_AXIS_X = 105;
const BODY_PROFILE: readonly Point[] = [
  [0, 36],
  [14, 60],
  [28, 86],
  [42, 108],
  [60, 126],
  [76, 140],
  [88, 154],
  [94, 175],
  [96, 200],
];

const bodyGeometry = () =>
  new LatheGeometry(
    // 回転体の面は、輪郭を下から上へ並べたときに外を向く。逆に並べると裏返り、
    // 塗りが裏面として捨てられて白い縁取りの殻だけが見える
    BODY_PROFILE.map(([r, y]) => new Vector2(r, -y)).reverse(),
    48,
  );

/** 頭のてっぺんから左上へ跳ねた毛（アホ毛）。頭の中心からの相対座標 */
const tuftGeometry = () => {
  const [hx, hy] = HEAD.center;
  const points: readonly Point[] = [
    [54, 24],
    [85, 31],
    [73, 48],
  ];
  const shape = new Shape();
  points.forEach(([x, y], i) => {
    const px = x - hx;
    const py = -(y - hy);
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: 10,
    bevelEnabled: true,
    bevelThickness: 2,
    bevelSize: 1.5,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -5);
  return geometry;
};

/**
 * 目。まぶたで切り落とした楕円を、頭の球の表面に沿わせて貼る。
 * 目の中心を原点にしておき、まばたきは縦に潰すだけで済むようにする
 */
const eyeGeometry = (eye: (typeof EYES)[number]) => {
  const [hx, hy] = HEAD.center;
  const outline = clipBelow(ellipsePoints(eye, 48), eye.lid);
  const cx = outline.reduce((sum, [x]) => sum + x, 0) / outline.length;
  const cy = outline.reduce((sum, [, y]) => sum + y, 0) / outline.length;
  const surfaceZ = (x: number, y: number) =>
    Math.sqrt(Math.max(HEAD.radius ** 2 - (x - hx) ** 2 - (y - hy) ** 2, 0));

  const shape = new Shape();
  outline.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x - cx, -(y - cy));
    else shape.lineTo(x - cx, -(y - cy));
  });
  shape.closePath();

  const geometry = new ShapeGeometry(shape);
  const centerZ = surfaceZ(cx, cy);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) + cx;
    const y = -position.getY(i) + cy;
    // 球の表面から少し浮かせる。三角形の弦が球に沈むぶんを見込む
    position.setZ(i, surfaceZ(x, y) - centerZ + 1.2);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return { geometry, center: [cx - hx, -(cy - hy), centerZ] as const };
};

/** 2 点の間に円錐台を渡す（腕） */
const limb = (from: Vector3, to: Vector3, radiusTop: number, radiusBottom: number) => {
  // 端を開けると、縁取りの殻の裏が開口から覗いて白い筋になる。閉じておく
  const geometry = new CylinderGeometry(radiusTop, radiusBottom, from.distanceTo(to), 24, 1);
  const mesh = new Mesh(geometry);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.copy(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), from.clone().sub(to).normalize()),
  );
  return mesh;
};

// ─── 本体 ────────────────────────────────────────────────────────────────────

export const createMascot = (palette: MascotPalette): MascotModel => {
  const inkMaterial = createInkMaterial(palette, { gloss: false });
  const headMaterial = createInkMaterial(palette, { gloss: true });
  const paperMaterial = createPaperMaterial(palette);
  const outlineMaterial = createOutlineMaterial(palette.paper);
  const rimOutlineMaterial = createOutlineMaterial(palette.ink, 1.8);
  const tunnelMaterial = createTunnelMaterial(palette);
  const tunnelEndMaterial = new MeshBasicNodeMaterial();
  tunnelEndMaterial.colorNode = vec3(palette.ink.r, palette.ink.g, palette.ink.b).mul(0.25);
  const maskMaterial = new MeshBasicNodeMaterial({ colorWrite: false });
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [
    inkMaterial,
    headMaterial,
    paperMaterial,
    outlineMaterial,
    rimOutlineMaterial,
    tunnelMaterial,
    tunnelEndMaterial,
    maskMaterial,
  ];
  const track = <G extends BufferGeometry>(geometry: G) => {
    geometries.push(geometry);
    return geometry;
  };

  /** 塗りと縁取りの 2 枚を重ねる */
  const inked = (
    geometry: BufferGeometry,
    fill: Material = inkMaterial,
    outline: Material = outlineMaterial,
  ) => {
    track(geometry);
    const group = new Group();
    group.add(new Mesh(geometry, fill));
    group.add(new Mesh(geometry, outline));
    return group;
  };

  const root = new Group();
  const [holeX, holeY] = up(HOLE.center);

  // ─── 穴 ───────────────────────────────────────────────────────────────

  // 穴の外で、面より奥にあるものを隠す。色を書かずに深度だけを書くドーナツを面に置き、最初に描く。
  // 内側の半径は縁の外周。縁の外側の輪郭は、下の平たいインクの輪が受け持つ。
  // canvas は透明なので、隠れた所はページ（コマ割り）がそのまま見える
  const mask = new Mesh(track(new RingGeometry(HOLE.radius, HOLE.radius * 30, 96)), maskMaterial);
  mask.position.set(holeX, holeY, 0);
  mask.renderOrder = -1;
  root.add(mask);

  // 奥へすぼまるトンネル。内側の壁が見えるので、正面から見ても穴に奥行きが出る
  const tunnel = new Mesh(
    track(
      new CylinderGeometry(
        HOLE.radius - RIM_TUBE,
        (HOLE.radius - RIM_TUBE) * TUNNEL_NARROW,
        TUNNEL_DEPTH,
        96,
        1,
        true,
      ),
    ),
    tunnelMaterial,
  );
  tunnel.rotation.x = Math.PI / 2;
  tunnel.position.set(holeX, holeY, -TUNNEL_DEPTH / 2);
  root.add(tunnel);
  const tunnelEnd = new Mesh(
    track(new CircleGeometry((HOLE.radius - RIM_TUBE) * TUNNEL_NARROW, 64)),
    tunnelEndMaterial,
  );
  tunnelEnd.position.set(holeX, holeY, -TUNNEL_DEPTH);
  root.add(tunnelEnd);

  // 縁。紙の白い輪にインクの輪郭を回す（吹き出しと同じ紙とインク）
  const rim = inked(
    new TorusGeometry(HOLE.radius - RIM_TUBE, RIM_TUBE, 16, 128),
    paperMaterial,
    rimOutlineMaterial,
  );
  rim.position.set(holeX, holeY, 0);
  root.add(rim);

  // 縁の外周のインクの線。裏返した殻の外側は面の高さにあってドーナツに隠れるので、
  // 面のわずかに手前に平たい輪を置いて線にする。ここで穴の外の奥も確実に塞がる
  const rimEdgeMaterial = new MeshBasicNodeMaterial();
  rimEdgeMaterial.colorNode = vec3(palette.ink.r, palette.ink.g, palette.ink.b);
  materials.push(rimEdgeMaterial);
  const rimEdge = new Mesh(
    track(new RingGeometry(HOLE.radius - 0.5, HOLE.radius + 2.2, 128)),
    rimEdgeMaterial,
  );
  rimEdge.position.set(holeX, holeY, 0.5);
  root.add(rimEdge);

  // ─── マスコット ───────────────────────────────────────────────────────

  // 呼吸は胴の軸の真下を支点に伸び縮みさせる。乗り出す傾きも同じ支点で付ける
  const pivot = new Group();
  pivot.position.set(BODY_AXIS_X, -200, 0);
  pivot.rotation.x = LEAN;
  root.add(pivot);
  const figure = new Group();
  figure.position.set(-BODY_AXIS_X, 200, 0);
  pivot.add(figure);

  // 胴は穴の中。面より奥なので、穴の外にはみ出した裾はドーナツに隠れる
  const body = inked(bodyGeometry());
  body.position.set(BODY_AXIS_X, 0, BODY_SINK);
  body.scale.z = BODY_DEPTH;
  figure.add(body);

  // 頭。首を振ると、目と毛が一緒に回る
  const head = new Group();
  head.position.set(...up(HEAD.center), HEAD_Z);
  figure.add(head);
  head.add(inked(new SphereGeometry(HEAD.radius, 48, 32), headMaterial));
  head.add(inked(tuftGeometry()));

  const eyes = EYES.map((spec) => {
    const { geometry, center } = eyeGeometry(spec);
    track(geometry);
    const mesh = new Mesh(geometry, paperMaterial);
    mesh.position.set(...center);
    head.add(mesh);
    return mesh;
  });

  // 頬杖。肘を穴の縁の右下に突き、前腕を立てて頬に手を当てる
  const handAt = new Vector3(...up([148, 112]), HAND_Z);
  const elbowAt = new Vector3(...up(RIM_HANDS.elbow), RIM_TUBE + 6);
  const hand = inked(new SphereGeometry(21, 32, 16));
  hand.position.copy(handAt);
  // 頬を包む手のひら。少し平たくして、頭に寄り添わせる
  hand.scale.set(1.1, 1, 0.8);
  figure.add(hand);
  const elbow = inked(new SphereGeometry(18, 24, 12));
  elbow.position.copy(elbowAt);
  figure.add(elbow);
  const arm = limb(handAt, elbowAt, 16, 17);
  const forearm = inked(arm.geometry);
  forearm.position.copy(arm.position);
  forearm.quaternion.copy(arm.quaternion);
  figure.add(forearm);

  // もう片方の手は、穴の縁の左下をつかむ（About のアイコンと同じ）
  const grip = inked(new SphereGeometry(20, 32, 16));
  grip.position.set(...up(RIM_HANDS.grip), RIM_TUBE + 4);
  grip.scale.set(1.15, 0.8, 0.8);
  figure.add(grip);

  return {
    root,
    pose(t) {
      const look = lookAround(t);
      head.rotation.set(0.06, look * LOOK_YAW, -look * 0.06);
      const open = blink(t);
      for (const eye of eyes) eye.scale.y = open;
      const [sx, sy] = breath(t);
      pivot.scale.set(sx, sy, 1);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
};
