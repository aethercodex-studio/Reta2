import { BUILDINGS, ROMAN_LEVELS } from './state.js';

const pngAvailable = {
    bar: false,
    striptease: false,
    bloque: false
};

let probed = false;

/**
 * Comprueba una vez si existen PNGs personalizados en assets/buildings/.
 * Si no existen, renderBuildingHtml usa automáticamente los edificios 3D por CSS.
 */
export function probeBuildingAssets(onReady) {
    if (probed) {
        if (onReady) onReady();
        return;
    }
    probed = true;

    const entries = Object.entries(BUILDINGS);
    let pending = entries.length;

    entries.forEach(([key, def]) => {
        const img = new Image();
        img.onload = () => {
            pngAvailable[key] = true;
            if (--pending === 0 && onReady) onReady();
        };
        img.onerror = () => {
            pngAvailable[key] = false;
            if (--pending === 0 && onReady) onReady();
        };
        img.src = def.img;
    });
}

export function getBuildingPngUrl(type) {
    return pngAvailable[type] ? BUILDINGS[type]?.img : null;
}

function shieldHtml(level) {
    const roman = ROMAN_LEVELS[level] || String(level);
    return `
        <span class="mp-shield lv-${level}" title="Escudo nivel ${roman}">
            <span class="mp-shield-roman">${roman}</span>
        </span>
    `;
}

function isoStructureHtml(type) {
    if (type === 'bar') {
        return `
            <div class="iso-bld iso-bar" aria-hidden="true">
                <div class="iso-roof">
                    <span class="iso-sign"><i class="fa-solid fa-beer-mug-empty"></i></span>
                </div>
                <div class="iso-front">
                    <span class="iso-awning"></span>
                    <span class="iso-door"></span>
                </div>
                <div class="iso-side"></div>
            </div>
        `;
    }
    if (type === 'striptease') {
        return `
            <div class="iso-bld iso-striptease" aria-hidden="true">
                <div class="iso-roof">
                    <span class="iso-sign"><i class="fa-solid fa-heart"></i></span>
                </div>
                <div class="iso-front">
                    <span class="iso-marquee">VIP</span>
                    <span class="iso-door"></span>
                </div>
                <div class="iso-side"></div>
            </div>
        `;
    }
    return `
        <div class="iso-bld iso-bloque" aria-hidden="true">
            <div class="iso-roof">
                <span class="iso-antenna"></span>
            </div>
            <div class="iso-front">
                <span class="iso-win"></span><span class="iso-win"></span>
                <span class="iso-win off"></span><span class="iso-win"></span>
                <span class="iso-win"></span><span class="iso-win off"></span>
            </div>
            <div class="iso-side"></div>
        </div>
    `;
}

/** Renderiza edificio (PNG o 3D isométrico CSS) + escudo romano obligatorio + color del dueño. */
export function renderBuildingHtml(building, ownerColor) {
    const def = BUILDINGS[building.type];
    const visual = pngAvailable[building.type]
        ? `<img class="mp-bld-png" src="${def.img}" alt="${def.name}">`
        : isoStructureHtml(building.type);

    return `
        <div class="mp-building mp-bld-${building.type}">
            <span class="mp-owner-bar" style="background:${ownerColor}">
                <span class="mp-owner-name">${building.owner}</span>
            </span>
            <div class="mp-bld-visual">${visual}</div>
            ${shieldHtml(building.level)}
            <span class="mp-bld-tag">${def.short}</span>
        </div>
    `;
}

/** Miniatura del edificio para el selector de construcción. */
export function renderBuildingPreview(type) {
    if (pngAvailable[type]) {
        return `<img class="mp-preview-png" src="${BUILDINGS[type].img}" alt="${BUILDINGS[type].name}">`;
    }
    return `<div class="mp-preview-iso">${isoStructureHtml(type)}</div>`;
}
