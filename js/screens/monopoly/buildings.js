import { BUILDINGS, ROMAN_LEVELS } from './state.js';

const pngAvailable = {
    bar: false,
    striptease: false,
    bloque: false
};

let probed = false;

/**
 * Comprueba una vez si existen PNGs personalizados en assets/buildings/.
 * Si no existen se usan los modelos 3D (o el icono en el tablero 2D de reserva).
 */
export function probeBuildingAssets(onReady) {
    if (probed) {
        if (onReady) onReady();
        return;
    }
    probed = true;

    const entries = Object.entries(BUILDINGS);
    let pending = entries.length;
    const settle = () => { if (--pending === 0 && onReady) onReady(); };

    entries.forEach(([key, def]) => {
        const img = new Image();
        img.onload = () => { pngAvailable[key] = true; settle(); };
        img.onerror = () => { pngAvailable[key] = false; settle(); };
        img.src = def.img;
    });
}

export function getBuildingPngUrl(type) {
    return pngAvailable[type] ? BUILDINGS[type]?.img : null;
}

/** Edificio para el tablero 2D de reserva (solo se usa si no hay WebGL). */
export function renderBuildingHtml(building, ownerColor) {
    const def = BUILDINGS[building.type];
    const visual = pngAvailable[building.type]
        ? `<img class="mp-bld-png" src="${def.img}" alt="${def.name}">`
        : `<i class="fa-solid ${def.icon} mp-bld-icon"></i>`;
    return `
        <div class="mp-building mp-bld-${building.type}">
            <span class="mp-owner-bar" style="background:${ownerColor}">${building.owner}</span>
            <div class="mp-bld-visual">${visual}</div>
            <span class="mp3d-lv lv-${building.level}">${ROMAN_LEVELS[building.level]}</span>
        </div>
    `;
}
