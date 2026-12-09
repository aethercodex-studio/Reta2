import { BUILDINGS, DIFFICULTY_META, ROMAN_LEVELS } from './state.js';
import { getBuildingPngUrl } from './buildings.js';
import {
    CATEGORY_STYLE,
    FA_GLYPH,
    FONT_DISPLAY,
    FONT_ICONS,
    FONT_UI,
    SIDEWALK,
    TILE_STYLE,
    tonePlayerColor
} from './palette.js';
import {
    cornerCanvas,
    lotBuiltCanvas,
    lotFreeCanvas,
    lotSpecialCanvas,
    plazaCanvas,
    sidewalkCanvas
} from './textures.js';
import {
    DIE_FACE_NORMALS,
    createBench,
    createBuildingModel,
    createCoin,
    createCrystalBall,
    createEventProp,
    createForSaleSign,
    createJailProp,
    createLamp,
    createPawn,
    createPoliceCar,
    createQuakeProp,
    createShopProp,
    createStartProp,
    createTree,
    initModels
} from './models.js';

// ================= MEDIDAS DEL TABLERO =================
//
// Cada lado tiene 5 casillas entre dos esquinas. Una casilla lateral mide
// W de ancho (en el sentido de la marcha) y D de fondo: los S exteriores son la
// acera por donde pasan las fichas y el resto (L) es la parcela del edificio.

const W = 2.1;
const D = 3.0;
const S = 0.95;
const L = D - S;
const H = D + 2.5 * W;          // semilado exterior de la pista
const INNER = H - D;            // semilado de la plaza central
const SLAB = H + 0.62;          // semilado de la peana de madera
const GAP = 0.05;

const SIDEWALK_TOP = 0.16;
const LOT_TOP = 0.1;
const CORNER_TOP = 0.15;
const PLAZA_TOP = 0.05;

const SIDES = [
    { start: [-H, -H], a: [1, 0],  inward: [0, 1],  rho: 0 },
    { start: [H, -H],  a: [0, 1],  inward: [-1, 0], rho: -Math.PI / 2 },
    { start: [H, H],   a: [-1, 0], inward: [0, -1], rho: Math.PI },
    { start: [-H, H],  a: [0, -1], inward: [1, 0],  rho: Math.PI / 2 }
];

const CORNER_INFO = {
    start: { title: 'Salida', sub: '+3 monedas', glyph: FA_GLYPH['fa-flag-checkered'] },
    shop:  { title: 'Tienda', sub: 'Repara · sube a V', glyph: FA_GLYPH['fa-wrench'] },
    jail:  { title: 'Calabozo', sub: 'Visita · fianza', glyph: FA_GLYPH['fa-dungeon'] },
    quake: { title: 'Terremoto', sub: '−1 nivel a 2 edificios', glyph: FA_GLYPH['fa-house-crack'] }
};

// ================= ESTADO DEL MÓDULO =================

let THREE = null;
let addons = { RoundedBox: null, RoomEnvironment: null };
let threeLoadPromise = null;

let renderer = null;
let scene = null;
let camera = null;
let boardGroup = null;
let envTexture = null;

let tiles = [];                 // registro por casilla
let buildings = new Map();      // índice -> entrada de edificio
let pawns = new Map();          // nombre -> entrada de ficha
let anims = [];                 // animaciones en curso
let potCoins = [];
let activeRing = null;
let activePlayerName = null;
let ball = null;
let lastState = null;
let props = [];                 // accesorios animados (bandera, sirenas, rayo)

const WIDE_VIEW = { theta: 0.42, phi: 0.86 };
const PORTRAIT_VIEW = { theta: 0.1, phi: 0.78 };   // en vertical, más de frente: el tablero sale más ancho
let DEFAULT_VIEW = { ...WIDE_VIEW };
let fitRadius = 30;
let viewShift = { x: 0, y: 0 };   // desplazamiento del encuadre (en NDC) para centrar el tablero
const BALL_SCALE = 1.22;
const PAWN_SCALE = 1.15;
let zoom = 1;
let camTarget = { theta: DEFAULT_VIEW.theta, phi: DEFAULT_VIEW.phi, radius: 30 };
let camCurrent = { ...camTarget };
const LOOK_AT = { x: 0, y: 0.35, z: 0 };

let rafId = null;
let quakeUntil = 0;
let rollState = null;
let dieClickHandler = null;
let hoverBall = false;
let pointer = null;
let resizeObs = null;
let thumbCache = {};
let lastCssBall = { y: -1, top: -1 };

// ================= CARGA DE THREE.JS =================

function loadThree() {
    if (THREE) return Promise.resolve(THREE);
    if (!threeLoadPromise) {
        threeLoadPromise = import('three').then(async mod => {
            THREE = mod;
            const [rb, env] = await Promise.allSettled([
                import('three/addons/geometries/RoundedBoxGeometry.js'),
                import('three/addons/environments/RoomEnvironment.js')
            ]);
            if (rb.status === 'fulfilled') addons.RoundedBox = rb.value.RoundedBoxGeometry;
            if (env.status === 'fulfilled') addons.RoomEnvironment = env.value.RoomEnvironment;
            return THREE;
        });
    }
    return threeLoadPromise;
}

function waitForFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const loads = [
        document.fonts.load(`800 40px ${FONT_DISPLAY}`),
        document.fonts.load(`700 20px ${FONT_UI}`),
        document.fonts.load(`900 20px ${FONT_ICONS}`)
    ];
    return Promise.race([
        Promise.all(loads).catch(() => {}),
        new Promise(res => setTimeout(res, 2500))
    ]);
}

function canvasTexture(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
    tex.center.set(0.5, 0.5);
    return tex;
}

// ================= GEOMETRÍA DE LA PISTA =================

function sidePoint(s, along, v) {
    const sd = SIDES[s];
    return {
        x: sd.start[0] + sd.a[0] * along + sd.inward[0] * v,
        z: sd.start[1] + sd.a[1] * along + sd.inward[1] * v
    };
}

function tileLayout(index) {
    if (index % 6 === 0) {
        const s = index / 6;
        const c = sidePoint(s, D / 2, D / 2);
        return { corner: true, side: s, x: c.x, z: c.z, rho: 0 };
    }
    const s = Math.floor(index / 6);
    const slot = index % 6;
    const along = D + (slot - 0.5) * W;
    const c = sidePoint(s, along, D / 2);
    return { corner: false, side: s, slot, along, x: c.x, z: c.z, rho: SIDES[s].rho };
}

/** Coordenadas (x, z) del centro de una casilla. */
export function tileWorldXZ(index) {
    const t = tileLayout(index);
    return { x: t.x, z: t.z };
}

/** Huecos para las fichas sobre la acera (o en la parte exterior de la esquina). */
function pawnSlot(index, i, count) {
    const t = tileLayout(index);
    if (t.corner) {
        const cols = count > 4 ? 3 : 2;
        const rows = Math.ceil(count / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const rowCount = row === rows - 1 ? count - row * cols : cols;
        const along = 0.95 + (col - (rowCount - 1) / 2) * 0.54;
        const v = 0.95 + (row - (rows - 1) / 2) * 0.54;
        const p = sidePoint(t.side, along, v);
        return { x: p.x, y: CORNER_TOP, z: p.z };
    }
    const twoRows = count > 4;
    const perRow = twoRows ? Math.ceil(count / 2) : count;
    const row = twoRows ? Math.floor(i / perRow) : 0;
    const inRow = twoRows ? (row === 0 ? perRow : count - perRow) : count;
    const k = i - row * perRow;
    const along = t.along + (k - (inRow - 1) / 2) * 0.5;
    const v = S / 2 + (twoRows ? (row === 0 ? -0.23 : 0.23) : 0);
    const p = sidePoint(t.side, along, v);
    return { x: p.x, y: SIDEWALK_TOP, z: p.z };
}

// ================= INICIALIZACIÓN =================

export async function initBoard3D(state, isActiveFn) {
    const canvas = document.getElementById('monopoly-3d-canvas');
    const viewport = document.getElementById('monopoly-viewport');
    if (!canvas || !viewport) return false;

    try {
        await loadThree();
    } catch (err) {
        console.error('No se pudo cargar Three.js:', err);
        return false;
    }
    await waitForFonts();

    disposeBoard3D();

    try {
        if (!renderer) {
            renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.0;
            renderer.setClearColor(0x000000, 0);
        }
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    } catch (err) {
        console.error('WebGL no disponible:', err);
        renderer = null;
        return false;
    }

    initModels(THREE, { roundedBox: addons.RoundedBox, canvasTexture });

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);

    setupLighting();

    boardGroup = new THREE.Group();
    scene.add(boardGroup);

    buildTable();
    buildTrack(state);
    buildPlaza();

    ball = createCrystalBall();
    ball.group.position.y = PLAZA_TOP;
    ball.group.scale.setScalar(BALL_SCALE);
    boardGroup.add(ball.group);
    ball.die.quaternion.setFromEuler(new THREE.Euler(0.5, 0.7, 0.2));

    activeRing = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 0.31, 40),
        new THREE.MeshBasicMaterial({ color: '#fff7e6', transparent: true, opacity: 0.85, depthWrite: false })
    );
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.renderOrder = 3;
    boardGroup.add(activeRing);

    bindPointer(viewport);
    if (!resizeObs && 'ResizeObserver' in window) {
        resizeObs = new ResizeObserver(() => resizeBoard3D());
        resizeObs.observe(viewport);
    }
    zoom = 1;
    resizeBoard3D();
    camTarget = { theta: DEFAULT_VIEW.theta, phi: DEFAULT_VIEW.phi, radius: fitRadius };
    camCurrent = { ...camTarget, radius: fitRadius * 1.25, theta: DEFAULT_VIEW.theta - 0.5 };

    syncBoard3D(state);
    startRenderLoop(isActiveFn);

    // Si las fuentes llegan tarde, se repintan las texturas con la tipografía buena
    const fontsOk = document.fonts?.check?.(`800 40px ${FONT_DISPLAY}`) ?? true;
    if (!fontsOk) {
        document.fonts.ready.then(() => {
            if (!scene || !lastState) return;
            tiles.forEach(t => { if (t) t.sig = null; });
            syncBoard3D(lastState);
        });
    }

    // Miniaturas del selector de edificios, en segundo plano para que no den tirón luego
    setTimeout(() => { if (scene) getBuildingThumbnail('bar'); }, 1800);
    return true;
}

function setupLighting() {
    if (addons.RoomEnvironment && !envTexture) {
        try {
            const pmrem = new THREE.PMREMGenerator(renderer);
            envTexture = pmrem.fromScene(new addons.RoomEnvironment(renderer), 0.04).texture;
            pmrem.dispose();
        } catch (err) {
            envTexture = null;
        }
    }
    if (envTexture) scene.environment = envTexture;

    const hemi = new THREE.HemisphereLight('#f1efe9', '#5d5247', envTexture ? 0.35 : 1.0);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff0dc', 2.6);
    key.position.set(10, 18, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 50;
    const d = 13.5;
    Object.assign(key.shadow.camera, { left: -d, right: d, top: d, bottom: -d });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    scene.add(key.target);

    const rim = new THREE.DirectionalLight('#c9d6ea', 0.55);
    rim.position.set(-12, 8, -10);
    scene.add(rim);

    // Sombra suave de la peana sobre el "suelo" (que no se ve: solo la sombra)
    const catcher = new THREE.Mesh(
        new THREE.PlaneGeometry(90, 90),
        new THREE.ShadowMaterial({ color: '#2a2017', opacity: 0.22 })
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = -0.66;
    catcher.receiveShadow = true;
    scene.add(catcher);
}

export function disposeBoard3D() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    rollState = null;
    anims = [];
    props = [];
    tiles.forEach(t => {
        if (!t) return;
        t.swTex?.dispose();
        t.lotTex?.dispose();
        t.cornerTex?.dispose();
    });
    tiles = [];
    buildings = new Map();
    pawns = new Map();
    potCoins = [];
    lastState = null;
    ball = null;
    activeRing = null;
    dieClickHandler = null;
    const overlay = document.getElementById('monopoly-3d-overlay');
    if (overlay) overlay.innerHTML = '';
    if (scene) {
        scene.traverse(o => {
            if (o.isMesh && o.geometry) o.geometry.dispose();
        });
    }
    scene = null;
    boardGroup = null;
}

export function resetCamera3D() {
    zoom = 1;
    camTarget = { theta: DEFAULT_VIEW.theta, phi: DEFAULT_VIEW.phi, radius: fitRadius };
}

export function resizeBoard3D() {
    if (!renderer || !camera) return;
    const vp = document.getElementById('monopoly-viewport');
    if (!vp) return;
    const w = Math.max(200, vp.clientWidth);
    const h = Math.max(200, vp.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const view = w / h < 0.9 ? PORTRAIT_VIEW : WIDE_VIEW;
    if (view.theta !== DEFAULT_VIEW.theta) {
        DEFAULT_VIEW = { ...view };
        camTarget.theta = view.theta;
        camTarget.phi = view.phi;
    }
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    fitRadius = computeFitRadius(DEFAULT_VIEW.theta, DEFAULT_VIEW.phi);
    // setViewOffset desplaza la imagen sin mover la cámara: el tablero queda centrado en el hueco libre
    camera.setViewOffset(w, h, -viewShift.x * w / 2, viewShift.y * h / 2, w, h);
    camTarget.radius = fitRadius * zoom;
}

function placeCamera(cam, theta, phi, radius) {
    cam.position.set(
        LOOK_AT.x + radius * Math.sin(phi) * Math.sin(theta),
        LOOK_AT.y + radius * Math.cos(phi),
        LOOK_AT.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    cam.lookAt(LOOK_AT.x, LOOK_AT.y, LOOK_AT.z);
    cam.updateMatrixWorld();
}

/**
 * Distancia mínima a la que el tablero entero cabe en el visor, dejando aire
 * arriba para la barra. También calcula `viewShift` para centrarlo en ese hueco.
 */
function computeFitRadius(theta, phi) {
    const pts = [];
    [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
        pts.push(new THREE.Vector3(sx * SLAB, 0, sz * SLAB));
        pts.push(new THREE.Vector3(sx * SLAB, -0.6, sz * SLAB));
        pts.push(new THREE.Vector3(sx * (INNER + 0.6), 2.4, sz * (INNER + 0.6)));
    }));
    const probe = camera.clone();
    probe.clearViewOffset();
    probe.updateProjectionMatrix();
    const TOP = 0.8;
    const BOTTOM = -0.94;
    const HALF_W = 0.86;
    const v = new THREE.Vector3();
    const measure = radius => {
        placeCamera(probe, theta, phi, radius);
        const m = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
        pts.forEach(p => {
            v.copy(p).project(probe);
            m.minX = Math.min(m.minX, v.x); m.maxX = Math.max(m.maxX, v.x);
            m.minY = Math.min(m.minY, v.y); m.maxY = Math.max(m.maxY, v.y);
        });
        return m;
    };
    let lo = 8;
    let hi = 120;
    for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        const m = measure(mid);
        const fits = (m.maxX - m.minX) <= HALF_W * 2 && (m.maxY - m.minY) <= TOP - BOTTOM;
        if (fits) hi = mid; else lo = mid;
    }
    const m = measure(hi);
    viewShift = {
        x: 0.03 - (m.maxX + m.minX) / 2,
        y: (TOP + BOTTOM) / 2 - (m.maxY + m.minY) / 2
    };
    return hi;
}

// ================= MESA, PISTA Y PLAZA =================

function buildTable() {
    const wood = new THREE.MeshStandardMaterial({ color: '#3b322b', roughness: 0.62, metalness: 0.02 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(SLAB * 2, 0.6, SLAB * 2), wood);
    slab.position.y = -0.3;
    slab.castShadow = true;
    slab.receiveShadow = true;
    boardGroup.add(slab);

    const brass = new THREE.MeshStandardMaterial({ color: '#a89064', roughness: 0.35, metalness: 0.75 });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(SLAB * 2 + 0.03, 0.035, SLAB * 2 + 0.03), brass);
    trim.position.y = -0.04;
    boardGroup.add(trim);

    // Lecho oscuro bajo la pista (se ve en las juntas entre casillas)
    const bed = new THREE.Mesh(
        new THREE.BoxGeometry(H * 2 + 0.08, 0.02, H * 2 + 0.08),
        new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.9 })
    );
    bed.position.y = 0.01;
    bed.receiveShadow = true;
    boardGroup.add(bed);
}

function buildTrack(state) {
    const curbMat = new THREE.MeshStandardMaterial({ color: '#a59e92', roughness: 0.85 });
    const lotSideMat = new THREE.MeshStandardMaterial({ color: '#8f8676', roughness: 0.9 });

    tiles = [];
    state.tiles.forEach(tile => {
        const lay = tileLayout(tile.index);
        const group = new THREE.Group();
        group.position.set(lay.x, 0, lay.z);
        group.rotation.y = lay.rho;
        boardGroup.add(group);

        const rec = { index: tile.index, lay, group, sig: null, rho: lay.rho };

        if (lay.corner) {
            const topMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(D - GAP * 2, CORNER_TOP, D - GAP * 2), [curbMat, curbMat, topMat, curbMat, curbMat, curbMat]);
            mesh.position.y = CORNER_TOP / 2;
            mesh.receiveShadow = true;
            group.add(mesh);
            rec.cornerMat = topMat;
            rec.snap = Math.PI / 2;

            const prop = createCornerProp(tile.type);
            if (prop) {
                // En la mitad interior de la esquina, mirando hacia fuera
                const p = sidePoint(lay.side, D * 0.7, D * 0.7);
                prop.position.set(p.x - lay.x, CORNER_TOP, p.z - lay.z);
                const sd = SIDES[lay.side];
                const dir = { x: -(sd.a[0] + sd.inward[0]), z: -(sd.a[1] + sd.inward[1]) };
                prop.rotation.y = Math.atan2(dir.x, dir.z);
                group.add(prop);
            }
        } else {
            const swMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
            const sw = new THREE.Mesh(new THREE.BoxGeometry(W - GAP * 2, SIDEWALK_TOP, S - GAP), [curbMat, curbMat, swMat, curbMat, curbMat, curbMat]);
            sw.position.set(0, SIDEWALK_TOP / 2, -D / 2 + S / 2 + GAP / 2);
            sw.receiveShadow = true;
            group.add(sw);

            const lotMat = new THREE.MeshStandardMaterial({ roughness: 0.88 });
            const lot = new THREE.Mesh(new THREE.BoxGeometry(W - GAP * 2, LOT_TOP, L - GAP * 2), [lotSideMat, lotSideMat, lotMat, lotSideMat, lotSideMat, lotSideMat]);
            lot.position.set(0, LOT_TOP / 2, S / 2);
            lot.receiveShadow = true;
            group.add(lot);

            rec.swMat = swMat;
            rec.lotMat = lotMat;
            rec.snap = Math.PI;

            if (tile.type === 'solar') {
                const sign = createForSaleSign();
                sign.position.set(-0.55, LOT_TOP, -0.2);
                sign.rotation.y = Math.PI + 0.25;
                sign.visible = !tile.building;
                group.add(sign);
                rec.saleSign = sign;
            } else {
                const prop = tile.type === 'raid' ? createPoliceCar() : createEventProp();
                prop.position.set(0, LOT_TOP, S / 2 + 0.1);
                prop.rotation.y = tile.type === 'raid' ? Math.PI - 0.35 : 0;
                group.add(prop);
                props.push(prop);
            }
        }
        tiles[tile.index] = rec;
    });
}

function createCornerProp(type) {
    let p = null;
    if (type === 'start') p = createStartProp();
    else if (type === 'shop') p = createShopProp();
    else if (type === 'jail') p = createJailProp();
    else if (type === 'quake') p = createQuakeProp();
    if (p) props.push(p);
    return p;
}

function buildPlaza() {
    const size = INNER * 2 - GAP * 2;
    const tex = canvasTexture(plazaCanvas({ size: 1024, worldSize: size }));
    tex.center.set(0, 0);
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
    const side = new THREE.MeshStandardMaterial({ color: '#6f7b62', roughness: 0.9 });
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(size, PLAZA_TOP, size), [side, side, top, side, side, side]);
    plaza.position.y = PLAZA_TOP / 2;
    plaza.receiveShadow = true;
    boardGroup.add(plaza);

    // Árboles en los cuatro cuadrantes
    const trees = [[3.9, 3.85, 1.05], [4.45, 2.15, 0.78], [2.2, 4.5, 0.85]];
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], q) => {
        trees.forEach(([x, z, s], i) => {
            const t = createTree(s, q + i);
            t.position.set(sx * x, PLAZA_TOP, sz * z);
            t.rotation.y = q * 1.3 + i;
            boardGroup.add(t);
        });
        const bench = createBench();
        bench.position.set(sx * 2.45, PLAZA_TOP, sz * 2.45);
        bench.rotation.y = Math.atan2(-sx, -sz);
        boardGroup.add(bench);
    });
    [[0.62, 3.05], [-0.62, -3.05], [3.05, -0.62], [-3.05, 0.62]].forEach(([x, z]) => {
        const l = createLamp();
        l.position.set(x, PLAZA_TOP, z);
        boardGroup.add(l);
    });
}

// ================= TEXTURAS DE CADA CASILLA =================

function tileSignature(tile, state) {
    const b = tile.building;
    const golden = state.goldenTile === tile.index;
    if (!b) return `${tile.type}|free|${golden}`;
    return `${tile.type}|${b.type}|${b.owner}|${b.challenge?.id || b.challenge?.text}|${golden}`;
}

function ownerColorOf(state, name) {
    const p = state.players.find(pl => pl.name === name);
    return tonePlayerColor(p ? p.color : '#888888');
}

function setMap(material, canvas, rec, field) {
    const tex = canvasTexture(canvas);
    rec[field]?.dispose();
    rec[field] = tex;
    material.map = tex;
    material.needsUpdate = true;
    rec.curRot = null; // fuerza a reorientar
}

function refreshTileVisual(rec, tile, state) {
    const golden = state.goldenTile === tile.index;

    if (rec.lay.corner) {
        const info = CORNER_INFO[tile.type];
        setMap(rec.cornerMat, cornerCanvas({
            index: tile.index,
            title: info.title,
            sub: info.sub,
            glyph: info.glyph,
            style: TILE_STYLE[tile.type],
            cracked: tile.type === 'quake'
        }), rec, 'cornerTex');
        return;
    }

    if (tile.type === 'solar') {
        const b = tile.building;
        if (b) {
            const def = BUILDINGS[b.type];
            const cat = CATEGORY_STYLE[b.category] || CATEGORY_STYLE[def.category];
            const diff = DIFFICULTY_META[b.difficulty]?.label || '';
            setMap(rec.swMat, sidewalkCanvas({
                index: tile.index,
                street: tile.name,
                title: b.challenge?.text || def.name,
                footer: `${cat.label}${diff ? ' · ' + diff : ''}`,
                style: cat,
                golden
            }), rec, 'swTex');
            setMap(rec.lotMat, lotBuiltCanvas({ index: tile.index, ownerColor: ownerColorOf(state, b.owner) }), rec, 'lotTex');
        } else {
            setMap(rec.swMat, sidewalkCanvas({
                index: tile.index,
                street: tile.name,
                caption: `SOLAR Nº ${String(tile.index).padStart(2, '0')}`,
                title: tile.name,
                footer: 'Libre · desde 2 monedas',
                style: SIDEWALK
            }), rec, 'swTex');
            setMap(rec.lotMat, lotFreeCanvas({ index: tile.index }), rec, 'lotTex');
        }
        if (rec.saleSign) rec.saleSign.visible = !b;
        return;
    }

    const st = TILE_STYLE[tile.type];
    setMap(rec.swMat, sidewalkCanvas({
        index: tile.index,
        street: tile.name,
        caption: `CASILLA Nº ${String(tile.index).padStart(2, '0')}`,
        title: tile.type === 'raid' ? 'Redada policial' : 'Evento urbano',
        footer: tile.type === 'raid' ? 'Directo al calabozo' : 'Carta sorpresa',
        style: st
    }), rec, 'swTex');
    setMap(rec.lotMat, lotSpecialCanvas({ index: tile.index, style: st, glyph: FA_GLYPH[tile.icon] }), rec, 'lotTex');
}

/** Gira las texturas para que el texto se lea derecho desde donde está la cámara. */
function orientLabels() {
    const theta = camCurrent.theta;
    tiles.forEach(rec => {
        if (!rec) return;
        const r = rec.snap * Math.round((theta - rec.rho) / rec.snap);
        if (rec.curRot === r) return;
        rec.curRot = r;
        if (rec.swTex) rec.swTex.rotation = r;
        if (rec.lotTex) rec.lotTex.rotation = r;
        if (rec.cornerTex) rec.cornerTex.rotation = r;
    });
}

// ================= EDIFICIOS =================

const levelScale = lv => 0.85 + 0.05 * lv;

function createBuildingEntry(tile, state) {
    const b = tile.building;
    const rec = tiles[tile.index];
    const ownerColor = ownerColorOf(state, b.owner);
    let group;

    const png = getBuildingPngUrl(b.type);
    if (png) {
        group = new THREE.Group();
        const inner = new THREE.Group();
        group.add(inner);
        const tex = new THREE.TextureLoader().load(png);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
        sprite.scale.set(1.6, 1.8, 1);
        sprite.position.y = 0.95;
        inner.add(sprite);
        group.userData = { inner, height: 1.9 };
    } else {
        group = createBuildingModel(b.type, ownerColor, tile.index);
    }

    group.position.set(0, LOT_TOP, S / 2 + 0.12);
    group.rotation.y = Math.PI;
    rec.group.add(group);

    return {
        group,
        inner: group.userData.inner,
        height: group.userData.height,
        type: b.type,
        owner: b.owner,
        level: b.level,
        golden: false,
        coin: null,
        tag: null,
        tagHtml: ''
    };
}

function syncBuildings(state) {
    const seen = new Set();
    state.tiles.forEach(tile => {
        const b = tile.building;
        let entry = buildings.get(tile.index);

        if (entry && (!b || b.type !== entry.type || b.owner !== entry.owner)) {
            collapseBuilding(tile.index, entry);
            buildings.delete(tile.index);
            entry = null;
        }
        if (!b) return;
        seen.add(tile.index);

        if (!entry) {
            entry = createBuildingEntry(tile, state);
            buildings.set(tile.index, entry);
            animateBuild(entry, tile.index);
        } else if (b.level !== entry.level) {
            const up = b.level > entry.level;
            entry.level = b.level;
            if (up) animateUpgrade(entry);
            else animateDamage(entry);
        }

        const golden = state.goldenTile === tile.index;
        if (golden !== entry.golden) {
            entry.golden = golden;
            if (golden) {
                const coin = createCoin();
                coin.scale.set(1.7, 1.7, 1.7);
                coin.rotation.order = 'YXZ';   // de canto y girando sobre el eje vertical
                coin.rotation.x = Math.PI / 2;
                coin.material = coin.material.clone();
                coin.material.emissive = new THREE.Color('#6b4f10');
                coin.material.emissiveIntensity = 0.6;
                entry.group.add(coin);
                entry.coin = coin;
            } else if (entry.coin) {
                entry.group.remove(entry.coin);
                entry.coin.material.dispose();
                entry.coin = null;
            }
        }
        updateTag(entry, tile, state);
    });

    for (const [idx, entry] of buildings.entries()) {
        if (!seen.has(idx)) {
            collapseBuilding(idx, entry);
            buildings.delete(idx);
        }
    }
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function updateTag(entry, tile, state) {
    const overlay = document.getElementById('monopoly-3d-overlay');
    if (!overlay) return;
    if (!entry.tag) {
        entry.tag = document.createElement('div');
        entry.tag.className = 'mp3d-tag';
        overlay.appendChild(entry.tag);
    }
    const color = ownerColorOf(state, entry.owner);
    const lv = entry.level;
    const html =
        (entry.golden ? '<span class="mp3d-gold"><i class="fa-solid fa-crown"></i> Lotería</span>' : '') +
        `<span class="mp3d-chip"><span class="mp3d-dot" style="background:${color}"></span>` +
        `<span class="mp3d-name">${escapeHtml(entry.owner)}</span>` +
        `<span class="mp3d-lv lv-${lv}" title="Escudo ${ROMAN_LEVELS[lv]}">${ROMAN_LEVELS[lv] || lv}</span></span>`;
    if (html !== entry.tagHtml) {
        entry.tag.innerHTML = html;
        entry.tagHtml = html;
    }
    entry.tag.classList.toggle('is-golden', entry.golden);
}

// ================= ANIMACIONES =================

const easeOutCubic = u => 1 - Math.pow(1 - u, 3);
const easeInCubic = u => u * u * u;
const easeInOut = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOutBack = u => {
    const c1 = 1.6;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

function animate(duration, update, done, delay = 0) {
    anims.push({ t0: performance.now() + delay, duration, update, done });
}

function worldOf(obj, yOffset = 0) {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    v.y += yOffset;
    return v;
}

function animateBuild(entry, index) {
    const target = levelScale(entry.level);
    const inner = entry.inner;
    inner.scale.set(0.55, 0.01, 0.55);
    const pos = worldOf(entry.group, 0.05);
    puff(pos, { count: 16, radius: 0.9, color: '#cfc6b4', duration: 900 });
    animate(820, u => {
        const e = easeOutBack(u);
        const xz = 0.55 + 0.45 * easeOutCubic(u);
        inner.scale.set(xz, Math.max(0.01, e * target), xz);
        inner.rotation.y = (1 - easeOutCubic(u)) * 0.25;
    }, () => {
        inner.scale.set(1, target, 1);
        inner.rotation.y = 0;
        puff(worldOf(entry.group, 0.05), { count: 10, radius: 0.7, color: '#d8d0bf', duration: 600 });
    });
    void index;
}

function animateUpgrade(entry) {
    const inner = entry.inner;
    const from = inner.scale.y;
    const target = levelScale(entry.level);
    sparkle(worldOf(entry.group, 0.15));
    animate(650, u => {
        const bump = Math.sin(u * Math.PI) * 0.14 * (1 - u * 0.4);
        const base = from + (target - from) * easeOutCubic(u);
        inner.scale.set(1 + bump * 0.4, base + bump, 1 + bump * 0.4);
    }, () => inner.scale.set(1, target, 1));
}

function animateDamage(entry) {
    const inner = entry.inner;
    const from = inner.scale.y;
    const target = levelScale(entry.level);
    puff(worldOf(entry.group, 0.1), { count: 12, radius: 0.8, color: '#9a8f80', duration: 700 });
    debris(worldOf(entry.group, entry.height * 0.6), 6);
    animate(520, u => {
        const k = 1 - u;
        inner.position.x = (Math.random() - 0.5) * 0.12 * k;
        inner.position.z = (Math.random() - 0.5) * 0.12 * k;
        inner.rotation.z = (Math.random() - 0.5) * 0.06 * k;
        inner.scale.y = from + (target - from) * easeOutCubic(u);
    }, () => {
        inner.position.set(0, 0, 0);
        inner.rotation.z = 0;
        inner.scale.y = target;
    });
}

function collapseBuilding(index, entry) {
    const group = entry.group;
    const inner = entry.inner;
    const parent = group.parent;
    if (entry.tag) entry.tag.remove();
    const pos = worldOf(group, 0.1);
    puff(pos, { count: 26, radius: 1.3, color: '#8f8577', duration: 1200, up: 1.2 });
    debris(worldOf(group, entry.height * 0.5), 14);
    const tiltX = (Math.random() - 0.5) * 0.5;
    const tiltZ = (Math.random() - 0.5) * 0.5;
    const s0 = inner.scale.y;
    animate(900, u => {
        const e = easeInCubic(u);
        inner.scale.y = Math.max(0.02, s0 * (1 - e));
        inner.rotation.x = tiltX * e;
        inner.rotation.z = tiltZ * e;
        inner.position.x = (Math.random() - 0.5) * 0.08 * (1 - u);
    }, () => {
        if (parent) parent.remove(group);
        group.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    });
    void index;
}

let puffGeo = null;
function puff(pos, { count = 14, radius = 1, color = '#cfc6b4', duration = 900, up = 0.6 } = {}) {
    if (!scene) return;
    if (!puffGeo) puffGeo = new THREE.IcosahedronGeometry(0.14, 0);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 1, transparent: true, opacity: 0.85, depthWrite: false, flatShading: true });
    const g = new THREE.Group();
    g.position.copy(pos);
    const parts = [];
    for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(puffGeo, material);
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const sp = radius * (0.6 + Math.random() * 0.5);
        m.userData.v = { x: Math.cos(a) * sp, y: up * (0.4 + Math.random() * 0.8), z: Math.sin(a) * sp };
        m.userData.s = 0.6 + Math.random() * 0.9;
        g.add(m);
        parts.push(m);
    }
    scene.add(g);
    animate(duration, u => {
        const e = easeOutCubic(u);
        parts.forEach(m => {
            const v = m.userData.v;
            m.position.set(v.x * e, v.y * e, v.z * e);
            const s = m.userData.s * (0.6 + e * 1.1);
            m.scale.setScalar(s);
        });
        material.opacity = 0.85 * (1 - u);
    }, () => {
        scene?.remove(g);
        material.dispose();
    });
}

let debrisGeo = null;
function debris(pos, count = 10) {
    if (!scene) return;
    if (!debrisGeo) debrisGeo = new THREE.BoxGeometry(0.1, 0.07, 0.09);
    const material = new THREE.MeshStandardMaterial({ color: '#8b8173', roughness: 0.9, flatShading: true, transparent: true });
    const g = new THREE.Group();
    g.position.copy(pos);
    const parts = [];
    for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(debrisGeo, material);
        m.castShadow = true;
        const a = Math.random() * Math.PI * 2;
        const sp = 0.8 + Math.random() * 1.2;
        m.userData.v = { x: Math.cos(a) * sp, y: 1.5 + Math.random() * 1.5, z: Math.sin(a) * sp };
        m.userData.r = { x: Math.random() * 8, z: Math.random() * 8 };
        g.add(m);
        parts.push(m);
    }
    scene.add(g);
    const floor = -pos.y + LOT_TOP + 0.04;
    animate(950, u => {
        const t = u * 0.95;
        parts.forEach(m => {
            const v = m.userData.v;
            m.position.set(v.x * t, Math.max(floor, v.y * t - 4.9 * t * t), v.z * t);
            m.rotation.set(m.userData.r.x * t, 0, m.userData.r.z * t);
        });
        material.opacity = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
    }, () => {
        scene?.remove(g);
        material.dispose();
    });
}

function sparkle(pos) {
    if (!scene) return;
    const material = new THREE.MeshBasicMaterial({ color: '#f3d58a', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 48), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    scene.add(ring);
    animate(700, u => {
        const s = 1 + easeOutCubic(u) * 1.6;
        ring.scale.set(s, s, s);
        ring.position.y = pos.y + u * 0.6;
        material.opacity = 0.9 * (1 - u);
    }, () => {
        scene?.remove(ring);
        ring.geometry.dispose();
        material.dispose();
    });
}

// ================= FICHAS =================

function syncPawns(state, animPlayerName) {
    const names = new Set(state.players.map(p => p.name));
    for (const [name, entry] of pawns.entries()) {
        if (!names.has(name)) {
            boardGroup.remove(entry.group);
            pawns.delete(name);
        }
    }

    const byTile = new Map();
    state.players.forEach(p => {
        if (!byTile.has(p.pos)) byTile.set(p.pos, []);
        byTile.get(p.pos).push(p);
    });

    state.players.forEach(p => {
        let entry = pawns.get(p.name);
        const group = byTile.get(p.pos);
        const slot = pawnSlot(p.pos, group.indexOf(p), group.length);
        const target = new THREE.Vector3(slot.x, slot.y, slot.z);

        if (!entry) {
            const g = createPawn(tonePlayerColor(p.color));
            g.scale.setScalar(PAWN_SCALE);
            g.position.copy(target);
            boardGroup.add(g);
            entry = { group: g, inner: g.userData.inner, tile: p.pos, tween: null };
            pawns.set(p.name, entry);
            return;
        }

        const moved = entry.tile !== p.pos;
        const samePlace = entry.group.position.distanceTo(target) < 0.01 && !entry.tween;
        entry.tile = p.pos;
        if (samePlace) return;

        const from = entry.group.position.clone();
        const dist = from.distanceTo(target);
        if (p.name === animPlayerName && moved) {
            const long = dist > W * 1.9;
            entry.tween = { kind: 'hop', from, to: target, t0: performance.now(), dur: long ? 820 : 300, arc: long ? 2.6 : 0.62 };
        } else {
            entry.tween = { kind: 'slide', from, to: target, t0: performance.now(), dur: 240, arc: 0 };
        }
    });

    const cp = state.players[state.currentPlayerIdx];
    activePlayerName = cp ? cp.name : null;
}

function updatePawns(now) {
    for (const entry of pawns.values()) {
        const tw = entry.tween;
        if (!tw) continue;
        const land = tw.kind === 'hop' ? 140 : 0;
        const u = Math.min(1, (now - tw.t0) / tw.dur);
        const e = tw.kind === 'hop' ? easeInOut(u) : easeOutCubic(u);
        entry.group.position.lerpVectors(tw.from, tw.to, e);
        if (tw.kind === 'hop') {
            entry.group.position.y += Math.sin(Math.PI * u) * tw.arc;
            const stretch = Math.sin(Math.PI * u) * 0.14;
            entry.inner.scale.set(1 - stretch * 0.4, 1 + stretch, 1 - stretch * 0.4);
        }
        if (u >= 1) {
            const lu = land ? Math.min(1, (now - tw.t0 - tw.dur) / land) : 1;
            if (lu < 1) {
                // Aterrizaje: aplastado y vuelta a su forma
                const sq = Math.sin(Math.PI * lu) * 0.2;
                entry.inner.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
            } else {
                entry.group.position.copy(tw.to);
                entry.inner.scale.set(1, 1, 1);
                entry.tween = null;
            }
        }
    }

    // Aro bajo la ficha a la que le toca
    const active = activePlayerName ? pawns.get(activePlayerName) : null;
    if (activeRing) {
        activeRing.visible = !!active;
        if (active) {
            const p = active.group.position;
            const base = active.tween ? active.tween.to.y : p.y;
            activeRing.position.set(p.x, base + 0.012, p.z);
            const s = (1 + Math.sin(now * 0.005) * 0.08) * PAWN_SCALE;
            activeRing.scale.set(s, s, s);
            activeRing.material.opacity = 0.6 + Math.sin(now * 0.005) * 0.25;
        }
    }
}

// ================= BOTE CENTRAL =================

function syncPot(pot) {
    const want = Math.min(40, Math.max(0, pot));
    while (potCoins.length > want) {
        const c = potCoins.pop();
        boardGroup.remove(c);
    }
    while (potCoins.length < want) {
        const i = potCoins.length;
        const stack = i % 8;
        const level = Math.floor(i / 8);
        const a = stack * (Math.PI * 2 / 8) + 0.35;
        const c = createCoin();
        const x = Math.cos(a) * 1.62;
        const z = Math.sin(a) * 1.62;
        const y = PLAZA_TOP + 0.03 + level * 0.052;
        c.rotation.y = Math.random() * 3;
        c.position.set(x, y + 1.6, z);
        boardGroup.add(c);
        potCoins.push(c);
        animate(420, u => {
            const e = u < 0.75 ? (u / 0.75) ** 2 : 1 - Math.sin(((u - 0.75) / 0.25) * Math.PI) * 0.04;
            c.position.y = y + 1.6 * (1 - Math.min(1, e));
        }, () => { c.position.y = y; }, i * 25);
    }
}

// ================= SINCRONIZACIÓN CON EL ESTADO =================

/** El entorno (RoomEnvironment) da mucho relleno: se baja en todo menos en el cristal. */
function tameEnvironment() {
    if (!scene) return;
    scene.traverse(o => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
            if (!m || m.userData.envTamed || m.transmission > 0) return;
            if ('envMapIntensity' in m) m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.6);
            m.userData.envTamed = true;
        });
    });
}

export function syncBoard3D(state, animPlayerName = null) {
    if (!scene || !THREE) return;
    lastState = state;

    state.tiles.forEach(tile => {
        const rec = tiles[tile.index];
        if (!rec) return;
        const sig = tileSignature(tile, state);
        if (sig !== rec.sig) {
            rec.sig = sig;
            refreshTileVisual(rec, tile, state);
        }
    });

    syncBuildings(state);
    syncPot(state.pot);
    tameEnvironment();
    syncPawns(state, animPlayerName);
}

// ================= DADO EN LA BOLA DE CRISTAL =================

export function setDieClickHandler(fn) {
    dieClickHandler = typeof fn === 'function' ? fn : null;
    if (!dieClickHandler) setHover(false);
}

function targetDieQuaternion(value) {
    const n = new THREE.Vector3(...DIE_FACE_NORMALS[value]);
    const m = Math.abs(n.y) > 0.5 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const k = new THREE.Vector3().crossVectors(n, m);

    const center = worldOf(ball.die);
    const toCam = camera.position.clone().sub(center).normalize();
    // Un poco hacia arriba: queda más natural que mirando de frente a la cámara
    const N = toCam.clone().lerp(new THREE.Vector3(0, 1, 0), 0.25).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const U = up.clone().sub(N.clone().multiplyScalar(up.dot(N))).normalize();
    const K = new THREE.Vector3().crossVectors(N, U);

    const Ml = new THREE.Matrix4().makeBasis(n, m, k);
    const Mw = new THREE.Matrix4().makeBasis(N, U, K);
    const R = Mw.multiply(Ml.transpose());
    return new THREE.Quaternion().setFromRotationMatrix(R);
}

/** Hace girar el dado dentro de la bola y lo deja con `value` mirando a la cámara. */
export function rollDie3D(value) {
    if (!ball || !scene) return Promise.resolve();
    ball.rolledOnce = true;
    return new Promise(resolve => {
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        rollState = {
            t0: performance.now(),
            spin: 1150,
            settle: 420,
            value,
            axis,
            speed: 26 + Math.random() * 6,
            qStart: null,
            qTarget: null,
            resolve
        };
    });
}

function updateDie(now, dt) {
    if (!ball) return;
    const die = ball.die;
    const c = ball.center;

    if (rollState) {
        const t = now - rollState.t0;
        if (t < rollState.spin) {
            const u = t / rollState.spin;
            const w = rollState.speed * Math.pow(1 - u, 1.4) + 2;
            rollState.axis.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 3).normalize();
            die.rotateOnWorldAxis(rollState.axis, w * dt);
            const amp = 0.24 * (1 - u * 0.6);
            die.position.set(
                c.x + Math.sin(t * 0.021) * amp,
                c.y + Math.abs(Math.sin(t * 0.017)) * amp * 1.2 - amp * 0.3,
                c.z + Math.cos(t * 0.019) * amp
            );
            ball.light.intensity = 6 + Math.sin(t * 0.03) * 2;
            ball.halo.material.opacity = 0.16 + Math.sin(t * 0.02) * 0.06;
        } else {
            if (!rollState.qStart) {
                rollState.qStart = die.quaternion.clone();
                rollState.qTarget = targetDieQuaternion(rollState.value);
                rollState.pStart = die.position.clone();
            }
            const u = Math.min(1, (t - rollState.spin) / rollState.settle);
            const e = easeOutBack(u);
            die.quaternion.slerpQuaternions(rollState.qStart, rollState.qTarget, Math.min(1.08, e));
            die.position.lerpVectors(rollState.pStart, c, easeOutCubic(u));
            ball.light.intensity = 4 + (1 - u) * 2;
            ball.halo.material.opacity = 0.16 * (1 - u);
            if (u >= 1) {
                die.quaternion.copy(rollState.qTarget);
                const done = rollState.resolve;
                rollState = null;
                ball.halo.material.opacity = 0;
                setTimeout(done, 260);
            }
        }
        return;
    }

    // Reposo: flota suave; antes de la primera tirada además gira despacio
    die.position.y = c.y + Math.sin(now * 0.0016) * 0.05;
    if (!ball.rolledOnce) die.rotateOnWorldAxis(new THREE.Vector3(0.3, 1, 0.1).normalize(), dt * 0.5);
    const glow = hoverBall && dieClickHandler ? 0.14 + Math.sin(now * 0.006) * 0.04 : 0;
    ball.halo.material.opacity += (glow - ball.halo.material.opacity) * 0.15;
    ball.light.intensity += ((dieClickHandler ? 4.5 + Math.sin(now * 0.003) * 0.8 : 3.2) - ball.light.intensity) * 0.1;
}

// ================= ENTRADA (CÁMARA Y CLIC EN LA BOLA) =================

function setHover(on) {
    hoverBall = on;
    const vp = document.getElementById('monopoly-viewport');
    if (vp) vp.classList.toggle('is-ball-hover', on && !!dieClickHandler);
}

function hitsBall(clientX, clientY) {
    if (!ball || !camera || !renderer) return false;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects([ball.glass, ball.die], false).length > 0;
}

function bindPointer(viewport) {
    if (viewport.dataset.orbitBound) return;
    viewport.dataset.orbitBound = 'true';

    const isUi = t => t instanceof Element && !!t.closest('.mp-ui, button, a, input');

    viewport.addEventListener('pointerdown', e => {
        if (isUi(e.target)) return;
        pointer = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, id: e.pointerId };
        viewport.setPointerCapture?.(e.pointerId);
    });

    viewport.addEventListener('pointermove', e => {
        if (pointer) {
            const dx = e.clientX - pointer.lastX;
            const dy = e.clientY - pointer.lastY;
            pointer.lastX = e.clientX;
            pointer.lastY = e.clientY;
            if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6) pointer.moved = true;
            if (pointer.moved) {
                viewport.classList.add('is-orbiting');
                camTarget.theta -= dx * 0.0072;
                camTarget.phi = Math.max(0.35, Math.min(1.22, camTarget.phi - dy * 0.0055));
            }
            return;
        }
        if (isUi(e.target)) { if (hoverBall) setHover(false); return; }
        const h = !!dieClickHandler && hitsBall(e.clientX, e.clientY);
        if (h !== hoverBall) setHover(h);
    });

    const end = e => {
        if (!pointer) return;
        const click = !pointer.moved;
        pointer = null;
        viewport.classList.remove('is-orbiting');
        if (click && e.type === 'pointerup' && dieClickHandler && hitsBall(e.clientX, e.clientY)) {
            const fn = dieClickHandler;
            fn();
        }
    };
    viewport.addEventListener('pointerup', end);
    viewport.addEventListener('pointercancel', end);
    viewport.addEventListener('pointerleave', () => { if (!pointer && hoverBall) setHover(false); });

    viewport.addEventListener('wheel', e => {
        if (isUi(e.target)) return;
        e.preventDefault();
        zoom = Math.max(0.5, Math.min(1.45, zoom * (1 + e.deltaY * 0.0011)));
        camTarget.radius = fitRadius * zoom;
    }, { passive: false });
}

export function triggerEarthquake3D() {
    quakeUntil = performance.now() + 1100;
}

// ================= BUCLE DE RENDER =================

function startRenderLoop(isActiveFn) {
    if (rafId) cancelAnimationFrame(rafId);
    let last = performance.now();

    const tick = now => {
        if (!renderer || !scene || !isActiveFn()) {
            rafId = null;
            return;
        }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;

        const k = 1 - Math.pow(0.0008, dt);
        camCurrent.theta += (camTarget.theta - camCurrent.theta) * k;
        camCurrent.phi += (camTarget.phi - camCurrent.phi) * k;
        camCurrent.radius += (camTarget.radius - camCurrent.radius) * k;
        placeCamera(camera, camCurrent.theta, camCurrent.phi, camCurrent.radius);

        if (now < quakeUntil) {
            const decay = (quakeUntil - now) / 1100;
            boardGroup.position.set(
                (Math.random() - 0.5) * 0.4 * decay,
                (Math.random() - 0.5) * 0.12 * decay,
                (Math.random() - 0.5) * 0.4 * decay
            );
        } else if (boardGroup.position.lengthSq() > 0) {
            boardGroup.position.set(0, 0, 0);
        }

        // Animaciones con duración
        if (anims.length) {
            // Las que se crean dentro de un done() van al array nuevo y se suman al final
            const list = anims;
            anims = [];
            const keep = [];
            for (const a of list) {
                if (now < a.t0) { keep.push(a); continue; }
                const u = Math.min(1, (now - a.t0) / a.duration);
                a.update(u);
                if (u >= 1) a.done?.();
                else keep.push(a);
            }
            anims = keep.concat(anims);
        }

        updatePawns(now);
        updateDie(now, dt);
        updateProps(now);
        orientLabels();

        renderer.render(scene, camera);
        updateOverlays();

        rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
}

function updateProps(now) {
    props.forEach(p => {
        const ud = p.userData;
        if (ud.spin) {
            ud.spin.rotation.y = now * 0.0012;
            ud.spin.position.y = 0.62 + Math.sin(now * 0.002) * 0.06;
        }
        if (ud.sirens) {
            const on = Math.floor(now / 380) % 2 === 0;
            ud.sirens[0].emissiveIntensity = on ? 1.6 : 0.1;
            ud.sirens[1].emissiveIntensity = on ? 0.1 : 1.6;
        }
        if (ud.wave) {
            const pos = ud.wave.geometry.attributes.position;
            const base = ud.waveBase;
            for (let i = 0; i < pos.count; i++) {
                const x = base[i * 3];
                const amp = (x + 0.31) / 0.62;
                pos.array[i * 3 + 2] = Math.sin(now * 0.004 + x * 9) * 0.05 * amp;
            }
            pos.needsUpdate = true;
        }
    });
    for (const entry of buildings.values()) {
        if (entry.coin) {
            entry.coin.rotation.y = now * 0.003;
            entry.coin.position.y = entry.height * entry.inner.scale.y + 0.55 + Math.sin(now * 0.003) * 0.06;
        }
    }
}

const projV = { v: null };
function updateOverlays() {
    const vp = document.getElementById('monopoly-viewport');
    if (!vp || !camera) return;
    const w = vp.clientWidth;
    const h = vp.clientHeight;
    if (!w || !h) return;
    if (!projV.v) projV.v = new THREE.Vector3();
    const v = projV.v;

    for (const entry of buildings.values()) {
        if (!entry.tag) continue;
        entry.group.getWorldPosition(v);
        v.y += entry.height * entry.inner.scale.y + (entry.golden ? 0.95 : 0.3);
        v.project(camera);
        if (v.z > 1) { entry.tag.style.opacity = '0'; continue; }
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        entry.tag.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
        entry.tag.style.opacity = '';
    }

    // Posición de la bola en pantalla: el aviso de "tira el dado" va justo debajo
    if (ball) {
        const t = camCurrent.theta;
        v.set(Math.sin(t) * 1.1 * BALL_SCALE, PLAZA_TOP, Math.cos(t) * 1.1 * BALL_SCALE).project(camera);
        const y = Math.round((-v.y * 0.5 + 0.5) * h);
        v.set(0, PLAZA_TOP + (ball.center.y + ball.radius + 0.15) * BALL_SCALE, 0).project(camera);
        const top = Math.round((-v.y * 0.5 + 0.5) * h);
        if (y !== lastCssBall.y || top !== lastCssBall.top) {
            lastCssBall = { y, top };
            vp.style.setProperty('--mp-ball-y', `${y}px`);
            vp.style.setProperty('--mp-ball-top', `${top}px`);
        }
    }
}

// ================= MINIATURAS DE EDIFICIOS =================

/** Render del edificio (para el selector de construcción). Devuelve un dataURL o null. */
export function getBuildingThumbnail(type) {
    if (thumbCache[type]) return thumbCache[type];
    if (!THREE || !renderer) return null;
    try {
        const size = 220;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.setClearColor(0x000000, 0);
        const sc = new THREE.Scene();
        if (addons.RoomEnvironment) {
            const pm = new THREE.PMREMGenerator(r);
            sc.environment = pm.fromScene(new addons.RoomEnvironment(r), 0.04).texture;
            pm.dispose();
        }
        sc.add(new THREE.HemisphereLight('#f1efe9', '#5d5247', 0.4));
        const key = new THREE.DirectionalLight('#fff0dc', 2.0);
        key.position.set(4, 7, 5);
        sc.add(key);

        Object.keys(BUILDINGS).forEach(t => {
            if (thumbCache[t]) return;
            const model = createBuildingModel(t, '#8b8378', 3);
            const hgt = model.userData.height;
            model.rotation.y = -0.55;
            sc.add(model);
            const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
            const dist = 3.4 + hgt * 1.2;
            cam.position.set(0, hgt * 0.55 + dist * 0.45, dist);
            cam.lookAt(0, hgt * 0.42, 0);
            r.render(sc, cam);
            thumbCache[t] = canvas.toDataURL('image/png');
            sc.remove(model);
            model.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
        });
        sc.environment?.dispose();
        r.dispose();
        r.forceContextLoss?.();
    } catch (err) {
        console.warn('No se pudieron generar las miniaturas:', err);
        return null;
    }
    return thumbCache[type] || null;
}
