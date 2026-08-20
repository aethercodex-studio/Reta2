// Índice de jugadores compartido por los cinco minijuegos.
import { formatRemaining } from './efectos.js';

/**
 * Pinta las filas del índice.
 * Cada fila: { name, color, rank?, badge?, badgeClass?, active?, highlight?, done?, effects? }
 *
 * `effects` son los retos con cuenta atrás que tiene ese jugador (los devuelve
 * activeEffects() de js/utils/efectos.js). Se pintan como cartitas dentro de su
 * propia fila: icono del reto + tiempo restante. Al pasar por encima (o tocarla)
 * la cartita se agranda y sale un globo con el reto entero, que si no es difícil
 * acordarse de qué tenías a medias.
 */
export function renderIndexRows(container, rows) {
    if (!container) return;
    bindChipEvents();
    container.innerHTML = '';

    rows.forEach(r => {
        const row = document.createElement('div');
        row.className = 'index-row';
        if (r.active) row.classList.add('index-row-active');
        if (r.highlight) row.classList.add('index-row-gold');
        if (r.done) row.classList.add('index-row-done');

        let html = '';
        if (r.rank !== undefined) html += `<span class="index-rank">${r.rank}º</span>`;
        html += `<div class="index-color" style="background-color: ${r.color}"></div>`;
        html += `<span class="index-name">${r.name}</span>`;
        if (r.badge !== undefined) {
            html += `<span class="index-badge${r.badgeClass ? ' ' + r.badgeClass : ''}">${r.badge}</span>`;
        }
        html += effectsHtml(r.effects);
        row.innerHTML = html;
        container.appendChild(row);
    });

    restoreOpenChip();
}

/** Cartitas de los retos activos: icono + cuenta atrás. */
function effectsHtml(effects) {
    if (!effects || !effects.length) return '';

    const chips = effects.map(e => {
        const style = e.iconColor ? ` style="color:${e.iconColor}"` : '';
        // El destello del EXTRA TIME manda sobre el aviso de "queda poco"
        const mark = e.boosted ? ' effect-chip-boost' : (e.remaining <= 30 ? ' effect-chip-ending' : '');
        return `<span class="effect-chip${mark}" data-key="${escapeAttr(e.key)}"` +
               ` data-title="${escapeAttr(e.text)}" data-desc="${escapeAttr(e.description)}"` +
               ` data-icon="${escapeAttr(e.icon)}" data-color="${escapeAttr(e.iconColor || '')}">` +
               `<i class="fa-solid ${e.icon}"${style}></i>` +
               `<span class="effect-time">${formatRemaining(e.remaining)}</span>` +
               `</span>`;
    }).join('');

    return `<span class="index-effects">${chips}</span>`;
}

function escapeAttr(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ===== GLOBO CON EL RETO COMPLETO =====

// La cartita fijada con un clic (se queda abierta hasta que se toca fuera) y la
// que está solo señalada con el ratón. Se guardan por clave porque el marcador se
// repinta cada segundo: sin esto el globo se cerraría solo al pasar el tiempo.
let pinnedKey = null;
let hoverKey = null;
let eventsBound = false;

function bindChipEvents() {
    if (eventsBound) return;
    eventsBound = true;

    const chipOf = e => (e.target instanceof Element) ? e.target.closest('.effect-chip') : null;

    // Ratón por encima: el globo sale mientras se pase por encima
    document.addEventListener('pointerover', e => {
        const chip = chipOf(e);
        if (chip) {
            hoverKey = chip.dataset.key;
            if (!pinnedKey) openChip(chip, false);
        } else {
            hoverKey = null;
            if (!pinnedKey) closeChip();
        }
    });

    // Toque o clic: se queda fijado, para poder leerlo con calma en el móvil
    document.addEventListener('click', e => {
        const chip = chipOf(e);
        if (!chip) { pinnedKey = null; closeChip(); return; }
        if (pinnedKey === chip.dataset.key) { pinnedKey = null; openChip(chip, false); }
        else { pinnedKey = chip.dataset.key; openChip(chip, true); }
    });

    // Si se hace scroll o cambia el tamaño, el globo ya no está en su sitio
    const dismiss = () => { pinnedKey = null; hoverKey = null; closeChip(); };
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
}

function tipEl() {
    let tip = document.getElementById('effect-tip');
    if (!tip) {
        tip = document.createElement('div');
        tip.id = 'effect-tip';
        document.body.appendChild(tip);
    }
    return tip;
}

function openChip(chip, pinned) {
    document.querySelectorAll('.effect-chip-open').forEach(c => c.classList.remove('effect-chip-open'));
    chip.classList.add('effect-chip-open');

    const tip = tipEl();
    const color = chip.dataset.color;
    tip.innerHTML =
        `<span class="tip-head">` +
            `<i class="fa-solid ${chip.dataset.icon}"${color ? ` style="color:${color}"` : ''}></i>` +
            `<span class="tip-title">${chip.dataset.title}</span>` +
            `<span class="tip-time">${chip.querySelector('.effect-time').textContent}</span>` +
        `</span>` +
        `<span class="tip-desc">${chip.dataset.desc}</span>`;
    tip.classList.toggle('pinned', !!pinned);
    tip.classList.add('show');
    placeTip(tip, chip);
}

/** Encima de la cartita si cabe, y si no debajo; siempre dentro de la pantalla. */
function placeTip(tip, chip) {
    const c = chip.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const margin = 8;

    let left = c.left + c.width / 2 - t.width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - t.width - margin));

    let top = c.top - t.height - 10;
    if (top < margin) top = Math.min(c.bottom + 10, window.innerHeight - t.height - margin);

    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
}

function closeChip() {
    document.querySelectorAll('.effect-chip-open').forEach(c => c.classList.remove('effect-chip-open'));
    const tip = document.getElementById('effect-tip');
    if (tip) tip.classList.remove('show', 'pinned');
}

/**
 * El marcador se repinta cada segundo, así que hay que devolver el globo a su
 * sitio con los elementos nuevos. Si el reto ya se ha acabado, se cierra.
 */
function restoreOpenChip() {
    const key = pinnedKey || hoverKey;
    if (!key) return;

    const chip = document.querySelector(`.effect-chip[data-key="${CSS.escape(key)}"]`);
    if (!chip) {                              // el reto se ha acabado
        if (pinnedKey === key) pinnedKey = null;
        if (hoverKey === key) hoverKey = null;
        closeChip();
        return;
    }
    openChip(chip, key === pinnedKey);
}

/**
 * Clasificación por posición (mayor primero). Los empates comparten puesto:
 * dos jugadores en la misma casilla son ambos 1º y el siguiente es 3º.
 */
export function rankByPosition(players, positionOf) {
    const sorted = [...players].sort((a, b) => positionOf(b) - positionOf(a));

    let rank = 0;
    let lastPos = null;
    return sorted.map((p, i) => {
        const pos = positionOf(p);
        if (pos !== lastPos) { rank = i + 1; lastPos = pos; }
        return { player: p, rank, pos };
    });
}
