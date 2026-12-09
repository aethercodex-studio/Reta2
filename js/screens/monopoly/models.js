// Modelos low poly del tablero: edificios, accesorios de las casillas, fichas,
// árboles, monedas y la bola de cristal con el dado.
//
// Convención: cada modelo se construye con la fachada mirando a +Z y el suelo
// en y = 0. board-3d.js se encarga de colocarlo y orientarlo hacia la acera.

import { checkerCanvas, dieFaceCanvas, graffitiCanvas, signCanvas } from './textures.js';
import { FONT_DISPLAY } from './palette.js';

let T = null;
let RoundedBox = null;
let toTexture = null;
const matCache = new Map();
const texCache = new Map();

export function initModels(three, { roundedBox = null, canvasTexture }) {
    T = three;
    RoundedBox = roundedBox;
    toTexture = canvasTexture;
}

export function disposeModelCaches() {
    matCache.forEach(m => m.dispose());
    matCache.clear();
    texCache.forEach(t => t.dispose());
    texCache.clear();
}

// ================= UTILIDADES =================

function mat(color, { rough = 0.82, metal = 0, emissive = null, ei = 1, flat = true, map = null, key = '' } = {}) {
    const k = `${color}|${rough}|${metal}|${emissive}|${ei}|${flat}|${key}`;
    if (matCache.has(k)) return matCache.get(k);
    const m = new T.MeshStandardMaterial({
        color: new T.Color(color),
        roughness: rough,
        metalness: metal,
        flatShading: flat,
        map: map || null
    });
    m.envMapIntensity = 0.6; // menos relleno ambiental: más volumen y sombras más legibles
    if (emissive) {
        m.emissive = new T.Color(emissive);
        m.emissiveIntensity = ei;
        if (map) m.emissiveMap = map;
    }
    matCache.set(k, m);
    return m;
}

function cachedTexture(key, makeCanvas) {
    if (texCache.has(key)) return texCache.get(key);
    const tex = toTexture(makeCanvas());
    texCache.set(key, tex);
    return tex;
}

function shade(mesh, cast = true, receive = true) {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
}

function box(parent, w, h, d, material, x = 0, y = 0, z = 0) {
    const m = shade(new T.Mesh(new T.BoxGeometry(w, h, d), material));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}

function cyl(parent, rt, rb, h, seg, material, x = 0, y = 0, z = 0) {
    const m = shade(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), material));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}

/** Tejado a dos aguas: prisma triangular con la cumbrera paralela al eje X. */
function gableGeometry(width, depth, height) {
    const shape = new T.Shape();
    shape.moveTo(-depth / 2, 0);
    shape.lineTo(depth / 2, 0);
    shape.lineTo(0, height);
    shape.lineTo(-depth / 2, 0);
    const g = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(-width / 2, 0, 0);
    return g;
}

/** Ventana con marco: cristal (encendido o apagado) un pelín salido de la pared. */
function windowAt(parent, w, h, x, y, z, { lit = false, face = 'z', frame = '#4a3f35', boarded = false } = {}) {
    const g = new T.Group();
    const frameMat = mat(frame);
    box(g, w + 0.05, h + 0.05, 0.02, frameMat, 0, 0, 0);
    if (boarded) {
        const wood = mat('#7d5d40');
        box(g, w, h, 0.025, mat('#3a3631'), 0, 0, 0.005);
        const p1 = box(g, w * 1.15, 0.05, 0.02, wood, 0, 0.03, 0.02);
        p1.rotation.z = 0.35;
        const p2 = box(g, w * 1.15, 0.05, 0.02, wood, 0, -0.04, 0.02);
        p2.rotation.z = -0.3;
    } else {
        const glass = lit
            ? mat('#f1cf86', { rough: 0.4, emissive: '#e8b65c', ei: 0.55, key: 'lit' })
            : mat('#2f3439', { rough: 0.25, metal: 0.2 });
        box(g, w, h, 0.025, glass, 0, 0, 0.006);
        box(g, w + 0.06, 0.025, 0.05, frameMat, 0, -h / 2 - 0.02, 0.02); // alféizar
    }
    g.position.set(x, y, z);
    if (face === 'x') g.rotation.y = Math.PI / 2;
    if (face === '-x') g.rotation.y = -Math.PI / 2;
    if (face === '-z') g.rotation.y = Math.PI;
    g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    parent.add(g);
    return g;
}

function ownerFlag(parent, color, x, y, z) {
    const g = new T.Group();
    cyl(g, 0.012, 0.014, 0.46, 6, mat('#d9d4ca', { rough: 0.5, metal: 0.4 }), 0, 0.23, 0);
    const flag = box(g, 0.26, 0.16, 0.01, mat(color, { rough: 0.7, flat: false }), 0.13, 0.37, 0);
    flag.castShadow = true;
    g.position.set(x, y, z);
    g.userData.flag = flag;
    parent.add(g);
    return g;
}

// ================= EDIFICIOS =================

/** Bar de Copas: casita de pueblo con toldo, terraza y barriles. */
function buildBar(g) {
    const stone = mat('#a69b87');
    const wall = mat('#e3d4b6');
    const trim = mat('#b8a785');
    const roof = mat('#a65d46', { rough: 0.75 });
    const wood = mat('#5f4230');
    const darkWood = mat('#3f2d22');

    box(g, 1.58, 0.08, 1.3, stone, 0, 0.04, 0);
    box(g, 1.46, 1.0, 1.16, wall, 0, 0.58, 0);
    box(g, 1.52, 0.06, 1.22, trim, 0, 1.11, 0);

    const r = shade(new T.Mesh(gableGeometry(1.64, 1.38, 0.5), roof));
    r.position.y = 1.14;
    g.add(r);
    box(g, 0.16, 0.36, 0.16, mat('#8c7e6b'), 0.44, 1.42, -0.22);
    box(g, 0.2, 0.04, 0.2, mat('#5b524a'), 0.44, 1.61, -0.22);

    // Puerta y ventanas
    box(g, 0.4, 0.58, 0.03, darkWood, 0, 0.37, 0.585);
    box(g, 0.32, 0.52, 0.03, wood, 0, 0.34, 0.6);
    cyl(g, 0.018, 0.018, 0.02, 6, mat('#c8a960', { metal: 0.7, rough: 0.35 }), 0.1, 0.34, 0.62).rotation.x = Math.PI / 2;
    windowAt(g, 0.3, 0.3, -0.48, 0.46, 0.585, { lit: true, frame: '#4a3a2c' });
    windowAt(g, 0.3, 0.3, 0.48, 0.46, 0.585, { lit: true, frame: '#4a3a2c' });
    windowAt(g, 0.28, 0.28, 0.735, 0.55, 0.1, { face: 'x', frame: '#4a3a2c' });
    windowAt(g, 0.28, 0.28, -0.735, 0.55, 0.1, { face: '-x', frame: '#4a3a2c', lit: true });
    windowAt(g, 0.28, 0.28, -0.4, 0.55, -0.585, { face: '-z', frame: '#4a3a2c' });
    windowAt(g, 0.28, 0.28, 0.4, 0.55, -0.585, { face: '-z', frame: '#4a3a2c', lit: true });

    // Toldo a rayas
    const stripeA = mat('#9a4438', { rough: 0.9 });
    const stripeB = mat('#e8dcc6', { rough: 0.9 });
    const slats = 9;
    const awW = 1.4;
    for (let i = 0; i < slats; i++) {
        const sw = awW / slats;
        const s = box(g, sw + 0.002, 0.025, 0.36, i % 2 ? stripeB : stripeA, -awW / 2 + sw * (i + 0.5), 0.76, 0.74);
        s.rotation.x = 0.42;
        const v = box(g, sw + 0.002, 0.07, 0.012, i % 2 ? stripeB : stripeA, -awW / 2 + sw * (i + 0.5), 0.66, 0.905);
        v.castShadow = false;
    }

    // Rótulo
    const signTex = cachedTexture('sign-bar', () => signCanvas({ text: 'BAR', glyph: '', bg: '#33463d', ink: '#efe3c8', border: '#c8a960' }));
    box(g, 0.66, 0.2, 0.04, mat('#ffffff', { map: signTex, rough: 0.6, flat: false, key: 'sign-bar' }), 0, 0.96, 0.6);

    // Barriles y terraza
    const barrel = mat('#7a5539');
    const hoop = mat('#3c3631', { metal: 0.5, rough: 0.5 });
    [[0.56, 0.82], [0.72, 0.74]].forEach(([x, z]) => {
        cyl(g, 0.095, 0.095, 0.24, 10, barrel, x, 0.2, z);
        cyl(g, 0.1, 0.1, 0.02, 10, hoop, x, 0.13, z);
        cyl(g, 0.1, 0.1, 0.02, 10, hoop, x, 0.27, z);
    });
    const tx = -0.56;
    const tz = 0.84;
    cyl(g, 0.12, 0.12, 0.02, 12, mat('#d9d0bf'), tx, 0.28, tz);
    cyl(g, 0.012, 0.012, 0.2, 6, hoop, tx, 0.18, tz);
    cyl(g, 0.01, 0.01, 0.42, 6, hoop, tx, 0.47, tz);
    const parasol = shade(new T.Mesh(new T.ConeGeometry(0.34, 0.14, 8), mat('#e6dcc8', { rough: 0.95 })));
    parasol.position.set(tx, 0.68, tz);
    g.add(parasol);
    [[-0.18, 0], [0.18, 0]].forEach(([dx]) => cyl(g, 0.05, 0.05, 0.15, 8, mat('#6a4a35'), tx + dx, 0.155, tz));

    return { height: 1.66, flag: [-0.74, 1.14, 0] };
}

/** Club de Striptease: caja oscura, neón suave, marquesina y cordón de terciopelo. */
function buildClub(g) {
    const plinth = mat('#55505a');
    const body = mat('#5a4552');
    const cornice = mat('#2e2530');
    const brass = mat('#b39a5e', { metal: 0.75, rough: 0.35 });
    const velvet = mat('#8c3346', { rough: 0.6, flat: false });
    const neon = mat('#f0a3c2', { rough: 0.3, emissive: '#e07fa6', ei: 1.4, key: 'neon' });

    box(g, 1.58, 0.08, 1.38, plinth, 0, 0.04, 0);
    box(g, 1.46, 1.16, 1.26, body, 0, 0.66, 0);
    box(g, 1.54, 0.09, 1.34, cornice, 0, 1.285, 0);
    // Pretil de la azotea
    box(g, 1.54, 0.12, 0.06, body, 0, 1.39, 0.64);
    box(g, 1.54, 0.12, 0.06, body, 0, 1.39, -0.64);
    box(g, 0.06, 0.12, 1.22, body, 0.74, 1.39, 0);
    box(g, 0.06, 0.12, 1.22, body, -0.74, 1.39, 0);
    box(g, 1.42, 0.02, 1.22, mat('#3a3338'), 0, 1.34, 0);

    // Neón del contorno
    box(g, 1.44, 0.024, 0.02, neon, 0, 1.215, 0.64).castShadow = false;
    box(g, 0.024, 1.04, 0.02, neon, 0.715, 0.68, 0.64).castShadow = false;
    box(g, 0.024, 1.04, 0.02, neon, -0.715, 0.68, 0.64).castShadow = false;

    // Rótulo luminoso
    const signTex = cachedTexture('sign-club', () => signCanvas({ text: 'CLUB', bg: '#1f181d', ink: '#ffd6e6', glow: '#ff7fb0', font: FONT_DISPLAY }));
    const sign = new T.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new T.Color('#ffffff'), emissiveIntensity: 0.85, roughness: 0.4 });
    box(g, 0.9, 0.3, 0.05, sign, 0, 0.98, 0.65).castShadow = false;

    // Entrada
    box(g, 0.5, 0.6, 0.03, brass, 0, 0.38, 0.635);
    box(g, 0.42, 0.54, 0.03, mat('#1c171b', { rough: 0.4 }), 0, 0.35, 0.65);
    box(g, 0.74, 0.05, 0.42, cornice, 0, 0.7, 0.84);
    cyl(g, 0.014, 0.014, 0.6, 6, brass, 0.33, 0.39, 1.03);
    cyl(g, 0.014, 0.014, 0.6, 6, brass, -0.33, 0.39, 1.03);
    box(g, 0.44, 0.008, 0.56, velvet, 0, 0.085, 0.92).castShadow = false;

    // Cordón de terciopelo entre dos postes
    [[-0.56, 1.0], [-0.22, 1.0]].forEach(([x, z]) => {
        cyl(g, 0.018, 0.024, 0.28, 8, brass, x, 0.22, z);
        const ball = shade(new T.Mesh(new T.SphereGeometry(0.03, 8, 6), brass));
        ball.position.set(x, 0.37, z);
        g.add(ball);
    });
    const rope = new T.QuadraticBezierCurve3(
        new T.Vector3(-0.56, 0.33, 1.0),
        new T.Vector3(-0.39, 0.2, 1.0),
        new T.Vector3(-0.22, 0.33, 1.0)
    );
    g.add(shade(new T.Mesh(new T.TubeGeometry(rope, 12, 0.014, 6, false), velvet)));

    // Ventanucos tintados en la planta de arriba (laterales)
    [-0.3, 0.3].forEach(z => {
        windowAt(g, 0.22, 0.14, 0.735, 1.0, z, { face: 'x', frame: '#2a2228' });
        windowAt(g, 0.22, 0.14, -0.735, 1.0, z, { face: '-x', frame: '#2a2228' });
    });
    box(g, 0.3, 0.2, 0.16, mat('#b9b4ad'), 0.45, 0.62, -0.71);

    // Corazón de neón en la azotea
    const heart = new T.Shape();
    heart.moveTo(0, -0.18);
    heart.bezierCurveTo(-0.05, -0.12, -0.22, -0.02, -0.2, 0.08);
    heart.bezierCurveTo(-0.18, 0.18, -0.06, 0.2, 0, 0.1);
    heart.bezierCurveTo(0.06, 0.2, 0.18, 0.18, 0.2, 0.08);
    heart.bezierCurveTo(0.22, -0.02, 0.05, -0.12, 0, -0.18);
    const heartMesh = new T.Mesh(new T.ExtrudeGeometry(heart, { depth: 0.05, bevelEnabled: false }), neon);
    heartMesh.position.set(0.2, 1.78, -0.25);
    heartMesh.castShadow = true;
    g.add(heartMesh);
    cyl(g, 0.012, 0.012, 0.36, 6, cornice, 0.12, 1.52, -0.23);
    cyl(g, 0.012, 0.012, 0.36, 6, cornice, 0.28, 1.52, -0.23);
    g.userData.neon = heartMesh;

    return { height: 2.0, flag: [-0.62, 1.34, -0.5] };
}

/** Bloque de Pisos Chungo: hormigón, pintadas, ropa tendida y parabólicas. */
function buildBloque(g, seed = 1) {
    const concrete = mat('#b0a99c');
    const slabMat = mat('#8e887c');
    const roofMat = mat('#7b766d');
    const metal = mat('#5c5a56', { metal: 0.5, rough: 0.5 });
    const rnd = (() => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })();

    box(g, 1.5, 0.06, 1.3, mat('#6b6760'), 0, 0.03, 0);

    // Planta baja con pintadas
    const graf = cachedTexture('graffiti', () => graffitiCanvas(7));
    const grafMat = mat('#ffffff', { map: graf, rough: 0.9, flat: false, key: 'graf' });
    const plain = mat('#8f8a80');
    const ground = shade(new T.Mesh(new T.BoxGeometry(1.4, 0.44, 1.2), [grafMat, grafMat, plain, plain, grafMat, grafMat]));
    ground.position.y = 0.28;
    g.add(ground);
    box(g, 0.3, 0.36, 0.03, mat('#4b4e51', { metal: 0.4, rough: 0.5 }), 0, 0.24, 0.605);

    // Cuerpo de 4 plantas
    const floors = 4;
    const fh = 0.38;
    const base = 0.5;
    box(g, 1.42, floors * fh, 1.22, concrete, 0, base + (floors * fh) / 2, 0);
    for (let f = 0; f <= floors; f++) {
        box(g, 1.46, 0.035, 1.26, slabMat, 0, base + f * fh, 0).castShadow = false;
    }

    const laundry = ['#a85a4c', '#5f7f90', '#d2c39a', '#7e6b93', '#e6e0d4'];
    for (let f = 0; f < floors; f++) {
        const y = base + f * fh + fh * 0.52;
        [-0.44, 0, 0.44].forEach((x, i) => {
            const r = rnd();
            const boarded = f === 1 && i === 2;
            windowAt(g, 0.24, 0.2, x, y, 0.615, { lit: r > 0.55, boarded, frame: '#5b574f' });
            windowAt(g, 0.24, 0.2, x, y, -0.615, { face: '-z', lit: rnd() > 0.6, frame: '#5b574f' });
        });
        [-0.3, 0.3].forEach(z => {
            windowAt(g, 0.2, 0.2, 0.715, y, z, { face: 'x', lit: rnd() > 0.6, frame: '#5b574f' });
            windowAt(g, 0.2, 0.2, -0.715, y, z, { face: '-x', lit: rnd() > 0.65, frame: '#5b574f' });
        });

        // Balcón central con ropa tendida
        if (f < floors) {
            const by = base + f * fh + 0.03;
            box(g, 0.5, 0.03, 0.2, slabMat, 0, by, 0.72);
            box(g, 0.5, 0.13, 0.012, metal, 0, by + 0.08, 0.815).castShadow = false;
            box(g, 0.012, 0.13, 0.2, metal, 0.245, by + 0.08, 0.72).castShadow = false;
            box(g, 0.012, 0.13, 0.2, metal, -0.245, by + 0.08, 0.72).castShadow = false;
            if (f % 2 === 0) {
                for (let k = 0; k < 3; k++) {
                    const cloth = box(g, 0.08, 0.09, 0.006, mat(laundry[(f + k) % laundry.length], { rough: 0.95 }), -0.14 + k * 0.13, by + 0.2, 0.8);
                    cloth.rotation.z = (rnd() - 0.5) * 0.15;
                }
                cyl(g, 0.004, 0.004, 0.46, 4, metal, 0, by + 0.25, 0.8).rotation.z = Math.PI / 2;
            }
        }
    }

    // Aparatos de aire y parabólicas
    const ac = mat('#d8d3ca');
    [[0.44, 1.1], [-0.44, 1.48], [0.44, 1.86]].forEach(([x, y]) => box(g, 0.17, 0.12, 0.1, ac, x, y - 0.16, 0.66));
    const dishMat = mat('#e2ded6', { flat: false });
    [[0.72, 1.5, 0.45], [-0.72, 1.12, -0.42]].forEach(([x, y, z], i) => {
        const dish = shade(new T.Mesh(new T.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), dishMat));
        dish.position.set(x + (x > 0 ? 0.08 : -0.08), y, z);
        dish.rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2;
        dish.rotation.x = i ? 0.3 : -0.3;
        g.add(dish);
    });

    // Azotea
    const top = base + floors * fh;
    box(g, 1.46, 0.1, 0.05, concrete, 0, top + 0.05, 0.6);
    box(g, 1.46, 0.1, 0.05, concrete, 0, top + 0.05, -0.6);
    box(g, 0.05, 0.1, 1.2, concrete, 0.71, top + 0.05, 0);
    box(g, 0.05, 0.1, 1.2, concrete, -0.71, top + 0.05, 0);
    box(g, 1.36, 0.02, 1.16, roofMat, 0, top + 0.01, 0);
    box(g, 0.36, 0.3, 0.3, concrete, -0.42, top + 0.15, -0.32);
    const tankMat = mat('#8b9095', { metal: 0.3, rough: 0.6 });
    cyl(g, 0.17, 0.17, 0.3, 12, tankMat, 0.3, top + 0.37, 0.1);
    [[0.18, -0.02], [0.42, -0.02], [0.18, 0.22], [0.42, 0.22]].forEach(([x, z]) => cyl(g, 0.012, 0.012, 0.22, 4, metal, x, top + 0.11, z));
    cyl(g, 0.01, 0.012, 0.55, 5, metal, -0.1, top + 0.28, 0.3);
    box(g, 0.28, 0.01, 0.01, metal, -0.1, top + 0.45, 0.3);
    box(g, 0.2, 0.01, 0.01, metal, -0.1, top + 0.38, 0.3);

    return { height: top + 0.6, flag: [0.6, top, -0.5] };
}

/**
 * Crea el edificio completo con la bandera del dueño.
 * Devuelve un Group con userData.height (para colocar el escudo encima).
 */
export function createBuildingModel(type, ownerColor, seed = 1) {
    const g = new T.Group();
    const inner = new T.Group();
    g.add(inner);
    let info;
    if (type === 'bar') info = buildBar(inner);
    else if (type === 'striptease') info = buildClub(inner);
    else info = buildBloque(inner, seed);

    const flag = ownerFlag(inner, ownerColor, ...info.flag);
    g.userData.height = info.height;
    g.userData.inner = inner;
    g.userData.flag = flag;
    g.userData.neon = inner.userData.neon || null;
    return g;
}

// ================= ACCESORIOS DE CASILLA =================

export function createForSaleSign() {
    const g = new T.Group();
    const wood = mat('#7a5a3e');
    cyl(g, 0.018, 0.018, 0.5, 6, wood, -0.2, 0.25, 0);
    cyl(g, 0.018, 0.018, 0.5, 6, wood, 0.2, 0.25, 0);
    const tex = cachedTexture('sign-sale', () => signCanvas({ text: 'SE VENDE', bg: '#a8493c', ink: '#f3eadb', border: '#f3eadb', w: 512, h: 256 }));
    box(g, 0.56, 0.28, 0.025, mat('#ffffff', { map: tex, rough: 0.7, flat: false, key: 'sale' }), 0, 0.42, 0.02);
    return g;
}

export function createStartProp() {
    const g = new T.Group();
    cyl(g, 0.22, 0.26, 0.12, 10, mat('#cfc8b9'), 0, 0.06, 0);
    cyl(g, 0.022, 0.026, 1.35, 8, mat('#d8d4cc', { metal: 0.5, rough: 0.4 }), 0, 0.73, 0);
    const ball = shade(new T.Mesh(new T.SphereGeometry(0.045, 10, 8), mat('#c9a960', { metal: 0.7, rough: 0.3 })));
    ball.position.y = 1.42;
    g.add(ball);
    const tex = cachedTexture('checker', checkerCanvas);
    const geo = new T.PlaneGeometry(0.62, 0.38, 10, 1);
    const flag = shade(new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide, roughness: 0.8 })));
    flag.position.set(0.33, 1.18, 0);
    g.add(flag);
    g.userData.wave = flag;
    g.userData.waveBase = geo.attributes.position.array.slice();
    return g;
}

export function createShopProp() {
    const g = new T.Group();
    box(g, 1.0, 0.06, 0.8, mat('#9a9183'), 0, 0.03, 0);
    box(g, 0.92, 0.72, 0.7, mat('#ddd3bf'), 0, 0.42, 0);
    box(g, 1.02, 0.06, 0.8, mat('#55707f'), 0, 0.81, 0);
    box(g, 0.5, 0.36, 0.03, mat('#2f3439', { rough: 0.25, metal: 0.2 }), -0.12, 0.42, 0.355);
    box(g, 0.2, 0.5, 0.03, mat('#55707f'), 0.3, 0.31, 0.355);
    const a = mat('#55707f', { rough: 0.9 });
    const b = mat('#e8dfcd', { rough: 0.9 });
    for (let i = 0; i < 7; i++) {
        const s = box(g, 0.92 / 7 + 0.002, 0.02, 0.26, i % 2 ? b : a, -0.46 + (0.92 / 7) * (i + 0.5), 0.68, 0.46);
        s.rotation.x = 0.45;
    }
    const tex = cachedTexture('sign-shop', () => signCanvas({ text: 'TIENDA', glyph: '', bg: '#33424b', ink: '#eee6d6', border: '#c9a960' }));
    box(g, 0.7, 0.2, 0.04, mat('#ffffff', { map: tex, rough: 0.6, flat: false, key: 'shop' }), 0, 0.98, 0.1);
    cyl(g, 0.012, 0.012, 0.16, 4, mat('#4a4a4a'), -0.25, 0.86, 0.1);
    cyl(g, 0.012, 0.012, 0.16, 4, mat('#4a4a4a'), 0.25, 0.86, 0.1);
    // Caja de herramientas
    box(g, 0.26, 0.14, 0.14, mat('#a8493c'), 0.42, 0.13, 0.55);
    box(g, 0.14, 0.03, 0.02, mat('#3a3a3a'), 0.42, 0.22, 0.55);
    return g;
}

export function createJailProp() {
    const g = new T.Group();
    const stone = mat('#8f8a83');
    const dark = mat('#4e4b47');
    const iron = mat('#3a3a3c', { metal: 0.6, rough: 0.4, flat: false });
    box(g, 1.1, 0.06, 0.9, mat('#6f6b65'), 0, 0.03, 0);
    box(g, 1.0, 0.86, 0.8, stone, 0, 0.49, 0);
    box(g, 1.08, 0.08, 0.88, dark, 0, 0.96, 0);
    // Ventana con barrotes
    box(g, 0.44, 0.34, 0.03, mat('#24272a'), 0, 0.52, 0.4);
    for (let i = 0; i < 5; i++) cyl(g, 0.012, 0.012, 0.34, 6, iron, -0.16 + i * 0.08, 0.52, 0.42);
    box(g, 0.46, 0.02, 0.02, iron, 0, 0.68, 0.42);
    box(g, 0.46, 0.02, 0.02, iron, 0, 0.36, 0.42);
    const tex = cachedTexture('sign-jail', () => signCanvas({ text: 'CALABOZO', bg: '#3b3a38', ink: '#e9e3d6', border: '#8f8a83' }));
    box(g, 0.66, 0.16, 0.03, mat('#ffffff', { map: tex, rough: 0.7, flat: false, key: 'jail' }), 0, 0.84, 0.41);
    // Farolillo azul
    const lamp = shade(new T.Mesh(new T.SphereGeometry(0.05, 8, 6), mat('#8fb5d8', { emissive: '#6d9ccc', ei: 1.2, key: 'jl' })));
    lamp.position.set(0.42, 1.05, 0.32);
    g.add(lamp);
    return g;
}

export function createQuakeProp() {
    const g = new T.Group();
    const slab = mat('#a87157');
    const slab2 = mat('#9a654d');
    const rock = mat('#7d736a');
    [[-0.3, 0.1, 0.2, 0.3, -0.2], [0.25, 0.12, -0.15, -0.25, 0.35], [0.05, 0.06, 0.35, 0.18, 0.1]].forEach(([x, y, z, rx, rz], i) => {
        const s = box(g, 0.5, 0.08, 0.4, i % 2 ? slab : slab2, x, y, z);
        s.rotation.set(rx, i * 0.7, rz);
    });
    [[0.4, 0.3], [-0.38, -0.28], [0.1, -0.4], [-0.1, 0.05]].forEach(([x, z], i) => {
        const r = shade(new T.Mesh(new T.DodecahedronGeometry(0.08 + i * 0.025, 0), rock));
        r.position.set(x, 0.07, z);
        r.rotation.set(i, i * 2, i * 3);
        g.add(r);
    });
    // Cono de obra
    const cone = shade(new T.Mesh(new T.ConeGeometry(0.1, 0.3, 10), mat('#c77a46', { flat: false })));
    cone.position.set(-0.42, 0.17, 0.42);
    g.add(cone);
    const band = cyl(g, 0.062, 0.075, 0.05, 10, mat('#efe9dc', { flat: false }), -0.42, 0.18, 0.42);
    band.castShadow = false;
    box(g, 0.24, 0.025, 0.24, mat('#3a3633'), -0.42, 0.012, 0.42);
    return g;
}

export function createPoliceCar() {
    const g = new T.Group();
    const white = mat('#e6e2d9', { rough: 0.5 });
    const blue = mat('#34495f', { rough: 0.5 });
    const glass = mat('#2b333b', { rough: 0.2, metal: 0.3 });
    const tyre = mat('#232323', { rough: 0.9 });
    box(g, 0.9, 0.16, 0.44, white, 0, 0.17, 0);
    box(g, 0.92, 0.06, 0.45, blue, 0, 0.12, 0);
    box(g, 0.5, 0.15, 0.4, white, -0.04, 0.32, 0);
    box(g, 0.46, 0.11, 0.41, glass, -0.04, 0.32, 0);
    [[-0.28, 0.21], [0.28, 0.21], [-0.28, -0.21], [0.28, -0.21]].forEach(([x, z]) => {
        const w = cyl(g, 0.075, 0.075, 0.06, 10, tyre, x, 0.08, z);
        w.rotation.x = Math.PI / 2;
    });
    box(g, 0.24, 0.035, 0.12, mat('#2a2a2a'), -0.04, 0.415, 0);
    const red = new T.MeshStandardMaterial({ color: '#c8524a', emissive: new T.Color('#e0473b'), emissiveIntensity: 1, roughness: 0.3 });
    const blu = new T.MeshStandardMaterial({ color: '#4a74b8', emissive: new T.Color('#3f7de0'), emissiveIntensity: 1, roughness: 0.3 });
    box(g, 0.1, 0.05, 0.1, red, -0.1, 0.45, 0).castShadow = false;
    box(g, 0.1, 0.05, 0.1, blu, 0.02, 0.45, 0).castShadow = false;
    g.userData.sirens = [red, blu];
    return g;
}

export function createEventProp() {
    const g = new T.Group();
    cyl(g, 0.22, 0.28, 0.1, 8, mat('#6e6585'), 0, 0.05, 0);
    const s = new T.Shape();
    s.moveTo(0.05, 0.36);
    s.lineTo(-0.16, 0.0);
    s.lineTo(-0.02, 0.0);
    s.lineTo(-0.08, -0.34);
    s.lineTo(0.16, 0.06);
    s.lineTo(0.02, 0.06);
    s.lineTo(0.09, 0.36);
    s.lineTo(0.05, 0.36);
    const geo = new T.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
    geo.center();
    const bolt = shade(new T.Mesh(geo, mat('#d8b45e', { metal: 0.6, rough: 0.35, emissive: '#7a5a14', ei: 0.4, key: 'bolt' })));
    bolt.position.y = 0.62;
    g.add(bolt);
    g.userData.spin = bolt;
    return g;
}

export function createTree(scale = 1, tint = 0) {
    const g = new T.Group();
    cyl(g, 0.05, 0.075, 0.42, 6, mat('#6b5644'), 0, 0.21, 0);
    const greens = ['#6d8758', '#7a9463', '#62804f'];
    const a = shade(new T.Mesh(new T.IcosahedronGeometry(0.4, 0), mat(greens[tint % 3])));
    a.position.y = 0.66;
    g.add(a);
    const b = shade(new T.Mesh(new T.IcosahedronGeometry(0.27, 0), mat(greens[(tint + 1) % 3])));
    b.position.set(0.14, 0.92, -0.06);
    g.add(b);
    g.scale.setScalar(scale);
    return g;
}

export function createBench() {
    const g = new T.Group();
    const wood = mat('#8a6a4c');
    const iron = mat('#3c3b39', { metal: 0.5, rough: 0.5 });
    box(g, 0.6, 0.03, 0.18, wood, 0, 0.17, 0);
    box(g, 0.6, 0.12, 0.025, wood, 0, 0.27, -0.09);
    box(g, 0.03, 0.17, 0.18, iron, -0.26, 0.085, 0);
    box(g, 0.03, 0.17, 0.18, iron, 0.26, 0.085, 0);
    return g;
}

export function createLamp() {
    const g = new T.Group();
    const iron = mat('#3c3b39', { metal: 0.5, rough: 0.5 });
    cyl(g, 0.03, 0.05, 0.08, 8, iron, 0, 0.04, 0);
    cyl(g, 0.015, 0.02, 0.9, 6, iron, 0, 0.49, 0);
    const bulb = shade(new T.Mesh(new T.SphereGeometry(0.06, 10, 8), mat('#f4e2b8', { emissive: '#f0cf8a', ei: 0.6, key: 'bulb', flat: false })), false, false);
    bulb.position.y = 0.97;
    g.add(bulb);
    const cap = shade(new T.Mesh(new T.ConeGeometry(0.08, 0.06, 8), iron));
    cap.position.y = 1.04;
    g.add(cap);
    return g;
}

// ================= FICHAS =================

export function createPawn(color) {
    const pts = [
        [0, 0], [0.2, 0], [0.205, 0.035], [0.18, 0.06], [0.13, 0.085],
        [0.1, 0.13], [0.085, 0.24], [0.072, 0.36], [0.12, 0.39], [0.122, 0.41],
        [0.075, 0.43], [0.07, 0.45]
    ].map(([x, y]) => new T.Vector2(x, y));
    const geo = new T.LatheGeometry(pts, 24);
    const material = new T.MeshPhysicalMaterial({
        color: new T.Color(color),
        roughness: 0.32,
        metalness: 0,
        clearcoat: 0.6,
        clearcoatRoughness: 0.25
    });
    const g = new T.Group();
    const inner = new T.Group();
    g.add(inner);
    inner.add(shade(new T.Mesh(geo, material)));
    const head = shade(new T.Mesh(new T.SphereGeometry(0.115, 20, 16), material));
    head.position.y = 0.55;
    inner.add(head);
    g.userData.inner = inner;
    g.userData.material = material;
    return g;
}

// ================= MONEDAS DEL BOTE =================

let coinGeo = null;
export function createCoin() {
    if (!coinGeo) coinGeo = new T.CylinderGeometry(0.17, 0.17, 0.05, 20);
    return shade(new T.Mesh(coinGeo, mat('#c9a24e', { metal: 0.85, rough: 0.32, flat: false })));
}

// ================= BOLA DE CRISTAL CON DADO =================

/** Caras: +X=2, -X=5, +Y=1, -Y=6, +Z=3, -Z=4 (las opuestas suman 7). */
export const DIE_FACE_NORMALS = {
    1: [0, 1, 0],
    2: [1, 0, 0],
    3: [0, 0, 1],
    4: [0, 0, -1],
    5: [-1, 0, 0],
    6: [0, -1, 0]
};

function createDie(size) {
    const order = [2, 5, 1, 6, 3, 4];
    const mats = order.map(v => {
        const tex = cachedTexture(`die-${v}`, () => dieFaceCanvas(v));
        return new T.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0 });
    });
    const geo = RoundedBox ? new RoundedBox(size, size, size, 4, size * 0.16) : new T.BoxGeometry(size, size, size);
    const die = shade(new T.Mesh(geo, mats), true, false);
    return die;
}

export function createCrystalBall() {
    const group = new T.Group();
    const walnut = mat('#4a3a2e', { rough: 0.55, flat: false });
    const brass = mat('#b39a5e', { metal: 0.8, rough: 0.3, flat: false });

    // Peana torneada
    const prof = [
        [0, 0], [0.92, 0], [0.95, 0.05], [0.9, 0.12], [0.7, 0.18], [0.56, 0.3],
        [0.5, 0.48], [0.56, 0.6], [0.72, 0.68], [0.74, 0.74], [0, 0.74]
    ].map(([x, y]) => new T.Vector2(x, y));
    const ped = shade(new T.Mesh(new T.LatheGeometry(prof, 40), walnut));
    group.add(ped);
    const ring1 = shade(new T.Mesh(new T.TorusGeometry(0.93, 0.03, 8, 48), brass));
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = 0.06;
    group.add(ring1);
    const ring2 = shade(new T.Mesh(new T.TorusGeometry(0.74, 0.035, 8, 48), brass));
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.74;
    group.add(ring2);
    // Garras que sujetan la bola
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const claw = shade(new T.Mesh(new T.CylinderGeometry(0.025, 0.04, 0.42, 6), brass));
        claw.position.set(Math.cos(a) * 0.62, 0.92, Math.sin(a) * 0.62);
        claw.rotation.z = Math.cos(a) * 0.5;
        claw.rotation.x = -Math.sin(a) * 0.5;
        group.add(claw);
    }

    const R = 1.05;
    const center = new T.Vector3(0, 0.74 + R * 0.9, 0);

    // Dado dentro
    const die = createDie(0.6);
    die.position.copy(center);
    group.add(die);

    // Luz interior para que el dado no quede a oscuras dentro del cristal
    const light = new T.PointLight('#ffe6b8', 3.5, 3.4, 1.6);
    light.position.copy(center).add(new T.Vector3(0, 0.5, 0.3));
    group.add(light);

    const glassMat = new T.MeshPhysicalMaterial({
        color: new T.Color('#eef3f5'),
        metalness: 0,
        roughness: 0.04,
        transmission: 1,
        thickness: 0.35,
        ior: 1.35,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 1,
        envMapIntensity: 1.2
    });
    const glass = new T.Mesh(new T.SphereGeometry(R, 48, 32), glassMat);
    glass.position.copy(center);
    glass.castShadow = false;
    glass.receiveShadow = false;
    glass.renderOrder = 2;
    group.add(glass);

    // Halo para el hover
    const haloMat = new T.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0, side: T.BackSide, depthWrite: false });
    const halo = new T.Mesh(new T.SphereGeometry(R * 1.06, 32, 20), haloMat);
    halo.position.copy(center);
    group.add(halo);

    return { group, die, glass, halo, light, center, radius: R };
}
