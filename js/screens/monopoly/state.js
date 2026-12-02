import { allChallenges, resolveChallenge } from '../../data/retos.js';

export const BOARD_SIZE = 24;
export const START_COINS = 8;
export const MAX_COINS = 15;
export const JAIL_BAIL = 2;
export const LOTTERY_COST = 1;
export const LOTTERY_INTERVAL_MS = 10 * 60 * 1000;
export const ROMAN_LEVELS = ['', 'I', 'II', 'III', 'IV', 'V'];

export const BUILDINGS = {
    bar: {
        id: 'bar',
        name: 'Bar de Copas',
        short: 'BAR',
        category: 'beber',
        catLabel: 'Beber',
        baseCost: 2,
        img: 'assets/buildings/bar.png',
        icon: 'fa-beer-mug-empty',
        color: '#FFE66D'
    },
    striptease: {
        id: 'striptease',
        name: 'Club de Striptease',
        short: 'CLUB',
        category: 'hot',
        catLabel: 'Hot',
        baseCost: 4,
        img: 'assets/buildings/striptease.png',
        icon: 'fa-fire',
        color: '#FF4500'
    },
    bloque: {
        id: 'bloque',
        name: 'Bloque de Pisos Chungo',
        short: 'BLOQUE',
        category: 'extremo',
        catLabel: 'Extremo',
        baseCost: 5,
        img: 'assets/buildings/bloque.png',
        icon: 'fa-building',
        color: '#222222'
    }
};

export const DIFFICULTY_META = {
    1: { label: 'Normal', extraCost: 0, badgeClass: 'diff-1' },
    2: { label: 'Cabrón', extraCost: 1, badgeClass: 'diff-2' },
    3: { label: 'Mortal', extraCost: 2, badgeClass: 'diff-3' }
};

/**
 * 24 casillas alrededor de una cuadrícula 7x7:
 *   - 4 esquinas: 0 (Salida), 6 (Tienda), 12 (Calabozo), 18 (Terremoto)
 *   - 4 casillas de evento en el centro de cada lado: 3, 9 (Redada), 15, 21
 *   - 16 solares construibles (4 por lado)
 */
export const BOARD_TEMPLATE = [
    { index: 0,  type: 'start', name: 'SALIDA', short: 'SALIDA', sub: '+3 monedas', icon: 'fa-flag-checkered' },
    { index: 1,  type: 'solar', name: 'Calle Birra', short: 'SOLAR 1', icon: 'fa-location-dot' },
    { index: 2,  type: 'solar', name: 'Av. Chupito', short: 'SOLAR 2', icon: 'fa-location-dot' },
    { index: 3,  type: 'event', name: 'Evento Urbano', short: 'EVENTO', icon: 'fa-bolt' },
    { index: 4,  type: 'solar', name: 'Plaza Ronda', short: 'SOLAR 4', icon: 'fa-location-dot' },
    { index: 5,  type: 'solar', name: 'Calle Brindis', short: 'SOLAR 5', icon: 'fa-location-dot' },

    { index: 6,  type: 'shop',  name: 'TIENDA REPARACIÓN I', short: 'TIENDA', sub: 'Repara / Sube a V', icon: 'fa-wrench' },
    { index: 7,  type: 'solar', name: 'Pasaje Neón', short: 'SOLAR 7', icon: 'fa-location-dot' },
    { index: 8,  type: 'solar', name: 'Rúa Picante', short: 'SOLAR 8', icon: 'fa-location-dot' },
    { index: 9,  type: 'raid',  name: 'REDADA POLICIAL', short: 'REDADA', sub: 'Al Calabozo', icon: 'fa-handcuffs' },
    { index: 10, type: 'solar', name: 'Calle Descaro', short: 'SOLAR 10', icon: 'fa-location-dot' },
    { index: 11, type: 'solar', name: 'Av. Pecado', short: 'SOLAR 11', icon: 'fa-location-dot' },

    { index: 12, type: 'jail',  name: 'EL CALABOZO', short: 'CÁRCEL', sub: 'Visita / Fianza', icon: 'fa-bars' },
    { index: 13, type: 'solar', name: 'Barrio Chungo', short: 'SOLAR 13', icon: 'fa-location-dot' },
    { index: 14, type: 'solar', name: 'Calle Resaca', short: 'SOLAR 14', icon: 'fa-location-dot' },
    { index: 15, type: 'event', name: 'Evento Urbano', short: 'EVENTO', icon: 'fa-bolt' },
    { index: 16, type: 'solar', name: 'Plaza Caos', short: 'SOLAR 16', icon: 'fa-location-dot' },
    { index: 17, type: 'solar', name: 'Callejón Oscuro', short: 'SOLAR 17', icon: 'fa-location-dot' },

    { index: 18, type: 'quake', name: 'TERREMOTO', short: 'TERREMOTO', sub: '-1 nivel x2', icon: 'fa-house-crack' },
    { index: 19, type: 'solar', name: 'Av. Garito', short: 'SOLAR 19', icon: 'fa-location-dot' },
    { index: 20, type: 'solar', name: 'Calle Juerga', short: 'SOLAR 20', icon: 'fa-location-dot' },
    { index: 21, type: 'event', name: 'Evento Urbano', short: 'EVENTO', icon: 'fa-bolt' },
    { index: 22, type: 'solar', name: 'Bulevar Fiesta', short: 'SOLAR 22', icon: 'fa-location-dot' },
    { index: 23, type: 'solar', name: 'Esquina Oro', short: 'SOLAR 23', icon: 'fa-location-dot' }
];

export function createMonopolyState(players) {
    return {
        players: players.map(p => ({
            name: p.name,
            color: p.color,
            pos: 0,
            coins: START_COINS,
            jailed: false
        })),
        currentPlayerIdx: 0,
        pot: 0,
        tiles: BOARD_TEMPLATE.map(t => ({ ...t, building: null })),
        goldenTile: null,
        goldenWinners: [],
        nextLotteryAt: Date.now() + LOTTERY_INTERVAL_MS,
        phase: 'roll' // 'roll' | 'moving' | 'action'
    };
}

export function currentPlayer(state) {
    return state.players[state.currentPlayerIdx];
}

export function getPlayer(state, name) {
    return state.players.find(p => p.name === name) || null;
}

/** Suma monedas respetando el tope de 15; el excedente va al Bote Central. */
export function addCoins(state, playerName, amount) {
    const p = getPlayer(state, playerName);
    if (!p || amount <= 0) return { gained: 0, toPot: 0 };

    const space = Math.max(0, MAX_COINS - p.coins);
    const gained = Math.min(space, amount);
    const toPot = amount - gained;

    p.coins += gained;
    state.pot += toPot;
    return { gained, toPot };
}

export function spendCoins(state, playerName, amount) {
    const p = getPlayer(state, playerName);
    if (!p || amount < 0 || p.coins < amount) return false;
    p.coins -= amount;
    return true;
}

/** Cobra el Bote Central respetando el tope de 15 monedas. */
export function claimPot(state, playerName) {
    const p = getPlayer(state, playerName);
    if (!p || state.pot <= 0) return { won: 0, remainingPot: state.pot };

    const space = Math.max(0, MAX_COINS - p.coins);
    const won = Math.min(space, state.pot);
    p.coins += won;
    state.pot -= won;
    return { won, remainingPot: state.pot };
}

export function repairStepCost(nextLevel) {
    return nextLevel <= 3 ? 1 : 2;
}

export function upgradeCost(fromLevel, toLevel) {
    let total = 0;
    for (let l = fromLevel + 1; l <= toLevel; l++) {
        total += repairStepCost(l);
    }
    return total;
}

export function bribeCost(building) {
    const def = BUILDINGS[building.type];
    return def.baseCost + building.level;
}

export function ownedBuiltTiles(state, playerName) {
    return state.tiles.filter(t => t.building && t.building.owner === playerName);
}

export function allBuiltTiles(state) {
    return state.tiles.filter(t => !!t.building);
}

/**
 * Elige 3 retos aleatorios de una categoría intentando ofrecer uno de cada
 * dificultad (1 Normal +0, 2 Cabrón +1, 3 Mortal +2).
 */
export function pick3BuildingChallenges(category) {
    const pool = [...(allChallenges[category] || [])];
    const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);

    const chosen = [];
    const usedIds = new Set();

    [1, 2, 3].forEach(diff => {
        const candidates = shuffle(pool.filter(c => (c.dificultad || 1) === diff && !usedIds.has(c.id)));
        if (candidates.length) {
            chosen.push(candidates[0]);
            usedIds.add(candidates[0].id);
        }
    });

    const rest = shuffle(pool.filter(c => !usedIds.has(c.id)));
    while (chosen.length < 3 && rest.length) {
        const c = rest.shift();
        chosen.push(c);
        usedIds.add(c.id);
    }

    return chosen.map(raw => {
        const ch = resolveChallenge(raw);
        const diff = ch.dificultad || 1;
        const meta = DIFFICULTY_META[diff] || DIFFICULTY_META[1];
        return {
            challenge: ch,
            difficulty: diff,
            diffLabel: meta.label,
            extraCost: meta.extraCost,
            badgeClass: meta.badgeClass
        };
    });
}

export function buildOnTile(state, tileIndex, playerName, buildingType, challengeChoice) {
    const tile = state.tiles[tileIndex];
    const def = BUILDINGS[buildingType];
    if (!tile || tile.type !== 'solar' || tile.building || !def) return null;

    const totalCost = def.baseCost + challengeChoice.extraCost;
    if (!spendCoins(state, playerName, totalCost)) return null;

    tile.building = {
        type: buildingType,
        owner: playerName,
        level: 3, // Nace con escudo III
        challenge: challengeChoice.challenge,
        category: def.category,
        difficulty: challengeChoice.difficulty
    };
    return tile.building;
}

export function damageBuilding(state, tileIndex, amount = 1) {
    const tile = state.tiles[tileIndex];
    if (!tile || !tile.building) return { collapsed: false, newLevel: 0 };

    tile.building.level -= amount;
    if (tile.building.level <= 0) {
        const old = tile.building;
        tile.building = null;
        if (state.goldenTile === tileIndex) state.goldenTile = null;
        return { collapsed: true, newLevel: 0, oldBuilding: old };
    }
    return { collapsed: false, newLevel: tile.building.level };
}

/**
 * La carta dorada aparece cada 10 minutos sobre una casilla aleatoria que
 * tenga propietario obligatoriamente.
 */
export function trySpawnGoldenLottery(state, force = false) {
    if (state.goldenTile !== null) return null;
    if (!force && Date.now() < state.nextLotteryAt) return null;

    const built = allBuiltTiles(state);
    if (!built.length) return null;

    const picked = built[Math.floor(Math.random() * built.length)];
    state.goldenTile = picked.index;
    return picked;
}

export function clearGoldenLottery(state) {
    state.goldenTile = null;
    state.nextLotteryAt = Date.now() + LOTTERY_INTERVAL_MS;
}

export function nextPlayerTurn(state) {
    state.currentPlayerIdx = (state.currentPlayerIdx + 1) % state.players.length;
    state.phase = 'roll';
}
