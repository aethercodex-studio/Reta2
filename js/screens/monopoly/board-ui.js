import {
    BUILDINGS,
    JAIL_BAIL,
    LOTTERY_COST,
    MAX_COINS,
    ROMAN_LEVELS,
    bribeCost,
    ownedBuiltTiles,
    upgradeCost
} from './state.js';
import { renderBuildingHtml, renderBuildingPreview } from './buildings.js';
import { syncBoard3D } from './board-3d.js';
import { renderIndexRows } from '../../utils/playerIndex.js';
import { activeEffects } from '../../utils/efectos.js';

let use3DMode = true;
export function set3DMode(enabled) { use3DMode = !!enabled; }

/** Coordenadas (fila, columna) en la rejilla 7x7 para el fallback 2D. */
function tileGridPos(index) {
    if (index <= 6) return { row: 1, col: index + 1 };
    if (index <= 12) return { row: index - 5, col: 7 };
    if (index <= 18) return { row: 7, col: 7 - (index - 12) };
    return { row: 7 - (index - 18), col: 1 };
}

export function renderMonopolyIndex(state) {
    const list = document.getElementById('monopoly-index-list');
    if (!list) return;

    const cp = state.players[state.currentPlayerIdx];
    renderIndexRows(list, state.players.map(p => {
        const props = ownedBuiltTiles(state, p.name).length;
        const jailTag = p.jailed ? ' <i class="fa-solid fa-handcuffs mp-jail-mini" title="En El Calabozo"></i>' : '';
        return {
            name: `${p.name}${jailTag}`,
            color: p.color,
            badge: `<span class="mp-idx-coins"><i class="fa-solid fa-coins"></i>${p.coins}/${MAX_COINS}</span>` +
                   `<span class="mp-idx-props" title="Edificios"><i class="fa-solid fa-building"></i>${props}</span>`,
            badgeClass: 'mp-index-badge',
            active: !!cp && cp.name === p.name,
            highlight: state.goldenWinners.includes(p.name),
            effects: activeEffects(p.name)
        };
    }));
}

export function renderBoard(state, animPlayerName = null) {
    if (use3DMode) {
        syncBoard3D(state, animPlayerName);
        return;
    }

    const board = document.getElementById('monopoly-board');
    if (!board) return;

    board.querySelectorAll('.mp-tile').forEach(el => el.remove());

    state.tiles.forEach(tile => {
        const el = document.createElement('div');
        const { row, col } = tileGridPos(tile.index);
        el.className = `mp-tile mp-type-${tile.type}`;
        if (['start', 'shop', 'jail', 'quake'].includes(tile.type)) el.classList.add('mp-corner');
        if (state.goldenTile === tile.index) el.classList.add('mp-tile-golden');
        el.id = `mp-tile-${tile.index}`;
        el.style.gridRow = String(row);
        el.style.gridColumn = String(col);

        const isGolden = state.goldenTile === tile.index;
        const goldenBanner = isGolden
            ? `<span class="mp-lottery-badge"><i class="fa-solid fa-crown"></i> LOTERÍA</span>`
            : '';

        if (tile.type === 'solar' && tile.building) {
            const owner = state.players.find(p => p.name === tile.building.owner);
            const ownerColor = owner ? owner.color : '#888';
            el.classList.add('mp-has-building');
            el.innerHTML = `
                <span class="mp-tile-num">${tile.index}</span>
                ${goldenBanner}
                ${renderBuildingHtml(tile.building, ownerColor)}
            `;
        } else if (tile.type === 'solar') {
            el.innerHTML = `
                <span class="mp-tile-num">${tile.index}</span>
                <i class="fa-solid ${tile.icon} mp-solar-icon"></i>
                <span class="mp-tile-name">${tile.name}</span>
                <span class="mp-solar-free">SOLAR LIBRE</span>
            `;
        } else {
            el.innerHTML = `
                <span class="mp-tile-num">${tile.index}</span>
                <i class="fa-solid ${tile.icon} mp-special-icon"></i>
                <span class="mp-tile-name">${tile.short}</span>
                ${tile.sub ? `<span class="mp-tile-sub">${tile.sub}</span>` : ''}
            `;
        }

        const here = state.players.filter(p => p.pos === tile.index);
        if (here.length) {
            const tokensWrap = document.createElement('div');
            tokensWrap.className = 'mp-tokens-wrap';
            here.forEach(p => {
                const tok = document.createElement('span');
                tok.className = 'mp-token';
                if (p.name === animPlayerName) tok.classList.add('mp-token-hop');
                if (p.jailed) tok.classList.add('mp-token-jailed');
                tok.style.backgroundColor = p.color;
                tok.title = p.name;
                tok.textContent = p.name.charAt(0);
                tokensWrap.appendChild(tok);
            });
            el.appendChild(tokensWrap);
        }

        board.appendChild(el);
    });
}

export function updateCenterHeader(state) {
    const cp = state.players[state.currentPlayerIdx];
    const turnEl = document.getElementById('mp-turn-label');
    const potEl = document.getElementById('mp-pot-value');
    const lotEl = document.getElementById('mp-lottery-timer');

    if (turnEl && cp) {
        turnEl.innerHTML = `Turno de: <span class="mp-player-pill" style="background:${cp.color}">${cp.name}</span>` +
            ` <span class="mp-turn-coins"><i class="fa-solid fa-coins"></i> ${cp.coins}/${MAX_COINS}</span>`;
    }
    if (potEl) potEl.textContent = String(state.pot);

    if (lotEl) {
        if (state.goldenTile !== null) {
            const gt = state.tiles[state.goldenTile];
            lotEl.innerHTML = `<i class="fa-solid fa-crown"></i> ¡LOTERÍA en #${state.goldenTile} (${gt.name})!`;
            lotEl.classList.add('active');
        } else {
            const rem = Math.max(0, Math.ceil((state.nextLotteryAt - Date.now()) / 1000));
            const m = Math.floor(rem / 60);
            const s = rem % 60;
            lotEl.innerHTML = `<i class="fa-solid fa-clock"></i> Lotería: ${m}:${String(s).padStart(2, '0')}`;
            lotEl.classList.remove('active');
        }
    }
}

export function setCenterHtml(html) {
    const body = document.getElementById('mp-center-body');
    if (body) body.innerHTML = html;
}

export function renderRollPanel(player, onRoll) {
    setCenterHtml(`
        <div class="mp-action-card">
            <p class="mp-action-kicker">Tira el dado para avanzar</p>
            <div class="mp-dice-box" id="mp-dice-box" title="Haz clic para tirar">
                <i class="fa-solid fa-dice-five" id="mp-dice-icon"></i>
            </div>
            <button type="button" class="cartoon-btn mp-btn-primary" id="mp-btn-roll">
                <i class="fa-solid fa-dice"></i> TIRAR DADO
            </button>
        </div>
    `);
    const btn = document.getElementById('mp-btn-roll');
    const box = document.getElementById('mp-dice-box');
    const trigger = () => {
        btn.disabled = true;
        box.style.pointerEvents = 'none';
        onRoll();
    };
    btn.onclick = trigger;
    box.onclick = trigger;
}

export function renderJailTurnPanel(player, onPayBail, onDrinkBail) {
    const canPay = player.coins >= JAIL_BAIL;
    setCenterHtml(`
        <div class="mp-action-card mp-card-jail">
            <div class="mp-action-icon"><i class="fa-solid fa-handcuffs"></i></div>
            <h3>¡ESTÁS EN EL CALABOZO!</h3>
            <p>${player.name}, para salir y poder tirar este turno elige:</p>
            <div class="mp-btn-row">
                <button type="button" class="cartoon-btn mp-btn-gold" id="mp-jail-pay" ${canPay ? '' : 'disabled'}>
                    <i class="fa-solid fa-coins"></i> Pagar fianza (${JAIL_BAIL} monedas)
                </button>
                <button type="button" class="cartoon-btn mp-btn-danger" id="mp-jail-drink">
                    <i class="fa-solid fa-beer-mug-empty"></i> Beber 1 chupito / 2 tragos
                </button>
            </div>
        </div>
    `);
    const payBtn = document.getElementById('mp-jail-pay');
    if (payBtn && canPay) payBtn.onclick = onPayBail;
    document.getElementById('mp-jail-drink').onclick = onDrinkBail;
}

export function renderStartUpgradePanel(player, ownedUpgradables, gained, toPot, onUpgradeOne, onSkip) {
    const rows = ownedUpgradables.map(t => {
        const nextLv = t.building.level + 1;
        const cost = nextLv <= 3 ? 1 : 2;
        const can = player.coins >= cost;
        const def = BUILDINGS[t.building.type];
        return `
            <div class="mp-upgrade-row">
                <span><strong>#${t.index} ${t.name}</strong> (${def.short} · ${ROMAN_LEVELS[t.building.level]} → ${ROMAN_LEVELS[nextLv]})</span>
                <button type="button" class="cartoon-btn mp-btn-sm mp-btn-gold" data-tile="${t.index}" ${can ? '' : 'disabled'}>
                    +1 (${cost} <i class="fa-solid fa-coins"></i>)
                </button>
            </div>
        `;
    }).join('');

    const potMsg = toPot > 0 ? ` (+${toPot} al Bote Central)` : '';
    setCenterHtml(`
        <div class="mp-action-card">
            <div class="mp-action-icon gold"><i class="fa-solid fa-flag-checkered"></i></div>
            <h3>DÍA DE COBRO (SALIDA)</h3>
            <p>${player.name} cobra <strong>+${gained} monedas</strong>${potMsg}. ¿Quieres reparar/mejorar +1 nivel uno de tus edificios?</p>
            <div class="mp-upgrade-list">${rows || '<p class="mp-muted">No tienes edificios mejorables.</p>'}</div>
            <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-start-skip">Continuar</button>
        </div>
    `);

    document.querySelectorAll('.mp-upgrade-row button[data-tile]').forEach(btn => {
        btn.onclick = () => onUpgradeOne(Number(btn.dataset.tile));
    });
    document.getElementById('mp-start-skip').onclick = onSkip;
}

export function renderShopPanel(player, ownedUpgradables, onSelectUpgrade, onDone) {
    const cards = ownedUpgradables.map(t => {
        const b = t.building;
        const def = BUILDINGS[b.type];
        const lv = b.level;
        const buttons = [];
        for (let target = lv + 1; target <= 5; target++) {
            const cost = upgradeCost(lv, target);
            const ok = player.coins >= cost;
            const kind = target <= 3 ? 'Reparar' : 'Reforzar';
            buttons.push(`
                <button type="button" class="cartoon-btn mp-btn-sm ${target >= 4 ? 'mp-btn-gold' : 'mp-btn-primary'}"
                    data-tile="${t.index}" data-target="${target}" ${ok ? '' : 'disabled'}>
                    ${kind} a ${ROMAN_LEVELS[target]} (${cost}<i class="fa-solid fa-coins"></i>)
                </button>
            `);
        }
        return `
            <div class="mp-shop-item">
                <div class="mp-shop-head">
                    <strong>#${t.index} ${t.name}</strong> · ${def.name} (Escudo ${ROMAN_LEVELS[lv]})
                </div>
                <div class="mp-shop-btns">${buttons.join('')}</div>
            </div>
        `;
    }).join('');

    setCenterHtml(`
        <div class="mp-action-card">
            <div class="mp-action-icon"><i class="fa-solid fa-wrench"></i></div>
            <h3>TIENDA DE REPARACIÓN I</h3>
            <p>Tienes <strong>${player.coins} monedas</strong>. Repara (1/nv hasta III) o refuerza (2/nv a IV y V).</p>
            <div class="mp-upgrade-list">${cards || '<p class="mp-muted">No tienes edificios que puedan subir de nivel.</p>'}</div>
            <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-shop-done">Salir de la tienda</button>
        </div>
    `);

    document.querySelectorAll('.mp-shop-btns button[data-tile]').forEach(btn => {
        btn.onclick = () => onSelectUpgrade(Number(btn.dataset.tile), Number(btn.dataset.target));
    });
    document.getElementById('mp-shop-done').onclick = onDone;
}

export function renderChooseBuildingPanel(tile, player, onPickBuilding, onSkip) {
    const cards = Object.values(BUILDINGS).map(def => {
        const canAfford = player.coins >= def.baseCost;
        return `
            <button type="button" class="mp-build-opt cartoon-box mp-cat-${def.category}" data-btype="${def.id}" ${canAfford ? '' : 'disabled'}>
                <div class="mp-build-preview">${renderBuildingPreview(def.id)}</div>
                <span class="mp-build-name">${def.name}</span>
                <span class="mp-build-cat">Cat: ${def.catLabel}</span>
                <span class="mp-build-cost">${def.baseCost} <i class="fa-solid fa-coins"></i> base</span>
            </button>
        `;
    }).join('');

    setCenterHtml(`
        <div class="mp-action-card">
            <h3>SOLAR LIBRE · #${tile.index} ${tile.name}</h3>
            <p>Elige qué construir (nace con Escudo <strong>III</strong>). Tienes <strong>${player.coins} monedas</strong>.</p>
            <div class="mp-build-grid">${cards}</div>
            <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-build-skip">No construir (Pasar)</button>
        </div>
    `);

    document.querySelectorAll('.mp-build-opt').forEach(btn => {
        btn.onclick = () => onPickBuilding(btn.dataset.btype);
    });
    document.getElementById('mp-build-skip').onclick = onSkip;
}

export function renderChooseChallengePanel(tile, player, buildingType, options, onPickChallenge, onBack, onSkip) {
    const def = BUILDINGS[buildingType];
    const cards = options.map((opt, idx) => {
        const total = def.baseCost + opt.extraCost;
        const ok = player.coins >= total;
        return `
            <button type="button" class="mp-chal-opt cartoon-box" data-idx="${idx}" ${ok ? '' : 'disabled'}>
                <div class="mp-chal-top">
                    <span class="mp-diff-badge ${opt.badgeClass}">${opt.diffLabel} (+${opt.extraCost})</span>
                    <span class="mp-chal-total">Total: ${total} <i class="fa-solid fa-coins"></i></span>
                </div>
                <div class="mp-chal-title"><i class="fa-solid ${opt.challenge.icon}"></i> ${opt.challenge.text}</div>
                <div class="mp-chal-desc">${opt.challenge.description}</div>
            </button>
        `;
    }).join('');

    setCenterHtml(`
        <div class="mp-action-card">
            <h3>ELIGE EL RETO · ${def.name}</h3>
            <p>Coste total = Edificio (${def.baseCost}) + Dificultad. Tienes <strong>${player.coins} monedas</strong>.</p>
            <div class="mp-chal-list">${cards}</div>
            <div class="mp-btn-row">
                <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-chal-back">Elegir otro edificio</button>
                <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-chal-skip">No construir</button>
            </div>
        </div>
    `);

    document.querySelectorAll('.mp-chal-opt').forEach(btn => {
        btn.onclick = () => onPickChallenge(options[Number(btn.dataset.idx)]);
    });
    document.getElementById('mp-chal-back').onclick = onBack;
    document.getElementById('mp-chal-skip').onclick = onSkip;
}

export function renderSwapChallengePanel(tile, options, onPick, onKeep) {
    const cards = options.map((opt, idx) => `
        <button type="button" class="mp-chal-opt cartoon-box" data-idx="${idx}">
            <div class="mp-chal-top">
                <span class="mp-diff-badge ${opt.badgeClass}">${opt.diffLabel}</span>
                <span class="mp-chal-total">Gratis por refuerzo</span>
            </div>
            <div class="mp-chal-title"><i class="fa-solid ${opt.challenge.icon}"></i> ${opt.challenge.text}</div>
            <div class="mp-chal-desc">${opt.challenge.description}</div>
        </button>
    `).join('');

    setCenterHtml(`
        <div class="mp-action-card">
            <h3>¡REFUERZO COMPLETADO!</h3>
            <p>Has subido <strong>${tile.name}</strong> a nivel ${ROMAN_LEVELS[tile.building.level]}. ¿Quieres cambiar su carta de reto?</p>
            <div class="mp-chal-list">${cards}</div>
            <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-keep-chal">Mantener reto actual</button>
        </div>
    `);

    document.querySelectorAll('.mp-chal-opt').forEach(btn => {
        btn.onclick = () => onPick(options[Number(btn.dataset.idx)]);
    });
    document.getElementById('mp-keep-chal').onclick = onKeep;
}

export function renderOwnBuildingPanel(tile, player, onUpgrade, onDone) {
    const b = tile.building;
    const def = BUILDINGS[b.type];
    const buttons = [];
    for (let target = b.level + 1; target <= 5; target++) {
        const cost = upgradeCost(b.level, target);
        const ok = player.coins >= cost;
        const kind = target <= 3 ? 'Reparar' : 'Reforzar';
        buttons.push(`
            <button type="button" class="cartoon-btn mp-btn-sm ${target >= 4 ? 'mp-btn-gold' : 'mp-btn-primary'}"
                data-target="${target}" ${ok ? '' : 'disabled'}>
                ${kind} a ${ROMAN_LEVELS[target]} (${cost}<i class="fa-solid fa-coins"></i>)
            </button>
        `);
    }

    setCenterHtml(`
        <div class="mp-action-card">
            <h3>TU PROPIEDAD · ${tile.name}</h3>
            <p><strong>${def.name}</strong> · Escudo <strong>${ROMAN_LEVELS[b.level]}</strong> · Reto: <em>${b.challenge.text}</em></p>
            <div class="mp-btn-row">${buttons.join('') || '<span class="mp-muted">¡Ya está al nivel máximo V!</span>'}</div>
            <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-own-done">Terminar turno</button>
        </div>
    `);

    document.querySelectorAll('.mp-btn-row button[data-target]').forEach(btn => {
        btn.onclick = () => onUpgrade(Number(btn.dataset.target));
    });
    document.getElementById('mp-own-done').onclick = onDone;
}

export function renderRivalBuildingPanel(tile, player, onBribe, onDoChallenge) {
    const b = tile.building;
    const def = BUILDINGS[b.type];
    const cost = bribeCost(b);
    const canBribe = player.coins >= cost;

    setCenterHtml(`
        <div class="mp-action-card mp-card-rival">
            <h3>TERRITORIO DE ${b.owner}</h3>
            <p>Caíste en <strong>${def.name}</strong> (#${tile.index} ${tile.name}) · Escudo <strong>${ROMAN_LEVELS[b.level]}</strong></p>
            <p class="mp-bribe-note">¿Cumples el reto o sobornas al dueño?</p>
            <div class="mp-btn-row">
                <button type="button" class="cartoon-btn mp-btn-gold" id="mp-btn-bribe" ${canBribe ? '' : 'disabled'}>
                    <i class="fa-solid fa-hand-holding-dollar"></i> Sobornar (${cost} monedas)
                </button>
                <button type="button" class="cartoon-btn mp-btn-danger" id="mp-btn-challenge">
                    <i class="fa-solid fa-bolt"></i> Cumplir Reto (+1 moneda / -1 escudo)
                </button>
            </div>
        </div>
    `);

    const bribeBtn = document.getElementById('mp-btn-bribe');
    if (bribeBtn && canBribe) bribeBtn.onclick = onBribe;
    document.getElementById('mp-btn-challenge').onclick = onDoChallenge;
}

export function renderLotteryPromptPanel(tile, player, onJoin, onSkip) {
    const owner = tile.building.owner;
    const canPay = player.coins >= LOTTERY_COST;
    setCenterHtml(`
        <div class="mp-action-card mp-card-lottery">
            <div class="mp-action-icon gold"><i class="fa-solid fa-crown"></i></div>
            <h3>¡CASILLA DORADA · LA LOTERÍA!</h3>
            <p>¡Has caído en la lotería sobre el edificio de <strong>${owner}</strong>! ¿Participas por <strong>${LOTTERY_COST} moneda</strong> en un Piedra, Papel o Tijera por la <strong>CARTA DORADA</strong>?</p>
            <div class="mp-btn-row">
                <button type="button" class="cartoon-btn mp-btn-gold" id="mp-lot-join" ${canPay ? '' : 'disabled'}>
                    <i class="fa-solid fa-hand-scissors"></i> Participar (${LOTTERY_COST} moneda)
                </button>
                <button type="button" class="cartoon-btn mp-btn-neutral" id="mp-lot-skip">Pasar de la lotería</button>
            </div>
        </div>
    `);
    const joinBtn = document.getElementById('mp-lot-join');
    if (joinBtn && canPay) joinBtn.onclick = onJoin;
    document.getElementById('mp-lot-skip').onclick = onSkip;
}

export function renderLotteryRpsPanel(challenger, owner, onPickWinner) {
    setCenterHtml(`
        <div class="mp-action-card mp-card-lottery">
            <div class="mp-action-icon gold"><i class="fa-solid fa-hand-scissors"></i></div>
            <h3>¡PIEDRA, PAPEL O TIJERA!</h3>
            <p>Jugad en persona <strong>${challenger.name}</strong> vs <strong>${owner}</strong>.<br>Marcad quién ha ganado para darle la <strong>CARTA DORADA</strong>:</p>
            <div class="mp-btn-row">
                <button type="button" class="cartoon-btn mp-btn-primary" id="mp-rps-p1">
                    <i class="fa-solid fa-trophy"></i> Ganó ${challenger.name}
                </button>
                <button type="button" class="cartoon-btn mp-btn-gold" id="mp-rps-p2">
                    <i class="fa-solid fa-trophy"></i> Ganó ${owner}
                </button>
            </div>
        </div>
    `);
    document.getElementById('mp-rps-p1').onclick = () => onPickWinner(challenger.name);
    document.getElementById('mp-rps-p2').onclick = () => onPickWinner(owner);
}

export function renderMessagePanel({ title, icon, desc, tone = 'info', buttonText = 'Continuar', onContinue }) {
    setCenterHtml(`
        <div class="mp-action-card mp-tone-${tone}">
            <div class="mp-action-icon"><i class="fa-solid ${icon}"></i></div>
            <h3>${title}</h3>
            <p class="mp-msg-desc">${desc}</p>
            <button type="button" class="cartoon-btn mp-btn-primary" id="mp-msg-ok">${buttonText}</button>
        </div>
    `);
    document.getElementById('mp-msg-ok').onclick = onContinue;
}
