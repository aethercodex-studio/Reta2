// Texturas del tablero pintadas en <canvas>. No dependen de Three.js: devuelven
// el canvas y board-3d.js lo convierte en CanvasTexture.

import {
    FONT_DISPLAY,
    FONT_ICONS,
    FONT_UI,
    GOLD,
    LOT_FREE,
    SIDEWALK
} from './palette.js';

// Proporciones de las piezas (deben cuadrar con las medidas de board-3d.js)
export const SIDEWALK_PX = { w: 640, h: 290 };
export const LOT_PX = { w: 512, h: 500 };
export const CORNER_PX = 768;

function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

/** Aleatorio con semilla: las texturas salen siempre iguales para la misma casilla. */
function seeded(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Baldosas con juntas finas y un poco de grano para que no parezca plástico. */
function drawPaving(ctx, w, h, style, { slab = 72, seed = 1, offsetRows = true, grain = 0.05 } = {}) {
    ctx.fillStyle = style.base;
    ctx.fillRect(0, 0, w, h);

    const rnd = seeded(seed);

    // Variación muy sutil por baldosa
    const rows = Math.ceil(h / slab) + 1;
    const cols = Math.ceil(w / slab) + 1;
    for (let r = 0; r < rows; r++) {
        const off = offsetRows && r % 2 ? slab / 2 : 0;
        for (let c = -1; c < cols; c++) {
            const v = rnd();
            ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.07})` : `rgba(0,0,0,${(0.5 - v) * 0.07})`;
            ctx.fillRect(c * slab + off, r * slab, slab, slab);
        }
    }

    ctx.strokeStyle = style.joint;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.55;
    for (let r = 0; r <= rows; r++) {
        const y = r * slab + 0.5;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        const off = offsetRows && r % 2 ? slab / 2 : 0;
        for (let c = -1; c <= cols; c++) {
            const x = c * slab + off + 0.5;
            ctx.beginPath(); ctx.moveTo(x, r * slab); ctx.lineTo(x, r * slab + slab); ctx.stroke();
        }
    }
    ctx.globalAlpha = 1;

    // Grano
    const n = Math.floor((w * h) / 90);
    for (let i = 0; i < n; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${grain})` : `rgba(0,0,0,${grain})`;
        ctx.fillRect(x, y, 1.5, 1.5);
    }
}

/** Reparte el texto en hasta `maxLines` líneas con el tamaño más grande que quepa. */
function fitText(ctx, text, maxW, maxLines, sizeMax, sizeMin, weight, family) {
    const words = String(text).trim().split(/\s+/);
    for (let size = sizeMax; size >= sizeMin; size -= 2) {
        ctx.font = `${weight} ${size}px ${family}`;
        const lines = [];
        let cur = '';
        let ok = true;
        for (const word of words) {
            const test = cur ? `${cur} ${word}` : word;
            if (ctx.measureText(test).width <= maxW) {
                cur = test;
            } else {
                if (cur) lines.push(cur);
                cur = word;
                if (ctx.measureText(word).width > maxW) { ok = false; break; }
            }
        }
        if (cur) lines.push(cur);
        if (ok && lines.length <= maxLines) return { size, lines };
    }
    ctx.font = `${weight} ${sizeMin}px ${family}`;
    return { size: sizeMin, lines: [String(text)] };
}

function drawLines(ctx, lines, cx, cy, size, lineGap = 1.05) {
    const total = lines.length * size * lineGap;
    let y = cy - total / 2 + (size * lineGap) / 2;
    lines.forEach(line => {
        ctx.fillText(line, cx, y);
        y += size * lineGap;
    });
}

function letterSpaced(ctx, text, x, y, spacing) {
    // Canvas 2D aún no tiene letter-spacing en todos los navegadores
    if ('letterSpacing' in ctx) {
        ctx.letterSpacing = `${spacing}px`;
        ctx.fillText(text, x, y);
        ctx.letterSpacing = '0px';
        return;
    }
    ctx.fillText(text, x, y);
}

const pad2 = n => String(n).padStart(2, '0');

/**
 * Acera de una casilla lateral (por donde pasan las fichas).
 * - Solar libre: gris, con el nombre de la calle.
 * - Con edificio: del color de la categoría y con el título del reto.
 * - Especial (evento, redada): del color de la casilla.
 */
export function sidewalkCanvas({ index, street, title, caption, footer, style = SIDEWALK, golden = false }) {
    const { w, h } = SIDEWALK_PX;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const st = golden ? GOLD : style;

    drawPaving(ctx, w, h, st, { slab: 72, seed: index * 17 + 3 });

    // Bordillo suave en ambos cantos (la textura se gira según la cámara)
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const capText = caption ?? `${pad2(index)}  ·  ${String(street || '').toUpperCase()}`;
    ctx.fillStyle = st.sub;
    ctx.font = `700 25px ${FONT_UI}`;
    letterSpaced(ctx, capText, w / 2, 42, 2);

    const mainText = String(title || street || '').toUpperCase();
    ctx.fillStyle = st.ink;
    const fit = fitText(ctx, mainText, golden ? w - 150 : w - 70, 2, 70, 34, 800, FONT_DISPLAY);
    ctx.font = `800 ${fit.size}px ${FONT_DISPLAY}`;
    drawLines(ctx, fit.lines, w / 2, footer ? 142 : 156, fit.size, 1.0);

    if (footer) {
        ctx.fillStyle = st.sub;
        ctx.font = `700 23px ${FONT_UI}`;
        letterSpaced(ctx, String(footer).toUpperCase(), w / 2, h - 40, 3);
    }

    if (golden) {
        ctx.font = `900 30px ${FONT_ICONS}`;
        ctx.fillStyle = st.ink;
        ctx.fillText('', 44, h / 2);
        ctx.fillText('', w - 44, h / 2);
    }
    return c;
}

/** Parcela libre: tierra con el perímetro marcado. */
export function lotFreeCanvas({ index }) {
    const { w, h } = LOT_PX;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rnd = seeded(index * 31 + 7);

    ctx.fillStyle = LOT_FREE.base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(80,60,30,0.08)';
        const s = 1 + rnd() * 2.5;
        ctx.fillRect(rnd() * w, rnd() * h, s, s);
    }

    ctx.strokeStyle = LOT_FREE.line;
    ctx.lineWidth = 5;
    ctx.setLineDash([22, 14]);
    ctx.strokeRect(34, 34, w - 68, h - 68);
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = LOT_FREE.ink;
    ctx.font = `800 46px ${FONT_DISPLAY}`;
    letterSpaced(ctx, 'SOLAR LIBRE', w / 2, h / 2 + 120, 3);
    ctx.font = `700 26px ${FONT_UI}`;
    ctx.globalAlpha = 0.7;
    letterSpaced(ctx, `Nº ${pad2(index)}`, w / 2, h / 2 + 168, 4);
    ctx.globalAlpha = 1;
    return c;
}

/** Parcela edificada: piedra clara con el borde del color del dueño. */
export function lotBuiltCanvas({ index, ownerColor }) {
    const { w, h } = LOT_PX;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    drawPaving(ctx, w, h, { base: '#d3cbbb', joint: '#bdb4a2' }, { slab: 64, seed: index * 13 + 1, offsetRows: false });

    ctx.strokeStyle = ownerColor;
    ctx.lineWidth = 18;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(27, 27, w - 54, h - 54);
    return c;
}

/** Parcela de casilla especial (evento, redada): color plano con rayas suaves. */
export function lotSpecialCanvas({ index, style, glyph }) {
    const { w, h } = LOT_PX;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    drawPaving(ctx, w, h, style, { slab: 84, seed: index * 7 + 5, offsetRows: false, grain: 0.04 });

    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 16;
    for (let x = -h; x < w + h; x += 48) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke();
    }
    ctx.restore();

    if (glyph) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = style.ink;
        ctx.globalAlpha = 0.18;
        ctx.font = `900 260px ${FONT_ICONS}`;
        ctx.fillText(glyph, w / 2, h / 2);
        ctx.globalAlpha = 1;
    }
    return c;
}

/** Esquinas: Salida, Tienda, Calabozo y Terremoto. */
export function cornerCanvas({ index, title, sub, glyph, style, cracked = false }) {
    const s = CORNER_PX;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    drawPaving(ctx, s, s, style, { slab: 96, seed: index * 11 + 9 });

    if (cracked) {
        const rnd = seeded(index + 99);
        ctx.strokeStyle = 'rgba(40,20,10,0.55)';
        ctx.lineCap = 'round';
        for (let k = 0; k < 5; k++) {
            ctx.lineWidth = 7 - k;
            ctx.beginPath();
            let x = s / 2 + (rnd() - 0.5) * 80;
            let y = s / 2 + (rnd() - 0.5) * 80;
            ctx.moveTo(x, y);
            const ang = rnd() * Math.PI * 2;
            for (let i = 0; i < 9; i++) {
                x += Math.cos(ang + (rnd() - 0.5) * 1.2) * 42;
                y += Math.sin(ang + (rnd() - 0.5) * 1.2) * 42;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
    }

    // Marco interior fino
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, s - 52, s - 52);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = style.ink;

    if (glyph) {
        ctx.globalAlpha = 0.9;
        ctx.font = `900 96px ${FONT_ICONS}`;
        ctx.fillText(glyph, s / 2, s / 2 - 120);
        ctx.globalAlpha = 1;
    }

    const fit = fitText(ctx, String(title).toUpperCase(), s - 120, 2, 104, 54, 800, FONT_DISPLAY);
    ctx.font = `800 ${fit.size}px ${FONT_DISPLAY}`;
    drawLines(ctx, fit.lines, s / 2, s / 2 + 20, fit.size, 0.98);

    if (sub) {
        ctx.fillStyle = style.sub;
        ctx.font = `700 34px ${FONT_UI}`;
        letterSpaced(ctx, String(sub).toUpperCase(), s / 2, s / 2 + 70 + (fit.lines.length - 1) * fit.size * 0.5 + 40, 3);
    }
    return c;
}

/** Plaza central: césped, caminos hacia los eventos y el círculo de la bola. */
export function plazaCanvas({ size = 1024, worldSize = 10.5 }) {
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const k = size / worldSize;
    const mid = size / 2;
    const rnd = seeded(4242);

    // Césped con franjas de corte
    ctx.fillStyle = '#8f9d7f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 14; i++) {
        if (i % 2) continue;
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        ctx.fillRect((i * size) / 14, 0, size / 14, size);
    }
    for (let i = 0; i < 9000; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(30,50,20,0.07)';
        ctx.fillRect(rnd() * size, rnd() * size, 2, 2);
    }

    // Caminos en cruz
    const pathW = 0.78 * k;
    const paving = '#d4ccbc';
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(mid - pathW / 2 - 3, 0, pathW + 6, size);
    ctx.fillRect(0, mid - pathW / 2 - 3, size, pathW + 6);
    ctx.fillStyle = paving;
    ctx.fillRect(mid - pathW / 2, 0, pathW, size);
    ctx.fillRect(0, mid - pathW / 2, size, pathW);
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 2;
    for (let p = 0; p < size; p += pathW / 2) {
        ctx.beginPath(); ctx.moveTo(mid - pathW / 2, p); ctx.lineTo(mid + pathW / 2, p); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p, mid - pathW / 2); ctx.lineTo(p, mid + pathW / 2); ctx.stroke();
    }

    // Plaza circular
    const R = 2.75 * k;
    ctx.beginPath();
    ctx.arc(mid, mid, R + 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mid, mid, R, 0, Math.PI * 2);
    ctx.fillStyle = paving;
    ctx.fill();

    // Anillos de adoquín
    ctx.strokeStyle = 'rgba(0,0,0,0.09)';
    for (let r = 0.9 * k; r < R; r += 0.26 * k) {
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(mid, mid, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = '#a99d84';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(mid, mid, R - 10, 0, Math.PI * 2); ctx.stroke();

    // Leyenda grabada alrededor
    const legend = ' MONOPOLY  ·  RETA2  ·  MONOPOLY  ·  RETA2  ·  MONOPOLY  ·  RETA2  · ';
    const textR = R - 0.42 * k;
    ctx.fillStyle = 'rgba(70,60,45,0.55)';
    ctx.font = `800 ${Math.round(0.24 * k)}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = legend.split('');
    const step = (Math.PI * 2) / chars.length;
    chars.forEach((ch, i) => {
        const a = i * step - Math.PI / 2;
        ctx.save();
        ctx.translate(mid + Math.cos(a) * textR, mid + Math.sin(a) * textR);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillText(ch, 0, 0);
        ctx.restore();
    });
    return c;
}

/** Cara del dado (marfil con puntos grafito). */
export function dieFaceCanvas(value) {
    const s = 256;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, s, s);
    const grad = ctx.createRadialGradient(s / 2, s / 2, 20, s / 2, s / 2, s * 0.75);
    grad.addColorStop(0, 'rgba(255,255,255,0.0)');
    grad.addColorStop(1, 'rgba(120,100,70,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);

    const pos = {
        1: [[0.5, 0.5]],
        2: [[0.28, 0.28], [0.72, 0.72]],
        3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
        4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
        5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
        6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]]
    }[value];
    pos.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x * s, y * s, value === 1 ? 30 : 22, 0, Math.PI * 2);
        ctx.fillStyle = value === 1 ? '#8e3b34' : '#2b2825';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x * s - 4, y * s - 5, value === 1 ? 10 : 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fill();
    });
    return c;
}

/** Rótulo plano (BAR, CLUB, SE VENDE...). */
export function signCanvas({ text, w = 512, h = 192, bg = '#2f3b35', ink = '#efe6d2', border = null, font = FONT_DISPLAY, weight = 800, glyph = null, glow = null }) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = Math.max(6, h * 0.06);
        ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = h * 0.16;
    }
    let x = w / 2;
    if (glyph) {
        ctx.font = `900 ${Math.round(h * 0.46)}px ${FONT_ICONS}`;
        const gw = ctx.measureText(glyph).width;
        ctx.font = `${weight} ${Math.round(h * 0.5)}px ${font}`;
        const tw = ctx.measureText(text).width;
        const total = gw + h * 0.16 + tw;
        ctx.font = `900 ${Math.round(h * 0.46)}px ${FONT_ICONS}`;
        ctx.fillText(glyph, w / 2 - total / 2 + gw / 2, h / 2);
        x = w / 2 - total / 2 + gw + h * 0.16 + tw / 2;
    }
    const fit = fitText(ctx, text, w * 0.86, 1, Math.round(h * 0.56), Math.round(h * 0.24), weight, font);
    ctx.font = `${weight} ${fit.size}px ${font}`;
    ctx.fillText(text, x, h / 2 + h * 0.02);
    return c;
}

/** Bandera a cuadros de la Salida. */
export function checkerCanvas() {
    const c = makeCanvas(256, 160);
    const ctx = c.getContext('2d');
    const cell = 32;
    for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 8; x++) {
            ctx.fillStyle = (x + y) % 2 ? '#2b2825' : '#efe9dc';
            ctx.fillRect(x * cell, y * cell, cell, cell);
        }
    }
    return c;
}

/** Bajos del bloque chungo: hormigón con pintadas. */
export function graffitiCanvas(seed = 3) {
    const w = 512;
    const h = 160;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rnd = seeded(seed);
    ctx.fillStyle = '#8f8a80';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    const colors = ['#b5584a', '#4f7a8a', '#c9a64e', '#6d5a8c', '#3d3b38'];
    const tags = ['RETA2', 'CHUNGO', 'XD', '4EVER', 'BIRRA'];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(60 + i * 130 + rnd() * 30, h / 2 + (rnd() - 0.5) * 40);
        ctx.rotate((rnd() - 0.5) * 0.4);
        ctx.font = `800 ${46 + rnd() * 18}px ${FONT_DISPLAY}`;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(30,28,26,0.55)';
        const t = tags[Math.floor(rnd() * tags.length)];
        ctx.strokeText(t, 0, 0);
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.fillText(t, 0, 0);
        ctx.restore();
    }
    // Manchas de humedad
    for (let i = 0; i < 6; i++) {
        const g = ctx.createRadialGradient(rnd() * w, h, 4, rnd() * w, h, 60 + rnd() * 50);
        g.addColorStop(0, 'rgba(40,35,25,0.25)');
        g.addColorStop(1, 'rgba(40,35,25,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
    }
    return c;
}
