// Paleta y tipografía compartidas por el tablero 3D, las texturas y la interfaz.
// Colores apagados a propósito: el juego es absurdo, la estética no tiene por qué.

export const FONT_UI = "'Manrope', system-ui, sans-serif";
export const FONT_DISPLAY = "'Bricolage Grotesque', 'Manrope', system-ui, sans-serif";
export const FONT_ICONS = '"Font Awesome 6 Free"';

/** Color de la acera según la categoría del reto que tiene el edificio. */
export const CATEGORY_STYLE = {
    beber:   { base: '#cfae5f', joint: '#b8984e', ink: '#2c2414', sub: 'rgba(44,36,20,0.62)', label: 'Beber' },
    hot:     { base: '#bf6a52', joint: '#a85a44', ink: '#fff6ef', sub: 'rgba(255,246,239,0.72)', label: 'Hot' },
    extremo: { base: '#3b3d43', joint: '#2f3136', ink: '#efebe2', sub: 'rgba(239,235,226,0.62)', label: 'Extremo' }
};

/** Casillas especiales. */
export const TILE_STYLE = {
    start: { base: '#7d9a78', joint: '#6d8869', ink: '#f6f3ea', sub: 'rgba(246,243,234,0.75)' },
    shop:  { base: '#6c8ba0', joint: '#5e7b8f', ink: '#f6f3ea', sub: 'rgba(246,243,234,0.75)' },
    jail:  { base: '#8a857d', joint: '#79746d', ink: '#f6f3ea', sub: 'rgba(246,243,234,0.75)' },
    quake: { base: '#b47a5f', joint: '#a06b52', ink: '#fbf4ec', sub: 'rgba(251,244,236,0.75)' },
    raid:  { base: '#9b5c5a', joint: '#8a4f4d', ink: '#fbf1ee', sub: 'rgba(251,241,238,0.75)' },
    event: { base: '#887ca0', joint: '#786d8f', ink: '#f7f3fb', sub: 'rgba(247,243,251,0.75)' }
};

export const SIDEWALK = { base: '#c9c3b7', joint: '#b7b0a3', ink: '#3a3630', sub: 'rgba(58,54,48,0.55)' };
export const GOLD = { base: '#d0aa4e', joint: '#b8933c', ink: '#2e2208', sub: 'rgba(46,34,8,0.65)' };
export const LOT_FREE = { base: '#d8ceb8', line: 'rgba(70,60,45,0.35)', ink: '#5a5040' };

/** Unicode de los iconos de Font Awesome que se pintan en las texturas. */
export const FA_GLYPH = {
    'fa-flag-checkered': '',
    'fa-wrench': '',
    'fa-bars': '',          // en el tablero el calabozo luce mejor como mazmorra
    'fa-dungeon': '',
    'fa-house-crack': '',
    'fa-handcuffs': '',
    'fa-bolt': '',
    'fa-location-dot': '',
    'fa-crown': ''
};

function hexToRgb(hex) {
    let h = String(hex || '#888888').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex({ r, g, b }) {
    const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Los colores de jugador vienen puros (#FF0000, #00FF00...). Se rebajan un poco
 * hacia un gris cálido para que convivan con el resto de la paleta, pero sin
 * perder el tono: se siguen reconociendo a la primera.
 */
export function tonePlayerColor(hex) {
    const { r, g, b } = hexToRgb(hex);
    const grey = { r: 128, g: 122, b: 114 };
    const mix = 0.22;
    const dark = 0.9;
    return rgbToHex({
        r: (r * (1 - mix) + grey.r * mix) * dark,
        g: (g * (1 - mix) + grey.g * mix) * dark,
        b: (b * (1 - mix) + grey.b * mix) * dark
    });
}

/** Tinta legible (clara u oscura) sobre un color de fondo. */
export function inkOn(hex) {
    const { r, g, b } = hexToRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.6 ? '#1f1d1a' : '#ffffff';
}
