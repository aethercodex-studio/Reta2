import {
    BUILDINGS,
    ROMAN_LEVELS,
    addCoins,
    allBuiltTiles,
    claimPot,
    damageBuilding,
    ownedBuiltTiles,
    spendCoins
} from './state.js';

/**
 * Terremoto (Esquina 18): baja 1 nivel a 2 edificios aleatorios del tablero.
 * Si alguno estaba a nivel I, se derrumba y el solar vuelve a quedar vacío.
 */
export function runEarthquake(state) {
    const built = allBuiltTiles(state);
    if (!built.length) {
        return {
            title: '¡TERREMOTO!',
            icon: 'fa-house-crack',
            desc: 'El suelo tiembla con fuerza... ¡pero todavía no hay edificios en pie que derribar!',
            hits: []
        };
    }

    const shuffled = [...built].sort(() => Math.random() - 0.5);
    const targets = shuffled.slice(0, Math.min(2, shuffled.length));
    const hits = [];

    targets.forEach(tile => {
        const b = tile.building;
        const bName = BUILDINGS[b.type].name;
        const owner = b.owner;
        const res = damageBuilding(state, tile.index, 1);

        hits.push({
            tileIndex: tile.index,
            tileName: tile.name,
            buildingName: bName,
            owner,
            collapsed: res.collapsed,
            newLevel: res.newLevel
        });
    });

    const lines = hits.map(h =>
        h.collapsed
            ? `💥 ${h.tileName} (${h.buildingName} de ${h.owner}) estaba en nivel I y se ha DERRUMBADO.`
            : `🪨 ${h.tileName} (${h.buildingName} de ${h.owner}) baja a escudo ${ROMAN_LEVELS[h.newLevel]}.`
    );

    return {
        title: '¡TERREMOTO!',
        icon: 'fa-house-crack',
        desc: `¡Un seísmo sacude el tablero!\n${lines.join('\n')}`,
        hits
    };
}

/** Redada Policial (Casilla 9): envía directo al Calabozo sin cobrar Salida. */
export function runPoliceRaid(state, player) {
    player.pos = 12;
    player.jailed = true;
    return {
        title: '¡REDADA POLICIAL!',
        icon: 'fa-handcuffs',
        desc: `¡La policía ha pillado a ${player.name}! Vas directo a El Calabozo (casilla 12) sin pasar por Salida.`
    };
}

/** Eventos urbanos rápidos (casillas 3, 15 y 21). */
export function runUrbanEvent(state, player) {
    const events = [
        // 1. Bote Central
        () => {
            if (state.pot > 0) {
                const before = state.pot;
                const { won, remainingPot } = claimPot(state, player.name);
                return {
                    title: '¡PREMIO DEL BOTE CENTRAL!',
                    icon: 'fa-sack-dollar',
                    tone: 'gold',
                    desc: won > 0
                        ? `¡${player.name} se lleva +${won} monedas del Bote Central (de ${before} acumuladas)!${remainingPot > 0 ? ` Sobran ${remainingPot} en el bote por el tope de 15.` : ''}`
                        : `Había ${before} monedas en el Bote Central, pero ya estás al tope de 15 monedas. ¡Se queda en el bote!`
                };
            }
            const { gained, toPot } = addCoins(state, player.name, 2);
            return {
                title: '¡LOTERÍA CALLEJERA!',
                icon: 'fa-coins',
                tone: 'good',
                desc: gained > 0
                    ? `El Bote Central estaba vacío, pero encuentras +${gained} monedas en la acera.${toPot > 0 ? ` (+${toPot} al Bote Central)` : ''}`
                    : 'Ya llevas el tope de 15 monedas: tus 2 monedas encontradas van al Bote Central.'
            };
        },

        // 2. Subvención Vecinal
        () => {
            const { gained, toPot } = addCoins(state, player.name, 2);
            return {
                title: 'SUBVENCIÓN MUNICIPAL',
                icon: 'fa-hand-holding-dollar',
                tone: 'good',
                desc: gained > 0
                    ? `El ayuntamiento te da una ayuda: +${gained} monedas.${toPot > 0 ? ` (+${toPot} al Bote Central)` : ''}`
                    : 'El ayuntamiento te da 2 monedas, pero por tope de cartera van directas al Bote Central.'
            };
        },

        // 3. Impuesto Urbano -> va al Bote Central
        () => {
            const props = ownedBuiltTiles(state, player.name);
            const tax = Math.min(player.coins, Math.max(1, props.length));
            if (tax > 0 && spendCoins(state, player.name, tax)) {
                state.pot += tax;
                return {
                    title: 'IMPUESTO DE LOCALES',
                    icon: 'fa-file-invoice-dollar',
                    tone: 'bad',
                    desc: `Pagas ${tax} moneda${tax > 1 ? 's' : ''} por tus locales. Ese dinero va al Bote Central (ahora: ${state.pot}).`
                };
            }
            return {
                title: 'IMPUESTO DE LOCALES',
                icon: 'fa-file-invoice-dollar',
                tone: 'bad',
                desc: `No tienes monedas para pagar al fisco... ¡te toca beber 1 trago!`
            };
        },

        // 4. Fiesta Clandestina: todos pagan 1 moneda al jugador
        () => {
            let collected = 0;
            const drinkers = [];
            state.players.forEach(other => {
                if (other.name === player.name) return;
                if (spendCoins(state, other.name, 1)) collected++;
                else drinkers.push(other.name);
            });
            const { gained, toPot } = addCoins(state, player.name, collected);
            const drinkNote = drinkers.length ? `\n(${drinkers.join(', ')} no tenían monedas y beben 1 trago)` : '';
            return {
                title: 'FIESTA CLANDESTINA',
                icon: 'fa-champagne-glasses',
                tone: 'good',
                desc: `Cada rival te paga 1 moneda de entrada. Recibes +${gained} monedas.${toPot > 0 ? ` (+${toPot} al Bote Central)` : ''}${drinkNote}`
            };
        },

        // 5. Reforma Express (+1 nivel gratis)
        () => {
            const upgradable = ownedBuiltTiles(state, player.name).filter(t => t.building.level < 5);
            if (upgradable.length) {
                const target = upgradable[Math.floor(Math.random() * upgradable.length)];
                target.building.level++;
                return {
                    title: 'REFORMA EXPRESS',
                    icon: 'fa-hammer',
                    tone: 'good',
                    desc: `¡Obra relámpago gratis! Tu ${BUILDINGS[target.building.type].name} en ${target.name} sube a escudo ${ROMAN_LEVELS[target.building.level]}.`,
                    highlightTile: target.index
                };
            }
            const { gained } = addCoins(state, player.name, 1);
            return {
                title: 'REFORMA EXPRESS',
                icon: 'fa-hammer',
                tone: 'good',
                desc: gained
                    ? 'No tenías edificios mejorables, así que te llevas +1 moneda de compensación.'
                    : 'No tenías edificios mejorables y tu cartera está llena (+1 al Bote Central).'
            };
        },

        // 6. Inspección de Sanidad (-1 nivel a un edificio propio)
        () => {
            const props = ownedBuiltTiles(state, player.name);
            if (!props.length) {
                return {
                    title: 'INSPECCIÓN DE SANIDAD',
                    icon: 'fa-clipboard-check',
                    tone: 'bad',
                    desc: 'No tienes ningún local que inspeccionar, pero por si acaso... ¡bebe 1 trago!'
                };
            }
            const target = props[Math.floor(Math.random() * props.length)];
            const bName = BUILDINGS[target.building.type].name;
            const res = damageBuilding(state, target.index, 1);
            return {
                title: 'INSPECCIÓN DE SANIDAD',
                icon: 'fa-clipboard-check',
                tone: 'bad',
                highlightTile: target.index,
                collapsed: res.collapsed,
                desc: res.collapsed
                    ? `¡Clausurado! Tu ${bName} en ${target.name} estaba en nivel I y ha sido derrumbado.`
                    : `Multa sanitaria: tu ${bName} en ${target.name} baja a escudo ${ROMAN_LEVELS[res.newLevel]}.`
            };
        },

        // 7. Chivatazo / Redada Sorpresa
        () => {
            player.pos = 12;
            player.jailed = true;
            return {
                title: '¡CHIVATAZO ANÓNIMO!',
                icon: 'fa-user-secret',
                tone: 'bad',
                jailed: true,
                desc: `Alguien te ha delatado... ¡Vas directo a El Calabozo (casilla 12) sin cobrar Salida!`
            };
        }
    ];

    // Si hay bote acumulado (>= 3), duplicamos la probabilidad de que salga el evento del Bote Central
    const idx = (state.pot >= 3 && Math.random() < 0.28)
        ? 0
        : Math.floor(Math.random() * events.length);
    return events[idx]();
}
