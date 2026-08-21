// Mezcla de retos: porcentaje de cada categoría que aparecerá en los minijuegos.
import { allChallenges, resolveChallenge } from './retos.js';
import { weightOf } from './historial.js';

export const CATEGORIES = ['beber', 'sencillos', 'hot', 'extremo'];

export const DEFAULT_MIX = { beber: 40, sencillos: 30, hot: 20, extremo: 10 };

export const PRESETS = {
    calentando: { label: 'Para ir calentando', mix: { beber: 50, sencillos: 40, hot: 10, extremo: 0 } },
    defecto:    { label: 'Por defecto',        mix: { ...DEFAULT_MIX } },
    atrevido:   { label: 'Atrevido',           mix: { beber: 20, sencillos: 10, hot: 60, extremo: 10 } },
    valientes:  { label: 'Los más valientes',  mix: { beber: 10, sencillos: 0,  hot: 40, extremo: 50 } }
};

/** Color de cada categoría (paleta del juego). */
export const CATEGORY_COLORS = {
    beber: '#FFE66D',
    sencillos: '#87CEFA',
    hot: '#FF4500',
    extremo: '#222222'
};

export function iconColorFor(category) {
    return category === 'extremo' ? 'white' : 'black';
}

export const ChallengeMix = { ...DEFAULT_MIX };

// --- Persistencia de sesión ---
try {
    const stored = sessionStorage.getItem('reta2_mix');
    if (stored) applyMix(JSON.parse(stored), false);
} catch (e) { /* sin sessionStorage: se usa la mezcla por defecto */ }

function save() {
    try { sessionStorage.setItem('reta2_mix', JSON.stringify(ChallengeMix)); } catch (e) {}
}

/** Sustituye la mezcla completa, saneando valores y forzando que sume 100. */
export function applyMix(mix, persist = true) {
    CATEGORIES.forEach(cat => {
        const v = Number(mix?.[cat]);
        ChallengeMix[cat] = Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0;
    });
    if (total() === 0) Object.assign(ChallengeMix, DEFAULT_MIX);
    else settle();
    if (persist) save();
    return { ...ChallengeMix };
}

/**
 * Fija una categoría al valor dado y reparte el resto entre las demás,
 * proporcionalmente a lo que ya tenían. Así el total sigue siendo 100.
 */
export function setCategory(cat, value) {
    if (!CATEGORIES.includes(cat)) return { ...ChallengeMix };

    const target = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
    const others = CATEGORIES.filter(c => c !== cat);
    const remainder = 100 - target;
    const othersSum = others.reduce((s, c) => s + ChallengeMix[c], 0);

    ChallengeMix[cat] = target;

    if (othersSum === 0) {
        // No había nada que repartir: a partes iguales
        const each = Math.floor(remainder / others.length);
        others.forEach(c => { ChallengeMix[c] = each; });
        ChallengeMix[others[others.length - 1]] += remainder - each * others.length;
    } else {
        // El último absorbe el redondeo para que la suma sea exacta
        let assigned = 0;
        others.forEach((c, i) => {
            if (i === others.length - 1) {
                ChallengeMix[c] = remainder - assigned;
            } else {
                ChallengeMix[c] = Math.round(remainder * (ChallengeMix[c] / othersSum));
                assigned += ChallengeMix[c];
            }
        });
    }

    settle(cat);
    save();
    return { ...ChallengeMix };
}

export function applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return { ...ChallengeMix };
    return applyMix(preset.mix);
}

function total() {
    return CATEGORIES.reduce((s, c) => s + ChallengeMix[c], 0);
}

/**
 * Sanea los valores y absorbe los redondeos hasta que el total sea exactamente 100,
 * empezando por las categorías con más peso. `protectedCat` (la que el usuario acaba
 * de mover) se deja intacta salvo que no quede otra salida.
 */
function settle(protectedCat = null) {
    CATEGORIES.forEach(c => {
        ChallengeMix[c] = Math.max(0, Math.min(100, Math.round(ChallengeMix[c] || 0)));
    });

    let diff = 100 - total();
    if (diff === 0) return;

    const pool = CATEGORIES.filter(c => c !== protectedCat)
                           .sort((a, b) => ChallengeMix[b] - ChallengeMix[a]);
    for (const c of pool) {
        if (diff === 0) break;
        const next = Math.max(0, Math.min(100, ChallengeMix[c] + diff));
        diff -= next - ChallengeMix[c];
        ChallengeMix[c] = next;
    }

    // Último recurso: tocar la categoría protegida
    if (total() !== 100 && protectedCat) {
        ChallengeMix[protectedCat] = Math.max(0, Math.min(100, ChallengeMix[protectedCat] + (100 - total())));
    }
    if (total() !== 100) Object.assign(ChallengeMix, DEFAULT_MIX);
}

/** Categoría al azar respetando los porcentajes elegidos. */
export function pickCategory(allowed = CATEGORIES) {
    const pool = allowed.filter(c => CATEGORIES.includes(c));
    const sum = pool.reduce((s, c) => s + ChallengeMix[c], 0);

    // Si las categorías permitidas están todas a 0%, reparto uniforme entre ellas
    if (sum <= 0) return pool[Math.floor(Math.random() * pool.length)];

    let r = Math.random() * sum;
    for (const cat of pool) {
        r -= ChallengeMix[cat];
        if (r < 0) return cat;
    }
    return pool[pool.length - 1];
}

/**
 * Sorteo dentro de una categoría respetando el peso que le da el historial
 * (1 si no ha salido nunca, 0,5 si ya salió una vez). Si todos pesan 0, reparto
 * uniforme: es mejor repetir que no dar carta.
 */
export function pickWeighted(list) {
    const total = list.reduce((s, c) => s + weightOf(c), 0);
    if (total <= 0) return list[Math.floor(Math.random() * list.length)];

    let r = Math.random() * total;
    for (const challenge of list) {
        r -= weightOf(challenge);
        if (r < 0) return challenge;
    }
    return list[list.length - 1];
}

/**
 * Reto al azar respetando la mezcla de porcentajes.
 *
 *   filterFn     excluye retos (p. ej. los individuales en la maquinita)
 *   excludeIds   Set con los ids ya usados en esta misma tanda (un tablero, una
 *                ruleta, una tira de rodillo...). Evita ver el mismo reto dos
 *                veces en la misma pantalla; los ids sorteados se van añadiendo.
 *   allowed      categorías permitidas (plinko deja fuera las de beber)
 *
 * Cada descarte es "a poder ser": si al aplicarlo una categoría se quedara sin
 * cartas, se ignora antes que romper la mezcla. Por eso las categorías cortas
 * (beber son 3 cartas) siguen repitiendo, que es justo lo que se busca de ellas.
 *
 * Los retos dinámicos (el del color prohibido) se concretan aquí, así que el
 * reto que sale ya viene con su color y su título definitivos.
 */
export function pickChallenge(filterFn = null, excludeIds = null, allowed = CATEGORIES) {
    const pool = allowed.filter(c => CATEGORIES.includes(c));
    const eligible = {};

    pool.forEach(cat => {
        let list = filterFn ? allChallenges[cat].filter(filterFn) : allChallenges[cat];

        // Fuera los retirados por repetidos... salvo que no quedara ninguno
        const available = list.filter(c => weightOf(c) > 0);
        if (available.length) list = available;

        // Y fuera los ya sorteados en esta tanda... con la misma salvedad
        if (excludeIds && excludeIds.size) {
            const unused = list.filter(c => !excludeIds.has(c.id));
            if (unused.length) list = unused;
        }

        eligible[cat] = list;
    });

    const withStock = pool.filter(cat => eligible[cat].length > 0);
    if (!withStock.length) return null;

    const category = pickCategory(withStock);
    const picked = pickWeighted(eligible[category]);
    if (excludeIds) excludeIds.add(picked.id);

    return { challenge: resolveChallenge(picked), category };
}

/** Categoría de un reto. Se busca por id porque los retos dinámicos son copias. */
export function categoryOf(challenge) {
    if (!challenge) return 'sencillos';
    return CATEGORIES.find(cat => allChallenges[cat].some(c => c.id === challenge.id)) || 'sencillos';
}
