/* GRIPX — modelo 3D procedural del soporte (rotable y plegable) */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('[data-viewer]');
const stage = document.querySelector('[data-stage]');
const fallback = stage?.querySelector('.stage__fallback');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function showFallback() {
  if (!canvas) return;
  canvas.hidden = true;
  fallback.hidden = false;
  stage.querySelector('.stage__controls').hidden = true;
  stage.querySelector('[data-hint]').hidden = true;
}

try {
  if (canvas) init();
} catch (err) {
  console.warn('GRIPX 3D no disponible:', err);
  showFallback();
}
window.__gripx3d = true;

function init() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(12.5, 7.5, 18);

  // ---------- Luces ----------
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(6, 10, 8);
  const rimCeleste = new THREE.DirectionalLight(0x74acdf, 5);
  rimCeleste.position.set(-8, 4, -7);
  const rimBack = new THREE.DirectionalLight(0x9fd0ff, 2.5);
  rimBack.position.set(7, 3, -9);
  scene.add(key, rimCeleste, rimBack, new THREE.AmbientLight(0xffffff, 0.15));

  // ---------- Materiales ----------
  const mat = {
    rubber: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.55, metalness: 0.0 }),
    satin: new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.5, metalness: 0.15 }),
    face: new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.5, metalness: 0.2 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.2, metalness: 1.0 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.9 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.25, metalness: 1.0 }),
  };

  // Textura del anillo: banda lisa con "TIGHT ||||| OPEN"
  mat.steel.map = ringTexture();

  const model = new THREE.Group();
  scene.add(model);

  // ---------- Base ----------
  // Ventosa (perfil de revolución)
  const cup = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(3.25, 0), new THREE.Vector2(3.3, 0.05),
    new THREE.Vector2(3.05, 0.16), new THREE.Vector2(2.7, 0.34), new THREE.Vector2(0, 0.36),
  ], 96), mat.rubber);
  model.add(cup);

  // Lengüeta para despegar
  const tab = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 32), mat.rubber);
  tab.scale.set(1, 1, 0.75);
  tab.position.set(2.0, 0.03, 2.55);
  model.add(tab);

  // Cuerpo bajo el anillo
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.78, 2.8, 0.22, 96), mat.satin);
  body.position.y = 0.46;
  model.add(body);

  // Anillo moleteado TIGHT / OPEN
  const ring = new THREE.Mesh(knurledRing(2.95, 2.86, 1.0, 180, 0.38, 0.62), mat.steel);
  ring.position.y = 1.07;
  ring.rotation.y = Math.PI; // banda lisa hacia el frente
  model.add(ring);
  for (const y of [0.57, 1.57]) {
    const lip = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.96, 96), mat.satin);
    lip.rotation.x = y > 1 ? -Math.PI / 2 : Math.PI / 2;
    lip.position.y = y;
    model.add(lip);
  }

  // Tapa superior con borde redondeado
  const cap = new THREE.Mesh(new THREE.LatheGeometry(roundedProfile(2.86, 0.32, 0.12), 96), mat.satin);
  cap.position.y = 1.57;
  model.add(cap);
  const capInset = new THREE.Mesh(new THREE.CircleGeometry(1.55, 64), mat.face);
  capInset.rotation.x = -Math.PI / 2;
  capInset.position.y = 1.895;
  model.add(capInset);
  const capArc = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.025, 8, 96, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: 0x74acdf }));
  capArc.rotation.x = -Math.PI / 2;
  capArc.position.y = 1.9;
  model.add(capArc);

  // Bisagra trasera
  const HINGE = new THREE.Vector3(0, 2.2, -1.95);
  const hingeBlock = new THREE.Mesh(roundBox(1.2, 0.6, 0.9, 0.18), mat.satin);
  hingeBlock.position.set(0, 1.98, -1.95);
  model.add(hingeBlock);
  const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 40), mat.satin);
  knuckle.rotation.z = Math.PI / 2;
  knuckle.position.copy(HINGE);
  model.add(knuckle);
  const knuckleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.24, 40), mat.chrome);
  knuckleCap.rotation.z = Math.PI / 2;
  knuckleCap.position.copy(HINGE);
  model.add(knuckleCap);

  // ---------- Brazo (inclina en la bisagra y gira sobre su eje) ----------
  const ARM = 3.4;
  const armPivot = new THREE.Group();          // bisagra de la base: inclina 180°
  armPivot.position.copy(HINGE);
  model.add(armPivot);
  const swivel = new THREE.Group();            // giro del brazo sobre su propio eje: 360°
  armPivot.add(swivel);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, ARM, 32), mat.chrome);
  arm.position.y = ARM / 2;
  swivel.add(arm);

  // ---------- Cabezal magnético ----------
  const headPivot = new THREE.Group();         // bisagra del cabezal: inclina 180°
  headPivot.position.y = ARM;
  swivel.add(headPivot);
  const headKnuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.75, 32), mat.satin);
  headKnuckle.rotation.z = Math.PI / 2;
  headPivot.add(headKnuckle);
  const headKnuckleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.8, 32), mat.chrome);
  headKnuckleCap.rotation.z = Math.PI / 2;
  headPivot.add(headKnuckleCap);
  // horquilla: dos orejas que toman el perno y lo unen a la espalda del disco
  for (const x of [-0.47, 0.47]) {
    const ear = new THREE.Mesh(roundBox(0.7, 0.62, 0.16, 0.12), mat.satin);
    ear.rotation.y = Math.PI / 2;
    ear.position.set(x, 0.05, 0.22);
    headPivot.add(ear);
  }
  const earBridge = new THREE.Mesh(roundBox(1.1, 0.62, 0.2, 0.1), mat.satin);
  earBridge.position.set(0, 0.05, 0.42);
  headPivot.add(earBridge);

  const disc = new THREE.Group();              // el disco gira 360° sobre su centro
  disc.position.set(0, 1.5, 0.62);
  headPivot.add(disc);

  const shape = new THREE.Shape().absarc(0, 0, 2.95, 0, Math.PI * 2, false);
  shape.holes.push(new THREE.Path().absarc(0, 0, 1.28, 0, Math.PI * 2, true));
  const discGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 4, curveSegments: 96 });
  discGeo.translate(0, 0, -0.11);
  const discMesh = new THREE.Mesh(discGeo, mat.face);
  disc.add(discMesh);
  const innerLip = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 12, 96), mat.silver);
  innerLip.position.z = 0.17;
  disc.add(innerLip);
  const brand = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshBasicMaterial({ map: brandTexture(), transparent: true, depthWrite: false }));
  brand.position.set(0, 2.1, 0.185);
  disc.add(brand);
  const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.11, 3), new THREE.MeshBasicMaterial({ color: 0xcfd6dd }));
  arrow.rotation.z = Math.PI / 2;
  arrow.position.set(0, -2.1, 0.185);
  disc.add(arrow);

  // Reflejo celeste en el piso
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.01;
  model.add(glow);

  model.position.y = -0.2;

  // ---------- Qué pieza mueve cada articulación ----------
  const JOINTS = {
    ring:  [ring, cup, body],
    base:  [hingeBlock, knuckle, knuckleCap],
    arm:   [arm],
    head:  [headKnuckle, headKnuckleCap],
    disc:  [discMesh, innerLip, brand, arrow],
  };
  const pickables = [];
  for (const [kind, list] of Object.entries(JOINTS)) for (const m of list) { m.userData.joint = kind; pickables.push(m); }

  // ---------- Flechas celestes de sentido de giro (como en la ilustración) ----------
  const gizmoMat = () => new THREE.MeshBasicMaterial({ color: 0x74acdf, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  function arcArrow(r, arc, tube) {
    const g = new THREE.Group();
    const m = gizmoMat();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 64, arc), m));
    const cone = new THREE.ConeGeometry(tube * 3.2, tube * 8, 16);
    const a = new THREE.Mesh(cone, m);         // punta al final del arco
    a.position.set(r * Math.cos(arc), r * Math.sin(arc), 0);
    a.rotation.z = arc;
    const b = new THREE.Mesh(cone, m);         // punta al inicio del arco
    b.position.set(r, 0, 0);
    b.rotation.z = Math.PI;
    g.add(a, b);
    g.traverse((o) => (o.renderOrder = 10));
    g.userData.mat = m;
    g.userData.opacity = 0;
    return g;
  }
  const gizmos = {};
  // anillo de la base (eje vertical)
  gizmos.ring = arcArrow(3.4, Math.PI * 0.7, 0.05);
  gizmos.ring.rotation.set(Math.PI / 2, 0, Math.PI * 0.15);
  gizmos.ring.position.y = 1.07;
  model.add(gizmos.ring);
  // bisagra de la base (eje X)
  gizmos.base = arcArrow(0.85, Math.PI * 1.2, 0.045);
  gizmos.base.position.copy(HINGE).add(new THREE.Vector3(0.75, 0, 0));
  gizmos.base.rotation.set(0, Math.PI / 2, Math.PI * 0.4);
  model.add(gizmos.base);
  // brazo sobre su eje (eje del brazo)
  gizmos.arm = arcArrow(0.6, Math.PI * 1.5, 0.04);
  gizmos.arm.position.y = ARM * 0.55;
  gizmos.arm.rotation.x = Math.PI / 2;
  armPivot.add(gizmos.arm);
  // bisagra del cabezal (eje X)
  gizmos.head = arcArrow(0.7, Math.PI * 1.2, 0.04);
  gizmos.head.position.set(0.7, 0, 0);
  gizmos.head.rotation.set(0, Math.PI / 2, Math.PI * 0.4);
  headPivot.add(gizmos.head);
  // disco: 360° sobre su centro
  gizmos.disc = arcArrow(3.35, Math.PI * 0.55, 0.05);
  gizmos.disc.position.copy(disc.position).add(new THREE.Vector3(0, 0, 0.25));
  gizmos.disc.rotation.z = Math.PI * 0.55;
  headPivot.add(gizmos.disc);

  // ---------- Poses ----------
  const OPEN = { base: -0.3, head: 0.18, swivel: 0, spin: 0 };
  const SHUT = { base: Math.PI / 2, head: -Math.PI, swivel: 0, spin: 0 };
  // el cabezal recorre 180°: de plegado (−π) a recto; más allá el brazo cruzaría el disco
  const LIMITS = { base: [-1.35, Math.PI / 2], head: [-Math.PI, 0.18] };
  const getPose = () => ({ base: armPivot.rotation.x, head: headPivot.rotation.x, swivel: swivel.rotation.y, spin: disc.rotation.z });
  function setPose(p) {
    armPivot.rotation.x = p.base;
    headPivot.rotation.x = p.head;
    swivel.rotation.y = p.swivel;
    disc.rotation.z = p.spin;
  }
  // giro libre: llevar a la vuelta más corta hacia 0
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let shut = true;
  let anim = null;                              // { from, to, t }
  function goTo(to, isShut, next) {
    const from = getPose();
    from.swivel = wrap(from.swivel); from.spin = wrap(from.spin);
    anim = { from, to, t: 0, next };
    shut = isShut;
    syncFoldBtn();
    wake();
  }
  setPose(SHUT);

  // ---------- Choques: el cabezal no puede atravesar la base ni el piso ----------
  const discPts = [], headPts = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    for (const z of [-0.2, 0.2]) {
      discPts.push(new THREE.Vector3(Math.cos(a) * 3.0, Math.sin(a) * 3.0, z));
      if (i % 2 === 0) discPts.push(new THREE.Vector3(Math.cos(a) * 1.9, Math.sin(a) * 1.9, z));
    }
  }
  for (const x of [-0.4, 0, 0.4]) for (const a of [0, 1.57, 3.14, 4.71]) headPts.push(new THREE.Vector3(x, Math.sin(a) * 0.36, Math.cos(a) * 0.36));
  const invModel = new THREE.Matrix4(), toModel = new THREE.Matrix4(), tv = new THREE.Vector3();
  const BASE_R2 = 3.2 * 3.2;                   // cilindro de la base + margen
  function hits(points, obj, top) {
    toModel.multiplyMatrices(invModel, obj.matrixWorld);
    for (const pt of points) {
      tv.copy(pt).applyMatrix4(toModel);
      if (tv.y < 0.05) return true;                                          // piso / tablero
      if (tv.y < top && tv.x * tv.x + tv.z * tv.z < BASE_R2) return true;      // cuerpo de la base
    }
    return false;
  }
  function collides(p) {
    setPose(p);
    model.updateMatrixWorld(true);
    invModel.copy(model.matrixWorld).invert();
    return hits(discPts, disc, 2.0) || hits(headPts, headPivot, 1.8);
  }
  const lerpPose = (a, b, t) => ({
    base: a.base + (b.base - a.base) * t, head: a.head + (b.head - a.head) * t,
    swivel: a.swivel + (b.swivel - a.swivel) * t, spin: a.spin + (b.spin - a.spin) * t,
  });
  // avanza hacia la pose pedida hasta el punto de contacto, sin atravesar nada
  function safeMove(from, to) {
    if (!collides(to)) return to;
    let lo = 0, hi = 1;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      if (collides(lerpPose(from, to, mid))) hi = mid; else lo = mid;
    }
    const ok = lerpPose(from, to, lo);
    setPose(ok);
    return ok;
  }

  // ---------- Controles ----------
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.72;
  controls.autoRotate = !reduced;
  controls.autoRotateSpeed = 1.4;
  controls.rotateSpeed = 0.7;
  controls.target.set(0, 1.2, 0);

  const hint = document.querySelector('[data-hint]');
  controls.addEventListener('start', () => hint?.classList.add('is-gone'), { once: true });

  const foldBtn = document.querySelector('[data-fold]');
  const spinBtn = document.querySelector('[data-spin]');
  function syncFoldBtn() {
    foldBtn.textContent = shut ? 'Desplegar' : 'Plegar';
    foldBtn.setAttribute('aria-pressed', String(shut));
  }
  foldBtn.addEventListener('click', () => {
    if (shut) return goTo(OPEN, false);
    // desde una pose libre, primero vuelve a la posición normal y después se pliega
    const p = getPose();
    const near = Math.abs(p.base - OPEN.base) + Math.abs(p.head - OPEN.head) + Math.abs(wrap(p.swivel)) + Math.abs(wrap(p.spin)) < 0.05;
    if (near) goTo(SHUT, true);
    else { goTo(OPEN, true, () => goTo(SHUT, true)); }
  });
  spinBtn.setAttribute('aria-pressed', String(controls.autoRotate));
  spinBtn.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    spinBtn.setAttribute('aria-pressed', String(controls.autoRotate));
    wake();
  });
  const pauseSpin = () => {
    if (!controls.autoRotate) return;
    controls.autoRotate = false;
    spinBtn.setAttribute('aria-pressed', 'false');
  };

  // ---------- Anillo TIGHT / OPEN: clics de trinquete ----------
  const RING_MAX = Math.PI / 2;          // un cuarto de vuelta de Open a Tight
  const TOOTH = (Math.PI * 2) / 90;      // 90 dientes por vuelta → un clic cada 4°
  let ringAngle = 0, ringTarget = null, lastTooth = 0, locked = false;
  const ringBtn = document.querySelector('[data-ring]');
  const ringState = document.querySelector('[data-ring-state]');
  const glowMat = glow.material;
  glowMat.opacity = 0.75;

  function setRing(a) {
    ringAngle = THREE.MathUtils.clamp(a, 0, RING_MAX);
    ring.rotation.y = Math.PI - ringAngle;
    const tooth = Math.round(ringAngle / TOOTH);
    if (tooth !== lastTooth) { sfx.click(); lastTooth = tooth; }
    const t = ringAngle / RING_MAX;
    glowMat.opacity = 0.75 + 0.6 * t;          // la luz del piso "carga" con el vacío
    if (t >= 0.999 && !locked) { locked = true; sfx.lock(); syncRingUi(); }
    else if (t <= 0.001 && locked) { locked = false; sfx.release(); syncRingUi(); }
  }
  function syncRingUi() {
    if (ringState) {
      ringState.textContent = locked ? 'Tight · trabado' : 'Open · libre';
      ringState.classList.toggle('is-locked', locked);
    }
    if (ringBtn) ringBtn.textContent = locked ? 'Girar a Open' : 'Girar a Tight';
  }
  ringBtn?.addEventListener('click', () => {
    sfx.unlock();
    pauseSpin();
    if (shut) goTo(OPEN, false);
    ringTarget = locked || ringAngle > RING_MAX / 2 ? 0 : RING_MAX;
    wake();
  });

  // ---------- Arrastre por pieza ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let drag = null, hoverKind = null, showcase = false, intro = true;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickables, false)[0];
    return hit ? hit.object.userData.joint : null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const kind = pick(e);
    if (!kind) return;
    sfx.unlock();
    controls.enabled = false;               // el arrastre mueve la pieza, no la cámara
    pauseSpin();
    anim = null; ringTarget = null; intro = false; showcase = false;
    if (kind !== 'ring') shut = false, syncFoldBtn();
    // si la cámara mira desde atrás, invertimos para que el gesto siga a la mano
    const side = Math.sign(camera.position.z - controls.target.z) || 1;
    drag = { kind, id: e.pointerId, x: e.clientX, y: e.clientY, side, pose: getPose(), valid: getPose(), ring: ringAngle };
    canvas.setPointerCapture(e.pointerId);
    hint?.classList.add('is-gone');
    e.preventDefault();
    wake();
  }, { capture: true });

  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = (e.clientX - drag.x) * 0.012, dy = (e.clientY - drag.y) * 0.012;
      const p = { ...drag.pose }, s = drag.side;
      switch (drag.kind) {
        case 'ring': // izquierda = TIGHT, derecha = OPEN (como las flechas del anillo)
          setRing(drag.ring - dx * s); break;
        case 'base':
          p.base = THREE.MathUtils.clamp(p.base + dy * s, ...LIMITS.base); break;
        case 'arm':  // horizontal: gira sobre su eje · vertical: inclina en la base
          p.swivel += dx * s;
          p.base = THREE.MathUtils.clamp(p.base + dy * s, ...LIMITS.base); break;
        case 'head':
          p.head = THREE.MathUtils.clamp(p.head + dy * s, ...LIMITS.head); break;
        case 'disc': // horizontal: gira el disco 360° · vertical: inclina el cabezal
          p.spin -= dx * s;
          p.head = THREE.MathUtils.clamp(p.head + dy * s, ...LIMITS.head); break;
      }
      if (drag.kind !== 'ring') drag.valid = safeMove(drag.valid, p);
      wake();
    } else if (e.pointerType === 'mouse' && !e.buttons) {
      const k = pick(e);
      if (k !== hoverKind) { hoverKind = k; wake(); }
      canvas.style.cursor = k === 'ring' ? 'ew-resize' : k ? 'grab' : '';
    }
  });
  canvas.addEventListener('pointerleave', () => { if (hoverKind) { hoverKind = null; wake(); } });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    controls.enabled = true;
    wake();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Teclado: flechas giran el modelo
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    const s = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key];
    if (s) { e.preventDefault(); rotateAround(s); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); foldBtn.click(); }
  });
  function rotateAround(a) {
    const off = camera.position.clone().sub(controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    camera.position.copy(controls.target).add(off);
    wake();
  }

  // ---------- Encuadre automático según la pose ----------
  let visible = true, running = false, last = performance.now();
  let fitRadius = 3.9;
  const box = new THREE.Box3(), sphere = new THREE.Sphere(), tmpBox = new THREE.Box3();
  const framed = model.children.filter((o) => o !== glow && !Object.values(gizmos).includes(o));
  function measure() {
    box.makeEmpty();
    for (const o of framed) box.union(tmpBox.setFromObject(o));
    box.getBoundingSphere(sphere);
    sphere.radius *= 0.9;                       // la esfera de la caja sobra un poco
  }
  function fitCamera() {
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = (fitRadius * 1.08) / Math.sin(Math.min(vfov, hfov) / 2);
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
  }
  function frameModel(k) {                      // k = 1 → salto inmediato
    measure();
    controls.target.lerp(sphere.center, k);
    fitRadius += (sphere.radius - fitRadius) * k;
    fitCamera();
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitCamera();
  };
  new ResizeObserver(() => { resize(); wake(); }).observe(canvas);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }, { threshold: 0.01 }).observe(canvas);
  document.addEventListener('visibilitychange', () => !document.hidden && wake());
  controls.addEventListener('change', wake);

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function wake() { if (!running && visible) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let busy = false;
    if (anim) {
      anim.t = reduced ? 1 : Math.min(1, anim.t + dt / 1.1);
      const e = ease(anim.t), L = THREE.MathUtils.lerp;
      setPose({
        base: L(anim.from.base, anim.to.base, e), head: L(anim.from.head, anim.to.head, e),
        swivel: L(anim.from.swivel, anim.to.swivel, e), spin: L(anim.from.spin, anim.to.spin, e),
      });
      if (anim.t >= 1) {
        const next = anim.next;
        anim = null;
        if (next) next();
        if (intro) {                            // al terminar de desplegarse, muestra las flechas
          intro = false;
          if (!reduced) { showcase = true; setTimeout(() => { showcase = false; wake(); }, 2800); }
        }
      }
      busy = true;
    }
    if (ringTarget !== null) {
      const speed = (RING_MAX / 1.1) * dt;      // ~1 s de recorrido completo
      const d = ringTarget - ringAngle;
      setRing(Math.abs(d) <= speed ? ringTarget : ringAngle + Math.sign(d) * speed);
      if (ringAngle === ringTarget) ringTarget = null;
      busy = true;
    }
    // la cámara acompaña la pose con suavidad
    measure();
    const k = 1 - Math.exp(-dt * 5);
    const prevR = fitRadius, prevT = controls.target.clone();
    controls.target.lerp(sphere.center, k);
    fitRadius += (sphere.radius - fitRadius) * k;
    if (Math.abs(prevR - fitRadius) > 1e-4 || prevT.distanceToSquared(controls.target) > 1e-8) busy = true;
    fitCamera();
    // flechas: aparecen en la pieza que tocás o señalás
    for (const [kind, g] of Object.entries(gizmos)) {
      const want = showcase || (drag && drag.kind === kind) || (!drag && hoverKind === kind) ? 0.95 : 0;
      const o = g.userData.opacity + (want - g.userData.opacity) * (1 - Math.exp(-dt * 10));
      g.userData.opacity = Math.abs(o - want) < 0.01 ? want : o;
      g.userData.mat.opacity = g.userData.opacity;
      g.visible = g.userData.opacity > 0.001;
      if (g.userData.opacity !== want) busy = true;
    }
    controls.update(dt);
    renderer.render(scene, camera);
    const moving = busy || controls.autoRotate || !!drag || dampingActive();
    if (visible && !document.hidden && moving) requestAnimationFrame(frame);
    else running = false;
  }
  let lastAz = 0, lastPol = 0;
  function dampingActive() {
    const az = controls.getAzimuthalAngle(), pol = controls.getPolarAngle();
    const m = Math.abs(az - lastAz) + Math.abs(pol - lastPol) > 1e-5;
    lastAz = az; lastPol = pol;
    return m;
  }

  resize();
  frameModel(1);
  syncFoldBtn();
  syncRingUi();
  wake();
  // Momento de entrada: se despliega solo y muestra por un rato los sentidos de giro
  setTimeout(() => goTo(OPEN, false), reduced ? 0 : 700);

}

// ================= Helpers de geometría y texturas =================
function knurledRing(rOut, rIn, h, segs, smoothFrom, smoothTo) {
  const g = new THREE.CylinderGeometry(rOut, rOut, h, segs, 1, true);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const seg = Math.round(u * segs);
    const smooth = u > smoothFrom && u < smoothTo;
    const r = smooth ? rOut - 0.02 : (seg % 2 ? rIn : rOut);
    const a = u * Math.PI * 2;
    pos.setX(i, r * Math.sin(a));
    pos.setZ(i, r * Math.cos(a));
  }
  g.computeVertexNormals();
  return g;
}

function roundedProfile(r, h, bevel) {
  const pts = [new THREE.Vector2(0, h), new THREE.Vector2(r - bevel, h)];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - bevel + Math.sin(a) * bevel, h - bevel + Math.cos(a) * bevel));
  }
  pts.push(new THREE.Vector2(r, 0), new THREE.Vector2(0, 0));
  return pts.reverse();
}

function roundBox(w, h, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -d / 2);
  return g;
}

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 128;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#3e444b'); grad.addColorStop(0.5, '#6a727b'); grad.addColorStop(1, '#3a3f45');
  x.fillStyle = grad; x.fillRect(0, 0, 2048, 128);
  // banda lisa: 0.38 → 0.62 del ancho
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0.38 * 2048, 0, 0.24 * 2048, 128);
  x.fillStyle = '#e9eef2';
  x.font = '600 34px Arial, sans-serif';
  x.textBaseline = 'middle';
  x.fillText('◂ TIGHT', 0.405 * 2048, 66);
  for (let i = 0; i < 12; i++) x.fillRect(0.47 * 2048 + i * 12, 50, 4, 32);
  x.fillText('OPEN ▸', 0.548 * 2048, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function brandTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 170;
  const x = c.getContext('2d');
  x.font = '900 112px Arial Black, Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(210,218,226,.55)';
  x.fillText('GRIP', 225, 90);
  x.fillStyle = '#74acdf';
  x.fillText('X', 400, 90);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 128);
  g.addColorStop(0, 'rgba(116,172,223,.55)');
  g.addColorStop(0.3, 'rgba(116,172,223,.28)');
  g.addColorStop(0.32, 'rgba(116,172,223,.5)');
  g.addColorStop(0.36, 'rgba(116,172,223,.12)');
  g.addColorStop(1, 'rgba(116,172,223,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// ================= Sonido: trinquete de la ventosa (sintetizado, sin archivos) =================
const sfx = (() => {
  let ac = null, noise = null, lastClick = 0;
  const ctx = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      // ruido blanco corto, reutilizable
      noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.4), ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  function burst({ freq, q = 5, dur, gain, type = 'bandpass', sweepTo }) {
    const a = ctx(); if (!a) return;
    const t = a.currentTime;
    const src = a.createBufferSource();
    src.buffer = noise;
    const f = a.createBiquadFilter();
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t, Math.random() * 0.3, dur + 0.02);
  }
  function tone(freq, dur, gain, type = 'triangle') {
    const a = ctx(); if (!a) return;
    const t = a.currentTime;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    unlock: () => ctx(),
    // clic seco de plástico: ruido filtrado + un "tic" tonal, con leve variación
    click() {
      const now = performance.now();
      if (now - lastClick < 28) return;        // evita metralleta al girar muy rápido
      lastClick = now;
      burst({ freq: 2800 + Math.random() * 900, q: 7, dur: 0.022, gain: 0.55 });
      tone(1600 + Math.random() * 300, 0.012, 0.12, 'square');
    },
    // trabado: clic más grave y con cuerpo
    lock() {
      burst({ freq: 1300, q: 4, dur: 0.05, gain: 0.8 });
      tone(240, 0.09, 0.35, 'sine');
    },
    // soltar: entra aire a la ventosa
    release() {
      burst({ freq: 2400, q: 0.8, dur: 0.35, gain: 0.25, type: 'lowpass', sweepTo: 280 });
    },
  };
})();
