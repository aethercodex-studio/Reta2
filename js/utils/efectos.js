/**
 * RETOS CON CUENTA ATRÁS (efectos activos)
 *
 * Los retos con `tiempo > 0` no se hacen y se olvidan: se quedan colgando del
 * jugador hasta que se les acaba el tiempo. Cada jugador puede acumular hasta
 * MAX_EFFECTS a la vez; si le entra uno más, se va el que estuviera más cerca
 * de acabarse. El marcador de cada minijuego los pinta como cartitas al lado
 * de su nombre (ver js/utils/playerIndex.js).
 *
 * El reloj es de pared (Date.now), así que la cuenta atrás sigue corriendo
 * aunque se cambie de minijuego. Un único setInterval reparte el tic a todos
 * los marcadores suscritos, y se apaga solo cuando no queda ningún reto activo.
 */

export const MAX_EFFECTS = 6;

/** Lo que dura el destello de las cartitas cuando sale un EXTRA TIME. */
const BOOST_MS = 2200;

// nombre de jugador -> [{ key, id, text, icon, iconColor, endsAt }]
const active = {};
const listeners = new Set();

let ticker = null;
let seq = 0;
let boostUntil = 0;
let flashPending = false;
let pendingChallenges = [];

/**
 * Avisa a un marcador de que hay que repintarse. Devuelve la función para
 * darse de baja. Suscribir dos veces la misma función no duplica el aviso.
 */
export function subscribeEffects(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function notify() {
    listeners.forEach(fn => {
        try { fn(); } catch (e) { console.warn('Error repintando el marcador de retos activos', e); }
    });
}

/** Tira los retos a los que ya se les ha pasado el tiempo. */
function prune() {
    Object.keys(active).forEach(name => {
        const kept = active[name].filter(e => e.endsAt > Date.now());
        if (kept.length) active[name] = kept;
        else delete active[name];
    });
}

function startTicker() {
    if (ticker) return;
    ticker = setInterval(() => {
        // Mientras las cartitas están destellando no se repinta el marcador: si
        // no, el repintado de cada segundo cortaría la animación por la mitad
        if (Date.now() < boostUntil) return;
        prune();
        notify();
        if (!Object.keys(active).length) stopTicker();
    }, 1000);
}

function stopTicker() {
    clearInterval(ticker);
    ticker = null;
}

/**
 * Retos activos de un jugador, con los segundos que le quedan a cada uno.
 * `boosted` marca los que acaba de ampliar un EXTRA TIME, para que el marcador
 * los destaque un momento.
 */
export function activeEffects(name) {
    prune();
    const boosted = Date.now() < boostUntil;
    return (active[name] || []).map(e => ({
        ...e,
        remaining: Math.max(0, Math.ceil((e.endsAt - Date.now()) / 1000)),
        boosted
    }));
}

/**
 * Pone en marcha la cuenta atrás de un reto para un jugador. Si ya tenía
 * MAX_EFFECTS, el nuevo echa al que estuviera más cerca de acabarse.
 *
 * `description` es la descripción YA RESUELTA, con el {playerName} sustituido
 * por el jugador que salió en la carta. Hay que pasarla desde la pantalla: aquí
 * no se sabe a quién le tocó, y sin ella el globo del marcador mostraría el
 * marcador de posición en crudo.
 *
 * Devuelve { status: 'added' | 'replaced', replaced } o null si el reto no
 * lleva cuenta atrás.
 */
export function addTimedChallenge(name, challenge, description) {
    if (!name || !challenge || !(challenge.tiempo > 0)) return null;

    prune();
    const list = active[name] || (active[name] = []);

    let replaced = null;
    if (list.length >= MAX_EFFECTS) {
        let idx = 0;
        list.forEach((e, i) => { if (e.endsAt < list[idx].endsAt) idx = i; });
        replaced = list[idx].text;
        list.splice(idx, 1);
    }

    list.push({
        key: `${challenge.id}-${++seq}`,
        id: challenge.id,
        text: challenge.text,
        // La descripción se guarda para poder recordar el reto desde el marcador.
        // Red de seguridad: si alguna pantalla no la resolviera, antes un genérico
        // que dejar el {playerName} en crudo a la vista del jugador.
        description: (description || challenge.description || '')
            .replace(/\{playerName\}/g, 'el otro jugador'),
        icon: challenge.icon,
        iconColor: challenge.iconColor || null,
        endsAt: Date.now() + challenge.tiempo * 1000
    });

    startTicker();
    notify();
    return { status: replaced ? 'replaced' : 'added', replaced };
}

/**
 * Carta EXTRA TIME: a TODOS los jugadores que tengan retos con cuenta atrás se
 * les añade otra vez el tiempo que les quedaba (2:30 restantes -> 5:00), no solo
 * a quien le ha salido la carta.
 *
 * El destello del marcador se queda pendiente (flashPendingEffects), porque
 * mientras la carta está abierta tapa el marcador y nadie lo vería.
 *
 * Devuelve [{ name, count, added }] con los jugadores a los que ha afectado.
 */
export function doubleAllEffects() {
    prune();
    const affected = [];

    Object.keys(active).forEach(name => {
        let added = 0;
        active[name].forEach(e => {
            const left = Math.max(0, e.endsAt - Date.now());
            e.endsAt += left;
            added += Math.round(left / 1000);
        });
        affected.push({ name, count: active[name].length, added });
    });

    if (affected.length) {
        flashPending = true;
        startTicker();
        notify();
    }
    return affected;
}

/**
 * Lanza el destello del EXTRA TIME si hay uno pendiente. Lo llaman las pantallas
 * al cerrar la carta (y plinko en cuanto cae la bola, que no abre carta): así el
 * marcador ya está a la vista cuando las cartitas crecen y se iluminan.
 */
export function flashPendingEffects() {
    let startedAny = false;
    
    if (pendingChallenges.length > 0) {
        pendingChallenges.forEach(({ name, challenge, description }) => {
            addTimedChallenge(name, challenge, description);
        });
        pendingChallenges = [];
        startedAny = true;
    }

    if (!flashPending && !startedAny) return false;
    flashPending = false;
    if (!Object.keys(active).length) return false;

    boostUntil = Date.now() + BOOST_MS;
    startTicker();
    notify();
    return true;
}

/** Borra todos los retos activos (partida nueva). */
export function clearAllEffects() {
    Object.keys(active).forEach(name => delete active[name]);
    pendingChallenges = [];
    boostUntil = 0;
    flashPending = false;
    stopTicker();
    notify();
}

/** Segundos -> "m:ss" (o "h:mm:ss" si el reto es muy largo). */
export function formatRemaining(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h
        ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${m}:${String(sec).padStart(2, '0')}`;
}

/**
 * Aplica lo que traiga el reto (cuenta atrás o EXTRA TIME) y devuelve el texto
 * que hay que añadir a la carta para contar lo que ha pasado. Si el reto no
 * tiene nada especial, devuelve cadena vacía.
 *
 * `describe` es la descripción ya resuelta que se guardará en el marcador: o una
 * cadena, o una función (nombreDelJugador) => texto para cuando cada jugador
 * tiene su propia versión (en la maquinita, cada uno lleva el nombre del otro).
 *
 * El EXTRA TIME no mira `playerNames`: afecta a todos los jugadores con retos
 * activos, incluido quien no haya sacado la carta.
 */
export function applyChallengeEffects(challenge, playerNames, describe = null) {
    if (!challenge) return '';

    if (challenge.efecto === 'extra_time') {
        const affected = doubleAllEffects();
        if (!affected.length) {
            return '\n\nAhora mismo nadie tiene retos con cuenta atrás, así que no hay nada que duplicar.';
        }
        const lines = affected.map(a => `${a.name}: +${formatRemaining(a.added)}` +
            (a.count > 1 ? ` (${a.count} retos)` : ''));
        return `\n\n¡Tiempo duplicado para TODOS!\n${lines.join('\n')}`;
    }

    const names = (Array.isArray(playerNames) ? playerNames : [playerNames]).filter(Boolean);
    if (!names.length) return '';

    if (challenge.tiempo > 0) {
        names.forEach(name => {
            const desc = typeof describe === 'function' ? describe(name) : describe;
            pendingChallenges.push({ name, challenge, description: desc });
        });
        return `\n\nEl contador de ${formatRemaining(challenge.tiempo)} minutos empieza en cuanto se cierre la carta`;
    }

    return '';
}
