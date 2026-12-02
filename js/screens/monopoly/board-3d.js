import { BUILDINGS, ROMAN_LEVELS } from './state.js';
import { getBuildingPngUrl } from './buildings.js';

const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const TILE_STEP = 2.32;       // separación generosa entre casillas (antes apretadas)
const TILE_SIZE = 2.02;
const BOARD_SPAN = TILE_STEP * 6 + TILE_SIZE + 2.1; // ~18.04
const BOARD_Y = 0;

let THREE = null;
let threeLoadPromise = null;

let renderer = null;
let scene = null;
let camera = null;
let boardGroup = null;
let dynamicGroup = null;
let potGroup = null;
let dieMesh = null;

let tileMeshes = [];
let tileTopTextures = [];
let pawnMeshes = new Map();     // playerName -> { group, curPos, hop? }
let buildingAnchors = [];       // [{ index, worldPos, building, ownerColor, isGolden }]

// Cámara orbital suave
const DEFAULT_CAM = { theta: Math.PI * 0.25, phi: 0.94, radius: 25.4 };
let camTarget = { ...DEFAULT_CAM };
let camCurrent = { ...DEFAULT_CAM };
let isOrbiting = false;
let lastPointer = { x: 0, y: 0 };

let rafId = null;
let quakeUntil = 0;
let dieSpinState = null;
let pngTextureCache = {};

/** Coordenadas 3D (x, z) en el perímetro 7x7 alrededor del origen (0, 0). */
export function tileWorldXZ(index) {
    let row = 0;
    let col = 0;
    if (index <= 6) {
        row = 0; col = index;
    } else if (index <= 12) {
        row = index - 6; col = 6;
    } else if (index <= 18) {
        row = 6; col = 6 - (index - 12);
    } else {
        row = 6 - (index - 18); col = 0;
    }
    return {
        x: (col - 3) * TILE_STEP,
        z: (row - 3) * TILE_STEP
    };
}

function loadThree() {
    if (THREE) return Promise.resolve(THREE);
    if (!threeLoadPromise) {
        threeLoadPromise = import(THREE_CDN).then(mod => {
            THREE = mod;
            return THREE;
        });
    }
    return threeLoadPromise;
}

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

    if (renderer) {
        disposeBoard3D();
    }

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(40, 1, 0.5, 120);
    camTarget = { ...DEFAULT_CAM };
    camCurrent = { ...DEFAULT_CAM };
    applyCamera();

    // Iluminación cálida de juego de mesa
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x6b4a2b, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e5, 1.45);
    sun.position.set(14, 24, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 60;
    const d = 14;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xdbeafe, 0.45);
    fill.position.set(-12, 10, -10);
    scene.add(fill);

    boardGroup = new THREE.Group();
    scene.add(boardGroup);

    buildTabletopBase(state);

    dynamicGroup = new THREE.Group();
    boardGroup.add(dynamicGroup);

    potGroup = new THREE.Group();
    boardGroup.add(potGroup);

    buildCentralDie();
    bindOrbitControls(viewport);
    resizeBoard3D();

    syncBoard3D(state);
    startRenderLoop(isActiveFn);
    return true;
}

export function disposeBoard3D() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    pawnMeshes.clear();
    tileMeshes = [];
    tileTopTextures.forEach(t => t.dispose());
    tileTopTextures = [];
    buildingAnchors = [];
    if (renderer) {
        renderer.dispose();
        renderer = null;
    }
    scene = null;
    camera = null;
}

export function resetCamera3D() {
    camTarget = { ...DEFAULT_CAM };
}

export function resizeBoard3D() {
    if (!renderer || !camera) return;
    const vp = document.getElementById('monopoly-viewport');
    if (!vp) return;
    const w = Math.max(200, vp.clientWidth);
    const h = Math.max(200, vp.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
}

function applyCamera() {
    if (!camera) return;
    const { theta, phi, radius } = camCurrent;
    camera.position.set(
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(0, 0.35, 0);
}

function bindOrbitControls(viewport) {
    if (viewport.dataset.orbitBound) return;
    viewport.dataset.orbitBound = 'true';

    viewport.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        isOrbiting = true;
        lastPointer = { x: e.clientX, y: e.clientY };
        viewport.setPointerCapture?.(e.pointerId);
    });

    viewport.addEventListener('pointermove', e => {
        if (!isOrbiting) return;
        const dx = e.clientX - lastPointer.x;
        const dy = e.clientY - lastPointer.y;
        lastPointer = { x: e.clientX, y: e.clientY };

        camTarget.theta -= dx * 0.0075;
        camTarget.phi = Math.max(0.45, Math.min(1.25, camTarget.phi - dy * 0.006));
    });

    const stop = () => { isOrbiting = false; };
    viewport.addEventListener('pointerup', stop);
    viewport.addEventListener('pointercancel', stop);

    viewport.addEventListener('wheel', e => {
        e.preventDefault();
        camTarget.radius = Math.max(14.5, Math.min(32, camTarget.radius + e.deltaY * 0.012));
    }, { passive: false });
}

// ================= TABLERO DE MADERA Y CASILLAS =================

function buildTabletopBase(state) {
    // 1. Base gruesa de caoba (como la imagen de referencia)
    const woodMat = new THREE.MeshStandardMaterial({
        color: 0x8b3e16,
        roughness: 0.42,
        metalness: 0.08
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
        color: 0x5c2409,
        roughness: 0.5,
        metalness: 0.05
    });
    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xf7d046,
        roughness: 0.28,
        metalness: 0.78
    });

    const base = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SPAN, 0.95, BOARD_SPAN),
        woodMat
    );
    base.position.y = -0.48;
    base.receiveShadow = true;
    base.castShadow = true;
    boardGroup.add(base);

    // Moldura interior rebajada
    const innerMoat = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SPAN - 4.8, 0.06, BOARD_SPAN - 4.8),
        darkWoodMat
    );
    innerMoat.position.y = 0.01;
    innerMoat.receiveShadow = true;
    boardGroup.add(innerMoat);

    // 4 esquineras doradas de latón (como el Monopoly 3D)
    const half = BOARD_SPAN / 2;
    const capSize = 1.65;
    [
        [-1, -1], [1, -1], [1, 1], [-1, 1]
    ].forEach(([sx, sz]) => {
        const cap = new THREE.Mesh(
            new THREE.BoxGeometry(capSize, 1.04, capSize),
            goldMat
        );
        cap.position.set(sx * (half - capSize / 2 + 0.08), -0.46, sz * (half - capSize / 2 + 0.08));
        cap.castShadow = true;
        cap.receiveShadow = true;
        boardGroup.add(cap);
    });

    // 2. Plaza central elevada color marfil con medallón dorado
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0xf6eedb, roughness: 0.72 });
    const plaza = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.28, 9.6),
        plazaMat
    );
    plaza.position.y = 0.14;
    plaza.receiveShadow = true;
    plaza.castShadow = true;
    boardGroup.add(plaza);

    const plazaFrame = new THREE.Mesh(
        new THREE.BoxGeometry(10.0, 0.16, 10.0),
        goldMat
    );
    plazaFrame.position.y = 0.08;
    plazaFrame.receiveShadow = true;
    boardGroup.add(plazaFrame);

    // Medallón central para el Bote Central y el dado
    const medMat = new THREE.MeshStandardMaterial({ color: 0xe6d6b3, roughness: 0.65 });
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.12, 32), medMat);
    medallion.position.y = 0.31;
    medallion.receiveShadow = true;
    boardGroup.add(medallion);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.09, 10, 36), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.36;
    boardGroup.add(ring);

    // 3. Las 24 casillas exteriores
    state.tiles.forEach(tile => {
        const { x, z } = tileWorldXZ(tile.index);
        const tex = makeTileTexture(tile, false);
        tileTopTextures[tile.index] = tex;

        const sideMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });
        const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(TILE_SIZE, 0.18, TILE_SIZE),
            [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
        );
        mesh.position.set(x, BOARD_Y + 0.09, z);
        mesh.receiveShadow = true;
        mesh.castShadow = true;

        // Rotamos la cara superior hacia el centro del tablero según el lado
        if (tile.index >= 7 && tile.index <= 11) mesh.rotation.y = -Math.PI / 2;
        else if (tile.index >= 13 && tile.index <= 17) mesh.rotation.y = Math.PI;
        else if (tile.index >= 19 && tile.index <= 23) mesh.rotation.y = Math.PI / 2;

        boardGroup.add(mesh);
        tileMeshes[tile.index] = mesh;
    });
}

function makeTileTexture(tile, isGolden) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    const bgMap = {
        start: '#b7f7c2',
        shop:  '#a6dcff',
        jail:  '#d2d4df',
        quake: '#ffad96',
        raid:  '#ff94a8',
        event: '#dec2ff',
        solar: '#fdfbf4'
    };

    ctx.fillStyle = isGolden ? '#ffe566' : (bgMap[tile.type] || '#ffffff');
    ctx.fillRect(0, 0, 256, 256);

    // Borde cartoon
    ctx.strokeStyle = isGolden ? '#6b4a00' : '#111111';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);

    // Franja superior de color si es solar con edificio
    if (tile.type === 'solar' && tile.building) {
        const def = BUILDINGS[tile.building.type];
        ctx.fillStyle = def.color;
        ctx.fillRect(14, 14, 228, 48);
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(14, 62);
        ctx.lineTo(242, 62);
        ctx.stroke();
    }

    // Número de casilla
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(22, 22, 46, 34, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#111111';
    ctx.font = 'bold 24px "Fredoka One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(tile.index), 45, 40);

    // Texto y emblema de la casilla
    const glyphMap = {
        start: '🏁',
        shop:  '🔧',
        jail:  '⛓️',
        quake: '💥',
        raid:  '🚔',
        event: '⚡'
    };

    if (glyphMap[tile.type]) {
        ctx.font = '56px sans-serif';
        ctx.fillText(glyphMap[tile.type], 128, 108);
    }

    ctx.fillStyle = '#111111';
    ctx.font = 'bold 26px "Fredoka One", sans-serif';
    const label = tile.type === 'solar' ? tile.name : tile.short;
    ctx.fillText(label.slice(0, 14), 128, tile.building ? 216 : 162);

    if (tile.sub) {
        ctx.font = 'bold 20px "Fredoka One", sans-serif';
        ctx.fillStyle = '#333333';
        ctx.fillText(tile.sub, 128, 198);
    } else if (tile.type === 'solar' && !tile.building) {
        ctx.font = 'bold 18px "Fredoka One", sans-serif';
        ctx.fillStyle = '#667085';
        ctx.fillText('SOLAR LIBRE', 128, 198);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// ================= EDIFICIOS 3D EN MINIATURA =================

function createBuilding3D(tile, ownerColor) {
    const group = new THREE.Group();
    const b = tile.building;
    const def = BUILDINGS[b.type];

    // Plinto con el color del propietario
    const ownerMat = new THREE.MeshStandardMaterial({ color: ownerColor, roughness: 0.4 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 1.56), ownerMat);
    plinth.position.y = 0.07;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const pngUrl = getBuildingPngUrl(b.type);
    if (pngUrl) {
        if (!pngTextureCache[b.type]) {
            const loader = new THREE.TextureLoader();
            pngTextureCache[b.type] = loader.load(pngUrl);
            pngTextureCache[b.type].colorSpace = THREE.SRGBColorSpace;
        }
        const card = new THREE.Mesh(
            new THREE.PlaneGeometry(1.4, 1.6),
            new THREE.MeshStandardMaterial({
                map: pngTextureCache[b.type],
                transparent: true,
                side: THREE.DoubleSide,
                roughness: 0.5
            })
        );
        card.position.y = 0.94;
        card.castShadow = true;
        group.add(card);
        return group;
    }

    // Modelos 3D detallados por tipo de edificio
    if (b.type === 'bar') {
        buildBarMesh(group);
    } else if (b.type === 'striptease') {
        buildClubMesh(group);
    } else {
        buildBloqueMesh(group);
    }

    // Orientamos el edificio mirando hacia el centro del tablero
    if (tile.index >= 7 && tile.index <= 11) group.rotation.y = -Math.PI / 2;
    else if (tile.index >= 13 && tile.index <= 17) group.rotation.y = Math.PI;
    else if (tile.index >= 19 && tile.index <= 23) group.rotation.y = Math.PI / 2;

    // Escala ligera extra según nivel (IV y V lucen más imponentes)
    const scaleBoost = 1 + (b.level - 3) * 0.05;
    group.scale.set(1, Math.max(0.9, scaleBoost), 1);

    // Anillo dorado alrededor de la base si es nivel V
    if (b.level === 5) {
        const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.86, 0.05, 8, 24),
            new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.7, roughness: 0.25 })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 0.16;
        group.add(halo);
    }

    void def;
    return group;
}

function buildBarMesh(group) {
    const wall = new THREE.MeshStandardMaterial({ color: 0xffe49e, roughness: 0.6 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x7c3e16, roughness: 0.6 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.5 });
    const red = new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.5 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0x664400, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.9, 1.05), wall);
    body.position.y = 0.59;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Tejado a dos aguas (prisma)
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.55, 4), roof);
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.position.y = 1.31;
    roofMesh.castShadow = true;
    group.add(roofMesh);

    // Toldo frontal de bar
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.36), red);
    awning.position.set(0, 0.72, 0.62);
    awning.rotation.x = 0.35;
    awning.castShadow = true;
    group.add(awning);

    // Puerta
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.06), wood);
    door.position.set(0, 0.36, 0.53);
    group.add(door);

    // Cartel dorado de jarra arriba
    const sign = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.32, 12), gold);
    sign.position.set(0.32, 1.35, 0.25);
    sign.castShadow = true;
    group.add(sign);
}

function buildClubMesh(group) {
    const wall = new THREE.MeshStandardMaterial({ color: 0x3b1332, roughness: 0.45 });
    const neonPink = new THREE.MeshStandardMaterial({ color: 0xff3d9a, emissive: 0x801040, roughness: 0.25 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.6, roughness: 0.3 });
    const crimson = new THREE.MeshStandardMaterial({ color: 0xc9184a, roughness: 0.4 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.08, 1.15), wall);
    base.position.y = 0.68;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Marquesina escalonada Art-Deco
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 1.24), crimson);
    marquee.position.y = 1.3;
    marquee.castShadow = true;
    group.add(marquee);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.72), neonPink);
    crown.position.y = 1.54;
    crown.castShadow = true;
    group.add(crown);

    // Letras/luz VIP frontal
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.1), gold);
    signBoard.position.set(0, 1.05, 0.6);
    group.add(signBoard);

    const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.44), crimson);
    carpet.position.set(0, 0.16, 0.68);
    group.add(carpet);
}

function buildBloqueMesh(group) {
    const concrete = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.78 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
    const litWin = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0x665000, roughness: 0.3 });
    const redLight = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x990000, roughness: 0.2 });

    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.78, 1.12), concrete);
    tower.position.y = 1.03;
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    // Cornisa superior
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 1.2), darkTrim);
    roof.position.y = 1.97;
    roof.castShadow = true;
    group.add(roof);

    // Ventanas iluminadas en las 3 alturas
    [-0.32, 0.32].forEach(wx => {
        [0.52, 1.02, 1.52].forEach((wy, idx) => {
            const mat = (idx === 1 && wx > 0) ? darkTrim : litWin;
            const winF = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.06), mat);
            winF.position.set(wx, wy, 0.57);
            group.add(winF);

            const winS = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.26), mat);
            winS.position.set(0.6, wy, wx * 0.85);
            group.add(winS);
        });
    });

    // Antena y depósito en la azotea
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.32, 10), darkTrim);
    tank.position.set(-0.26, 2.2, -0.18);
    tank.castShadow = true;
    group.add(tank);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.6, 8), darkTrim);
    antenna.position.set(0.28, 2.32, 0.2);
    group.add(antenna);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), redLight);
    beacon.position.set(0.28, 2.63, 0.2);
    group.add(beacon);
}

// ================= FICHAS, BOTE CENTRAL Y DADO =================

function buildCentralDie() {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.35, metalness: 0.15 });
    dieMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), goldMat);
    dieMesh.position.set(0, 0.86, 0);
    dieMesh.castShadow = true;
    dieMesh.visible = false;
    boardGroup.add(dieMesh);
}

export function triggerDie3DAnimation() {
    if (!dieMesh) return;
    dieMesh.visible = true;
    dieSpinState = {
        start: performance.now(),
        duration: 780
    };
}

export function hideDie3D() {
    if (dieMesh) dieMesh.visible = false;
    dieSpinState = null;
}

export function triggerEarthquake3D() {
    quakeUntil = performance.now() + 750;
}

function createPawnMesh(player) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(player.color),
        roughness: 0.28,
        metalness: 0.18
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 18), darkMat);
    base.position.y = 0.06;
    base.castShadow = true;
    group.add(base);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 0.56, 18), mat);
    body.position.y = 0.38;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 16), mat);
    head.position.y = 0.76;
    head.castShadow = true;
    group.add(head);

    return group;
}

function syncPotCoins3D(pot) {
    if (!potGroup || !THREE) return;
    while (potGroup.children.length) {
        const c = potGroup.children.pop();
        c.geometry?.dispose();
    }
    const visible = Math.min(24, pot);
    const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 14);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.75, roughness: 0.25 });

    for (let i = 0; i < visible; i++) {
        const stack = i % 4;
        const level = Math.floor(i / 4);
        const angle = (stack / 4) * Math.PI * 2 + 0.4;
        const coin = new THREE.Mesh(coinGeo, coinMat);
        coin.position.set(Math.cos(angle) * 1.15, 0.41 + level * 0.085, Math.sin(angle) * 1.15);
        coin.castShadow = true;
        potGroup.add(coin);
    }
}

export function syncBoard3D(state, animPlayerName = null) {
    if (!scene || !THREE) return;

    // 1. Actualizar textura de cada casilla (solar libre vs construido vs dorada)
    state.tiles.forEach(tile => {
        const mesh = tileMeshes[tile.index];
        if (!mesh) return;
        const isGolden = state.goldenTile === tile.index;
        const nextTex = makeTileTexture(tile, isGolden);
        tileTopTextures[tile.index]?.dispose();
        tileTopTextures[tile.index] = nextTex;
        mesh.material[2].map = nextTex;
        mesh.material[2].emissive = new THREE.Color(isGolden ? 0x664400 : 0x000000);
        mesh.material[2].needsUpdate = true;
    });

    // 2. Reconstruir edificios 3D + anclas para los escudos romanos proyectados
    while (dynamicGroup.children.length) {
        dynamicGroup.remove(dynamicGroup.children[0]);
    }
    buildingAnchors = [];

    state.tiles.forEach(tile => {
        if (!tile.building) return;
        const owner = state.players.find(p => p.name === tile.building.owner);
        const ownerColor = owner ? owner.color : '#888888';
        const { x, z } = tileWorldXZ(tile.index);

        const bGroup = createBuilding3D(tile, ownerColor);
        bGroup.position.set(x, BOARD_Y + 0.18, z);
        dynamicGroup.add(bGroup);

        const topHeight = tile.building.type === 'bloque' ? 2.85 : (tile.building.type === 'striptease' ? 2.15 : 1.95);
        buildingAnchors.push({
            index: tile.index,
            worldPos: new THREE.Vector3(x, BOARD_Y + topHeight, z),
            building: tile.building,
            ownerColor,
            isGolden: state.goldenTile === tile.index
        });
    });

    // 3. Monedas del Bote Central
    syncPotCoins3D(state.pot);

    // 4. Fichas de los jugadores (con salto parabólico cuando avanzan)
    const activeNames = new Set(state.players.map(p => p.name));
    for (const [name, entry] of pawnMeshes.entries()) {
        if (!activeNames.has(name)) {
            boardGroup.remove(entry.group);
            pawnMeshes.delete(name);
        }
    }

    state.players.forEach(p => {
        let entry = pawnMeshes.get(p.name);
        if (!entry) {
            const g = createPawnMesh(p);
            boardGroup.add(g);
            entry = { group: g, fromPos: null, toPos: null, hopStart: 0, curTile: p.pos };
            pawnMeshes.set(p.name, entry);
        }

        const sameTilePlayers = state.players.filter(o => o.pos === p.pos);
        const idxOnTile = sameTilePlayers.findIndex(o => o.name === p.name);
        const { x, z } = tileWorldXZ(p.pos);

        // Si hay un edificio en la casilla, colocamos las fichas alrededor del borde de la casilla
        const hasBld = !!state.tiles[p.pos]?.building;
        const angle = (idxOnTile / Math.max(1, sameTilePlayers.length)) * Math.PI * 2 + 0.55;
        const spread = sameTilePlayers.length > 1 || hasBld ? (hasBld ? 0.72 : 0.42) : 0;
        const targetVec = new THREE.Vector3(
            x + Math.cos(angle) * spread,
            BOARD_Y + 0.18,
            z + Math.sin(angle) * spread
        );

        if (p.name === animPlayerName && entry.curTile !== p.pos) {
            entry.fromPos = entry.group.position.clone();
            entry.toPos = targetVec;
            entry.hopStart = performance.now();
        } else {
            entry.fromPos = null;
            entry.toPos = null;
            entry.group.position.copy(targetVec);
        }
        entry.curTile = p.pos;
    });
}

// ================= BUCLE 3D Y ESCUDOS PROYECTADOS =================

function startRenderLoop(isActiveFn) {
    if (rafId) cancelAnimationFrame(rafId);

    const tick = now => {
        if (!renderer || !isActiveFn()) {
            rafId = null;
            return;
        }

        // Suavizado de cámara
        camCurrent.theta += (camTarget.theta - camCurrent.theta) * 0.14;
        camCurrent.phi += (camTarget.phi - camCurrent.phi) * 0.14;
        camCurrent.radius += (camTarget.radius - camCurrent.radius) * 0.14;
        applyCamera();

        // Sacudida 3D de Terremoto
        if (now < quakeUntil) {
            const decay = (quakeUntil - now) / 750;
            boardGroup.position.set(
                (Math.random() - 0.5) * 0.45 * decay,
                (Math.random() - 0.5) * 0.2 * decay,
                (Math.random() - 0.5) * 0.45 * decay
            );
        } else {
            boardGroup.position.set(0, 0, 0);
        }

        // Animación del dado central 3D
        if (dieMesh && dieMesh.visible && dieSpinState) {
            const u = Math.min(1, (now - dieSpinState.start) / dieSpinState.duration);
            dieMesh.position.y = 0.86 + Math.sin(u * Math.PI) * 2.2;
            dieMesh.rotation.x += 0.25;
            dieMesh.rotation.y += 0.31;
            dieMesh.rotation.z += 0.19;
            if (u >= 1) dieSpinState = null;
        }

        // Saltos parabólicos de las fichas
        for (const entry of pawnMeshes.values()) {
            if (entry.fromPos && entry.toPos) {
                const u = Math.min(1, (now - entry.hopStart) / 220);
                entry.group.position.lerpVectors(entry.fromPos, entry.toPos, u);
                entry.group.position.y += Math.sin(u * Math.PI) * 0.95;
                if (u >= 1) {
                    entry.group.position.copy(entry.toPos);
                    entry.fromPos = null;
                    entry.toPos = null;
                }
            }
        }

        renderer.render(scene, camera);
        updateProjectedOverlays();

        rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
}

function updateProjectedOverlays() {
    const overlay = document.getElementById('monopoly-3d-overlay');
    const vp = document.getElementById('monopoly-viewport');
    if (!overlay || !vp || !camera) return;

    const w = vp.clientWidth;
    const h = vp.clientHeight;
    if (!w || !h) return;

    // Reutilizamos nodos por índice de casilla
    const wanted = new Set(buildingAnchors.map(a => String(a.index)));
    Array.from(overlay.children).forEach(ch => {
        if (!wanted.has(ch.dataset.tile)) ch.remove();
    });

    buildingAnchors.forEach(a => {
        const proj = a.worldPos.clone().project(camera);
        if (proj.z > 1) return;

        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;

        let el = overlay.querySelector(`[data-tile="${a.index}"]`);
        if (!el) {
            el = document.createElement('div');
            el.className = 'mp3d-tag';
            el.dataset.tile = String(a.index);
            overlay.appendChild(el);
        }

        const lv = a.building.level;
        const roman = ROMAN_LEVELS[lv] || String(lv);
        const lot = a.isGolden ? `<span class="mp3d-lot"><i class="fa-solid fa-crown"></i> LOTERÍA</span>` : '';

        el.innerHTML =
            `${lot}` +
            `<span class="mp-shield lv-${lv}"><span class="mp-shield-roman">${roman}</span></span>` +
            `<span class="mp3d-owner" style="background:${a.ownerColor}">${a.building.owner}</span>`;
        el.style.left = `${sx.toFixed(1)}px`;
        el.style.top = `${sy.toFixed(1)}px`;
    });
}
