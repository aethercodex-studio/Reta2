/**
 * HISTORIAL DE APARICIONES
 *
 * Para que no salgan siempre los mismos retos, cada uno lleva la cuenta de las
 * veces que se ha MOSTRADO de verdad a los jugadores. Según esa cuenta cae en
 * uno de tres grupos, que es lo que decide su peso en el sorteo:
 *
 *   SIN APARICIONES  (0 veces)   peso 1     -> sale con normalidad
 *   REPETIDO         (1 vez)     peso 0,5   -> la mitad de posibilidades
 *   MUY REPETIDO     (2+ veces)  peso 0     -> fuera del sorteo
 *
 * La cuenta va por `id`, así que dos retos con el mismo texto pero distinto id
 * (LA PAREJITA hot_12 y hot_20, por ejemplo) siguen contando por separado: es
 * la forma de que un reto duplicado a mano siga saliendo más que el resto.
 *
 * ROTACIÓN
 * Si se retirara todo, una categoría se quedaría sin cartas y la mezcla de
 * porcentajes dejaría de cumplirse. Así que nunca se retira más de la mitad de
 * una categoría: cuando hacen falta candidatos, vuelven al sorteo los retos que
 * llevan más tiempo retirados (los primeros que se retiraron, FIFO).
 *
 * CUÁNDO CUENTA UNA APARICIÓN
 * Solo cuando la carta se le ENSEÑA a alguien (noteChallengeShown), no cuando se
 * genera un tablero. Esto es importante: la ruleta reparte 35 retos por giro y
 * los rodillos de la maquinita 25 por tirada, pero de todos ellos el jugador
 * solo ve uno. Si contaran al generarse, una sola tirada agotaría la lista.
 */

import { allChallenges } from './retos.js';

/** Peso de un reto que no ha salido nunca. */
export const WEIGHT_FRESH = 1;
/** Peso de un reto que ya ha salido una vez: la mitad de posibilidades. */
export const WEIGHT_SEEN = 0.5;
/** A partir de este número de apariciones, el reto sale del sorteo. */
export const RETIRE_AT = 2;
/** Parte de cada categoría que como mínimo sigue disponible (nunca se retira más). */
export const MIN_AVAILABLE_RATIO = 0.5;

// Índice id -> { challenge, category }, para no recorrer las listas en cada consulta
const INDEX = {};
Object.keys(allChallenges).forEach(category => {
    allChallenges[category].forEach(challenge => {
        INDEX[challenge.id] = { challenge, category };
    });
});

const shown = {};        // id -> veces que se ha mostrado
const retiredOrder = {}; // id -> turno en que se retiró, para reciclar por antigüedad
let retireSeq = 0;

/** Peso del reto en el sorteo: 1 si no ha salido, 0,5 si salió una vez, 0 si está retirado. */
export function weightOf(challenge) {
    const times = (challenge && shown[challenge.id]) || 0;
    if (times === 0) return WEIGHT_FRESH;
    if (times < RETIRE_AT) return WEIGHT_SEEN;
    return 0;
}

/** Grupo al que pertenece ahora mismo el reto (para depurar y para el resumen). */
export function groupOf(challenge) {
    const w = weightOf(challenge);
    if (w === WEIGHT_FRESH) return 'sin apariciones';
    return w > 0 ? 'repetido' : 'muy repetido';
}

/**
 * Apunta que la carta se le ha enseñado a los jugadores. Es lo único que mueve
 * un reto de grupo. Hay que llamarla al RESOLVER la carta, no al generar el
 * tablero (ver la nota de arriba).
 */
export function noteChallengeShown(challenge) {
    const entry = challenge && INDEX[challenge.id];
    if (!entry) return;                    // reto que no está en la lista: se ignora

    const times = (shown[challenge.id] || 0) + 1;
    shown[challenge.id] = times;
    if (times === RETIRE_AT) retiredOrder[challenge.id] = ++retireSeq;

    recycle(entry.category);
}

/**
 * Devuelve al sorteo los retos retirados hace más tiempo, hasta que la categoría
 * vuelva a tener suficientes candidatos. Sin esto, las categorías pequeñas (beber
 * son 3 cartas) se quedarían vacías y la mezcla de porcentajes se iría al garete.
 */
function recycle(category) {
    const list = allChallenges[category] || [];
    if (!list.length) return;

    const floor = Math.min(list.length, Math.max(2, Math.ceil(list.length * MIN_AVAILABLE_RATIO)));
    let available = list.filter(c => weightOf(c) > 0).length;
    if (available >= floor) return;

    const retired = list
        .filter(c => weightOf(c) === 0)
        .sort((a, b) => (retiredOrder[a.id] || 0) - (retiredOrder[b.id] || 0));

    for (const challenge of retired) {
        if (available >= floor) break;
        shown[challenge.id] = 0;
        delete retiredOrder[challenge.id];
        available++;
    }
}

/** Borra el historial (partida nueva). */
export function clearHistory() {
    Object.keys(shown).forEach(id => delete shown[id]);
    Object.keys(retiredOrder).forEach(id => delete retiredOrder[id]);
    retireSeq = 0;
}

/**
 * Resumen del historial por categoría. Útil para comprobar en la consola que la
 * rotación está funcionando: window.retosHistorial()
 */
export function historyStats() {
    const out = {};
    Object.keys(allChallenges).forEach(category => {
        const list = allChallenges[category];
        out[category] = {
            total: list.length,
            sinApariciones: list.filter(c => groupOf(c) === 'sin apariciones').length,
            repetidos: list.filter(c => groupOf(c) === 'repetido').length,
            muyRepetidos: list.filter(c => groupOf(c) === 'muy repetido').length,
            apariciones: list.reduce((s, c) => s + (shown[c.id] || 0), 0),
            nuncaVistos: list.filter(c => !shown[c.id]).map(c => c.id)
        };
    });
    return out;
}
