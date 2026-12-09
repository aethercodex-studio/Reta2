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
import { renderBuildingHtml } from './buildings.js';
import { getBuildingThumbnail, setDieClickHandler, syncBoard3D } from './board-3d.js';
import { CATEGORY_STYLE, tonePlayerColor } from './palette.js';
import { renderIndexRows } from '../../utils/playerIndex.js';
import { activeEffects } from '../../utils/efectos.js';

let use3DMode = true;
export function set3DMode(enabled) { use3DMode = !!enabled; }
export function is3DMode() { return use3DMode; }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coins = n => `<span class="mp-amt">${n}<i class="fa-solid fa-coins"></i></span>`;
const dot = color => `<span class="mp-dot" style="background:${tonePlayerColor(color)}"></span>`;

// ================= MARCADOR, TURNO Y ESTADÍSTICAS =================

export function renderMonopolyIndex(state) {
    const list = document.getElementById('monopoly-index-list');
    if (!list) return;

    const cp = state.players[state.currentPlayerIdx];
    renderIndexRows(list, state.players.map(p => {
        const props = ownedBuiltTiles(state, p.name).length;
        const jailTag = p.jailed ? ' <i class="fa-solid fa-handcuffs mp-jail-mini" title="En El Calabozo"></i>' : '';
        const pct = Math.round((p.coins / MAX_COINS) * 100);
        return {
            name: `${esc(p.name)}${jailTag}`,
            color: tonePlayerColor(p.color),
            badge:
                `<span class="mp-idx-coins" title="${p.coins} de ${MAX_COINS} monedas"><i class="fa-solid fa-coins"></i>${p.coins}</span>` +
                `<span class="mp-idx-props" title="Edificios"><i class="fa-solid fa-building"></i>${props}</span>` +
                `<span class="mp-meter" aria-hidden="true"><span style="width:${pct}%"></span></span>`,
            badgeClass: 'mp-index-badge',
            active: !!cp && cp.name === p.name,
            highlight: state.goldenWinners.includes(p.name),
            effects: activeEffects(p.name)
        };
    }));
}

export function updateCenterHeader(state) {
    const cp = state.players[state.currentPlayerIdx];
    const turnEl = document.getElementById('mp-turn-label');
    const potEl = document.getElementById('mp-pot-value');
    const lotEl = document.getElementById('mp-lottery-timer');

    if (turnEl && cp) {
        const html =
            `<span class="mp-turn-kicker">Turno</span>${dot(cp.color)}` +
            `<strong class="mp-turn-name">${esc(cp.name)}</strong>` +
            `<span class="mp-turn-coins"><i class="fa-solid fa-coins"></i>${cp.coins}<small>/${MAX_COINS}</small></span>`;
        if (turnEl.innerHTML !== html) turnEl.innerHTML = html;
    }
    if (potEl) potEl.textContent = String(state.pot);

    if (lotEl) {
        let html;
        if (state.goldenTile !== null) {
            const gt = state.tiles[state.goldenTile];
            html = `<i class="fa-solid fa-crown"></i><span class="mp-stat-label">Lotería</span><strong>${esc(gt.name)}</strong>`;
            lotEl.classList.add('is-active');
        } else {
            const rem = Math.max(0, Math.ceil((state.nextLotteryAt - Date.now()) / 1000));
            const m = Math.floor(rem / 60);
            const s = rem % 60;
            html = `<i class="fa-solid fa-crown"></i><span class="mp-stat-label">Lotería en</span><strong>${m}:${String(s).padStart(2, '0')}</strong>`;
            lotEl.classList.remove('is-active');
        }
        if (lotEl.innerHTML !== html) lotEl.innerHTML = html;
    }
}

// ================= CONTENEDOR CENTRAL =================

/** mode: 'card' (tarjeta sobre la plaza) o 'prompt' (aviso pequeño bajo la bola). */
export function setCenterHtml(html, mode = 'card') {
    const body = document.getElementById('mp-center-body');
    if (!body) return;
    if (mode !== 'prompt') setDieClickHandler(null);
    body.className = `mp-center-body is-${mode}`;
    body.innerHTML = html;
    // Reinicia la animación de entrada
    const el = body.firstElementChild;
    if (el) {
        el.classList.remove('mp-enter');
        void el.offsetWidth;
        el.classList.add('mp-enter');
    }
}

function card({ tone = 'info', icon = null, kicker = '', title, text = '', body = '', actions = '', wide = false }) {
    return `
        <div class="mp-card mp-ui mp-tone-${tone}${wide ? ' mp-card-wide' : ''}">
            <div class="mp-card-head">
                ${icon ? `<span class="mp-card-icon"><i class="fa-solid ${icon}"></i></span>` : ''}
                <div class="mp-card-heading">
                    ${kicker ? `<span class="mp-kicker">${kicker}</span>` : ''}
                    <h3 class="mp-card-title">${title}</h3>
                </div>
            </div>
            ${text ? `<p class="mp-card-text">${text}</p>` : ''}
            ${body}
            ${actions ? `<div class="mp-actions">${actions}</div>` : ''}
        </div>
    `;
}

function btn(id, label, variant = 'primary', { icon = null, disabled = false, data = '' } = {}) {
    return `<button type="button" class="mp-btn mp-btn-${variant}"${id ? ` id="${id}"` : ''}${data}${disabled ? ' disabled' : ''}>` +
        `${icon ? `<i class="fa-solid ${icon}"></i>` : ''}<span>${label}</span></button>`;
}

function on(id, fn) {
    const el = document.getElementById(id);
    if (el && !el.disabled) el.onclick = fn;
}

// ================= TIRADA =================

export function renderRollPanel(player, onRoll) {
    const fallbackDice = use3DMode ? '' : `
        <div class="mp-dice-box" id="mp-dice-box" title="Haz clic para tirar">
            <i class="fa-solid fa-dice-five" id="mp-dice-icon"></i>
        </div>`;

    setCenterHtml(`
        <div class="mp-prompt mp-ui">
            ${fallbackDice}
            <div class="mp-prompt-who">${dot(player.color)}<strong>${esc(player.name)}</strong></div>
            <button type="button" class="mp-btn mp-btn-primary mp-btn-roll" id="mp-btn-roll"
                title="${use3DMode ? 'También puedes tocar la bola de cristal' : 'Tirar el dado'}">
                <i class="fa-solid fa-dice"></i><span>Tirar dado</span><kbd>Espacio</kbd>
            </button>
        </div>
    `, 'prompt');

    const button = document.getElementById('mp-btn-roll');
    const box = document.getElementById('mp-dice-box');
    let fired = false;
    const trigger = () => {
        if (fired) return;
        fired = true;
        button.disabled = true;
        if (box) box.style.pointerEvents = 'none';
        setDieClickHandler(null);
        document.getElementById('mp-center-body')?.classList.add('is-rolling');
        onRoll();
    };
    button.onclick = trigger;
    if (box) box.onclick = trigger;
    if (use3DMode) setDieClickHandler(trigger);
}

export function renderRollResult(player, value) {
    setCenterHtml(`
        <div class="mp-roll-result mp-ui">
            <span class="mp-roll-num">${value}</span>
            <span class="mp-roll-text">${dot(player.color)}<strong>${esc(player.name)}</strong> avanza ${value} casilla${value > 1 ? 's' : ''}</span>
        </div>
    `, 'prompt');
}

// ================= PANELES DE ACCIÓN =================

export function renderJailTurnPanel(player, onPayBail, onDrinkBail) {
    const canPay = player.coins >= JAIL_BAIL;
    setCenterHtml(card({
        tone: 'bad',
        icon: 'fa-handcuffs',
        kicker: 'El Calabozo',
        title: `${esc(player.name)} está entre rejas`,
        text: 'Para salir y tirar este turno, elige cómo pagar la fianza.',
        actions:
            btn('mp-jail-pay', `Pagar fianza · ${coins(JAIL_BAIL)}`, 'gold', { icon: 'fa-coins', disabled: !canPay }) +
            btn('mp-jail-drink', 'Beber 1 chupito o 2 tragos', 'secondary', { icon: 'fa-beer-mug-empty' })
    }));
    on('mp-jail-pay', onPayBail);
    on('mp-jail-drink', onDrinkBail);
}

export function renderStartUpgradePanel(player, ownedUpgradables, gained, toPot, onUpgradeOne, onSkip) {
    const rows = ownedUpgradables.map(t => {
        const nextLv = t.building.level + 1;
        const cost = nextLv <= 3 ? 1 : 2;
        const def = BUILDINGS[t.building.type];
        return `
            <div class="mp-row">
                <div class="mp-row-main">
                    <strong>${esc(t.name)}</strong>
                    <span class="mp-row-sub">${def.name} · Escudo ${ROMAN_LEVELS[t.building.level]} → ${ROMAN_LEVELS[nextLv]}</span>
                </div>
                ${btn(null, `+1 · ${coins(cost)}`, 'gold', { disabled: player.coins < cost, data: ` data-tile="${t.index}"` })}
            </div>
        `;
    }).join('');

    const potMsg = toPot > 0 ? ` (+${toPot} al Bote Central)` : '';
    setCenterHtml(card({
        tone: 'good',
        icon: 'fa-flag-checkered',
        kicker: 'Salida · día de cobro',
        title: `+${gained} monedas para ${esc(player.name)}`,
        text: `Cobras${potMsg}. ¿Reparas o mejoras uno de tus edificios un nivel?`,
        body: `<div class="mp-list">${rows || '<p class="mp-muted">No tienes edificios mejorables.</p>'}</div>`,
        actions: btn('mp-start-skip', 'Continuar', 'secondary')
    }));

    document.querySelectorAll('#mp-center-body button[data-tile]').forEach(b => {
        if (!b.disabled) b.onclick = () => onUpgradeOne(Number(b.dataset.tile));
    });
    on('mp-start-skip', onSkip);
}

function upgradeButtons(tileIndex, lv, playerCoins) {
    const out = [];
    for (let target = lv + 1; target <= 5; target++) {
        const cost = upgradeCost(lv, target);
        const kind = target <= 3 ? 'Reparar' : 'Reforzar';
        out.push(btn(null, `${kind} a ${ROMAN_LEVELS[target]} · ${coins(cost)}`, target >= 4 ? 'gold' : 'primary', {
            disabled: playerCoins < cost,
            data: `${tileIndex !== null ? ` data-tile="${tileIndex}"` : ''} data-target="${target}"`
        }));
    }
    return out.join('');
}

export function renderShopPanel(player, ownedUpgradables, onSelectUpgrade, onDone) {
    const items = ownedUpgradables.map(t => {
        const b = t.building;
        const def = BUILDINGS[b.type];
        return `
            <div class="mp-row mp-row-stack">
                <div class="mp-row-main">
                    <strong>${esc(t.name)}</strong>
                    <span class="mp-row-sub">${def.name} · Escudo ${ROMAN_LEVELS[b.level]}</span>
                </div>
                <div class="mp-row-btns">${upgradeButtons(t.index, b.level, player.coins)}</div>
            </div>
        `;
    }).join('');

    setCenterHtml(card({
        tone: 'info',
        icon: 'fa-wrench',
        kicker: 'Tienda de reparación',
        title: 'Obras y refuerzos',
        text: `Tienes ${coins(player.coins)}. Reparar hasta III cuesta 1 por nivel; reforzar a IV y V, 2 por nivel.`,
        body: `<div class="mp-list">${items || '<p class="mp-muted">No tienes edificios que puedan subir de nivel.</p>'}</div>`,
        actions: btn('mp-shop-done', 'Salir de la tienda', 'secondary')
    }));

    document.querySelectorAll('#mp-center-body button[data-target]').forEach(b => {
        if (!b.disabled) b.onclick = () => onSelectUpgrade(Number(b.dataset.tile), Number(b.dataset.target));
    });
    on('mp-shop-done', onDone);
}

function buildingThumb(def) {
    const src = use3DMode ? getBuildingThumbnail(def.id) : null;
    return src
        ? `<img class="mp-thumb-img" src="${src}" alt="">`
        : `<i class="fa-solid ${def.icon}"></i>`;
}

export function renderChooseBuildingPanel(tile, player, onPickBuilding, onSkip) {
    const options = Object.values(BUILDINGS).map(def => {
        const cat = CATEGORY_STYLE[def.category];
        const canAfford = player.coins >= def.baseCost;
        return `
            <button type="button" class="mp-option mp-option-build" data-btype="${def.id}" ${canAfford ? '' : 'disabled'}>
                <span class="mp-thumb">${buildingThumb(def)}</span>
                <span class="mp-option-main">
                    <span class="mp-option-title">${def.name}</span>
                    <span class="mp-cat" style="--cat:${cat.base}">Retos ${cat.label}</span>
                </span>
                <span class="mp-option-cost">desde ${coins(def.baseCost)}</span>
            </button>
        `;
    }).join('');

    setCenterHtml(card({
        icon: 'fa-location-dot',
        kicker: `Solar libre · Nº ${tile.index}`,
        title: esc(tile.name),
        text: `¿Qué construyes? Nace con Escudo III. Tienes ${coins(player.coins)}.`,
        body: `<div class="mp-options">${options}</div>`,
        actions: btn('mp-build-skip', 'No construir', 'ghost')
    }));

    document.querySelectorAll('.mp-option-build').forEach(b => {
        if (!b.disabled) b.onclick = () => onPickBuilding(b.dataset.btype);
    });
    on('mp-build-skip', onSkip);
}

function challengeOption(opt, idx, { cost = null, disabled = false, note = '' } = {}) {
    return `
        <button type="button" class="mp-option mp-option-chal" data-idx="${idx}" ${disabled ? 'disabled' : ''}>
            <span class="mp-option-top">
                <span class="mp-diff ${opt.badgeClass}">${opt.diffLabel}</span>
                <span class="mp-option-cost">${cost !== null ? `Total ${coins(cost)}` : note}</span>
            </span>
            <span class="mp-option-title"><i class="fa-solid ${opt.challenge.icon}"></i>${esc(opt.challenge.text)}</span>
            <span class="mp-option-desc">${esc(opt.challenge.description)}</span>
        </button>
    `;
}

export function renderChooseChallengePanel(tile, player, buildingType, options, onPickChallenge, onBack, onSkip) {
    const def = BUILDINGS[buildingType];
    const list = options.map((opt, idx) => {
        const total = def.baseCost + opt.extraCost;
        return challengeOption(opt, idx, { cost: total, disabled: player.coins < total });
    }).join('');

    setCenterHtml(card({
        icon: def.icon,
        kicker: `${def.name} · ${esc(tile.name)}`,
        title: 'Elige el reto del local',
        text: `Coste = edificio (${def.baseCost}) + dificultad. Tienes ${coins(player.coins)}.`,
        body: `<div class="mp-options">${list}</div>`,
        actions: btn('mp-chal-back', 'Otro edificio', 'secondary', { icon: 'fa-arrow-left' }) + btn('mp-chal-skip', 'No construir', 'ghost'),
        wide: true
    }));

    document.querySelectorAll('.mp-option-chal').forEach(b => {
        if (!b.disabled) b.onclick = () => onPickChallenge(options[Number(b.dataset.idx)]);
    });
    on('mp-chal-back', onBack);
    on('mp-chal-skip', onSkip);
}

export function renderSwapChallengePanel(tile, options, onPick, onKeep) {
    const list = options.map((opt, idx) => challengeOption(opt, idx, { note: 'Gratis' })).join('');

    setCenterHtml(card({
        tone: 'gold',
        icon: 'fa-shield-halved',
        kicker: 'Refuerzo completado',
        title: `${esc(tile.name)} sube a Escudo ${ROMAN_LEVELS[tile.building.level]}`,
        text: '¿Quieres cambiar el reto del local?',
        body: `<div class="mp-options">${list}</div>`,
        actions: btn('mp-keep-chal', 'Mantener reto actual', 'secondary'),
        wide: true
    }));

    document.querySelectorAll('.mp-option-chal').forEach(b => {
        b.onclick = () => onPick(options[Number(b.dataset.idx)]);
    });
    on('mp-keep-chal', onKeep);
}

export function renderOwnBuildingPanel(tile, player, onUpgrade, onDone) {
    const b = tile.building;
    const def = BUILDINGS[b.type];
    const buttons = upgradeButtons(null, b.level, player.coins);

    setCenterHtml(card({
        tone: 'good',
        icon: def.icon,
        kicker: 'Tu propiedad',
        title: `${def.name} · ${esc(tile.name)}`,
        text: `Escudo <strong>${ROMAN_LEVELS[b.level]}</strong> · Reto: <em>${esc(b.challenge.text)}</em>`,
        body: buttons ? `<div class="mp-btn-grid">${buttons}</div>` : '<p class="mp-muted">Ya está al nivel máximo (V).</p>',
        actions: btn('mp-own-done', 'Terminar turno', 'secondary')
    }));

    document.querySelectorAll('#mp-center-body button[data-target]').forEach(bt => {
        if (!bt.disabled) bt.onclick = () => onUpgrade(Number(bt.dataset.target));
    });
    on('mp-own-done', onDone);
}

export function renderRivalBuildingPanel(tile, player, onBribe, onDoChallenge) {
    const b = tile.building;
    const def = BUILDINGS[b.type];
    const cost = bribeCost(b);
    const canBribe = player.coins >= cost;

    setCenterHtml(card({
        tone: 'bad',
        icon: def.icon,
        kicker: `Territorio de ${esc(b.owner)}`,
        title: `${def.name} · ${esc(tile.name)}`,
        text: `Escudo <strong>${ROMAN_LEVELS[b.level]}</strong> · Reto: <em>${esc(b.challenge.text)}</em><br>¿Cumples el reto o sobornas al dueño?`,
        actions:
            btn('mp-btn-bribe', `Sobornar · ${coins(cost)}`, 'gold', { icon: 'fa-hand-holding-dollar', disabled: !canBribe }) +
            btn('mp-btn-challenge', 'Cumplir reto', 'danger', { icon: 'fa-bolt' }),
        body: '<p class="mp-fine">Cumplir: +1 moneda para ti y para el dueño, y el edificio pierde un nivel.</p>'
    }));

    on('mp-btn-bribe', onBribe);
    on('mp-btn-challenge', onDoChallenge);
}

export function renderLotteryPromptPanel(tile, player, onJoin, onSkip) {
    const owner = tile.building.owner;
    const canPay = player.coins >= LOTTERY_COST;
    setCenterHtml(card({
        tone: 'gold',
        icon: 'fa-crown',
        kicker: 'Casilla dorada · La Lotería',
        title: '¿Te la juegas por la Carta Dorada?',
        text: `Has caído en la lotería sobre el local de <strong>${esc(owner)}</strong>. Por ${coins(LOTTERY_COST)} juegas un Piedra, Papel o Tijera contra el dueño.`,
        actions:
            btn('mp-lot-join', `Participar · ${coins(LOTTERY_COST)}`, 'gold', { icon: 'fa-hand-scissors', disabled: !canPay }) +
            btn('mp-lot-skip', 'Pasar', 'secondary')
    }));
    on('mp-lot-join', onJoin);
    on('mp-lot-skip', onSkip);
}

export function renderLotteryRpsPanel(challenger, owner, onPickWinner) {
    setCenterHtml(card({
        tone: 'gold',
        icon: 'fa-hand-scissors',
        kicker: 'La Lotería',
        title: 'Piedra, papel o tijera',
        text: `Jugad en persona <strong>${esc(challenger.name)}</strong> contra <strong>${esc(owner)}</strong> y marcad quién gana la Carta Dorada.`,
        actions:
            btn('mp-rps-p1', `Gana ${esc(challenger.name)}`, 'primary', { icon: 'fa-trophy' }) +
            btn('mp-rps-p2', `Gana ${esc(owner)}`, 'gold', { icon: 'fa-trophy' })
    }));
    on('mp-rps-p1', () => onPickWinner(challenger.name));
    on('mp-rps-p2', () => onPickWinner(owner));
}

export function renderMessagePanel({ title, icon, desc, tone = 'info', buttonText = 'Continuar', onContinue }) {
    setCenterHtml(card({
        tone,
        icon,
        title: esc(title),
        text: `<span class="mp-msg">${esc(desc)}</span>`,
        actions: btn('mp-msg-ok', buttonText, 'primary', { icon: 'fa-arrow-right' })
    }));
    on('mp-msg-ok', onContinue);
}

// ================= TABLERO =================

/** Coordenadas (fila, columna) en la rejilla 7x7 para el tablero 2D de reserva. */
function tileGridPos(index) {
    if (index <= 6) return { row: 1, col: index + 1 };
    if (index <= 12) return { row: index - 5, col: 7 };
    if (index <= 18) return { row: 7, col: 7 - (index - 12) };
    return { row: 7 - (index - 18), col: 1 };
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
        if (state.goldenTile === tile.index) el.classList.add('mp-tile-golden');
        el.style.gridRow = String(row);
        el.style.gridColumn = String(col);

        if (tile.type === 'solar' && tile.building) {
            const owner = state.players.find(p => p.name === tile.building.owner);
            el.innerHTML = `<span class="mp-tile-num">${tile.index}</span>` +
                renderBuildingHtml(tile.building, tonePlayerColor(owner ? owner.color : '#888'));
        } else {
            el.innerHTML = `<span class="mp-tile-num">${tile.index}</span>` +
                `<i class="fa-solid ${tile.icon}"></i><span class="mp-tile-name">${esc(tile.type === 'solar' ? tile.name : tile.short)}</span>`;
        }

        const here = state.players.filter(p => p.pos === tile.index);
        if (here.length) {
            const wrap = document.createElement('div');
            wrap.className = 'mp-tokens-wrap';
            here.forEach(p => {
                const tok = document.createElement('span');
                tok.className = 'mp-token';
                if (p.name === animPlayerName) tok.classList.add('mp-token-hop');
                tok.style.backgroundColor = tonePlayerColor(p.color);
                tok.title = p.name;
                wrap.appendChild(tok);
            });
            el.appendChild(wrap);
        }
        board.appendChild(el);
    });
}
