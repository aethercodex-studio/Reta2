// Tutorial interactivo del panel "MEZCLA DE RETOS".
// Cada paso resalta un elemento real de la pantalla con un foco y una flecha,
// así que explica la interfaz señalándola en vez de describirla con un dibujo.

const STEPS = [
    {
        target: '.mix-presets',
        title: 'ELIGE UN PRESET',
        text: 'Aquí ajustas la temática de los retos. Toca uno de estos cuatro botones y las cuatro temáticas se reparten solas: de un calentamiento suave a la mezcla más bestia.'
    },
    {
        target: '.mix-sliders',
        title: 'O AJÚSTALO TÚ',
        text: '¿No te convence ninguno? Mueve la barra de cada temática hasta dejarla como quieras. El porcentaje de la derecha te dice cuántos retos de ese tipo saldrán.'
    },
    {
        // Si alguna temática ya está a 0, se resalta esa: se ve el efecto en vivo.
        target: () => document.querySelector('.mix-row.mix-row-off') || document.querySelector('.mix-row[data-cat="extremo"]'),
        title: 'PON A 0 LO QUE NO QUIERAS',
        text: 'Si una temática no te apetece, arrastra su barra hasta el 0 y desaparece: no saldrá ni un solo reto de esa temática en toda la partida.'
    },
    {
        target: '#mix-bar',
        title: 'MIRA LA MEZCLA',
        text: 'Esta barra de colores es un resumen de tu mezcla. Cuanto más ancho es un color, más retos de esa temática van a caer.'
    },
    {
        target: '.game-menu',
        title: '¡Y A JUGAR!',
        text: 'Cuando lo tengas a tu gusto, elige arriba el modo de juego que quieras. Todos usan la mezcla que acabas de configurar, y puedes volver a cambiarla entre partidas.'
    }
];

const GAP = 26;       // separación entre el foco y el bocadillo
const PAD = 10;       // aire del foco alrededor del elemento
const MARGIN = 10;    // margen mínimo con el borde de la pantalla

let index = 0;
let el = {};
let open = false;

export function initMixTutorial() {
    el = {
        root:   document.getElementById('mix-tutorial'),
        spot:   document.getElementById('mix-tut-spot'),
        arrow:  document.getElementById('mix-tut-arrow'),
        bubble: document.getElementById('mix-tut-bubble'),
        step:   document.getElementById('mix-tut-step'),
        title:  document.getElementById('mix-tut-title'),
        text:   document.getElementById('mix-tut-text'),
        dots:   document.getElementById('mix-tut-dots'),
        skip:   document.getElementById('mix-tut-skip'),
        prev:   document.getElementById('mix-tut-prev'),
        next:   document.getElementById('mix-tut-next'),
        btn:    document.getElementById('btn-mix-help')
    };
    if (!el.root || !el.btn) return;

    el.dots.innerHTML = STEPS.map(() => '<span></span>').join('');

    el.btn.addEventListener('click', start);
    el.skip.addEventListener('click', close);
    el.prev.addEventListener('click', () => go(index - 1));
    el.next.addEventListener('click', () => go(index + 1));

    // Clic en la zona oscura: cierra. En el bocadillo no, que tiene sus botones.
    el.root.addEventListener('click', e => { if (e.target === el.root || e.target === el.spot) close(); });

    document.addEventListener('keydown', e => {
        if (!open) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowRight' || e.key === 'Enter') go(index + 1);
        else if (e.key === 'ArrowLeft') go(index - 1);
    });

    window.addEventListener('resize', reposition);
    // El menú tiene scroll propio: si se mueve, el foco lo sigue.
    document.getElementById('menu-screen')?.addEventListener('scroll', reposition);
}

function start() {
    open = true;
    index = 0;
    el.root.classList.add('show');
    el.root.setAttribute('aria-hidden', 'false');
    render();
}

function close() {
    open = false;
    el.root.classList.remove('show');
    el.root.setAttribute('aria-hidden', 'true');
}

function go(i) {
    if (i < 0) return;
    if (i >= STEPS.length) { close(); return; }
    index = i;
    render();
}

function render() {
    const step = STEPS[index];
    const last = index === STEPS.length - 1;

    el.step.textContent = `${index + 1} / ${STEPS.length}`;
    el.title.textContent = step.title;
    el.text.textContent = step.text;
    el.prev.disabled = index === 0;
    el.next.innerHTML = last
        ? '¡Entendido! <i class="fa-solid fa-check"></i>'
        : 'Siguiente <i class="fa-solid fa-arrow-right"></i>';
    el.skip.style.visibility = last ? 'hidden' : '';

    Array.from(el.dots.children).forEach((d, i) => d.classList.toggle('on', i === index));

    // Scroll instantáneo (no 'smooth') para poder medir el elemento ya en su sitio;
    // la animación la hace la transición CSS del foco.
    targetOf(step)?.scrollIntoView({ block: 'center', behavior: 'auto' });
    reposition();
}

function reposition() {
    if (!open) return;

    const rect = targetOf(STEPS[index])?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (!rect || !rect.width) {          // por si el elemento no existe
        el.spot.classList.add('no-target');
        el.spot.style.cssText += ';top:50%;left:50%;width:0;height:0;';
        el.arrow.className = 'mix-tut-arrow hidden';
        centerBubble(vw, vh);
        return;
    }

    el.spot.classList.remove('no-target');
    el.spot.style.top = `${rect.top - PAD}px`;
    el.spot.style.left = `${rect.left - PAD}px`;
    el.spot.style.width = `${rect.width + PAD * 2}px`;
    el.spot.style.height = `${rect.height + PAD * 2}px`;

    const bw = el.bubble.offsetWidth;
    const bh = el.bubble.offsetHeight;

    // Debajo del elemento si cabe; si no, encima; y si tampoco, centrado.
    let top = rect.bottom + PAD + GAP;
    let below = true;
    if (top + bh > vh - MARGIN) {
        const above = rect.top - PAD - GAP - bh;
        if (above >= MARGIN) { top = above; below = false; }
        else if (vh - rect.bottom >= rect.top) { top = vh - bh - MARGIN; }
        else { top = MARGIN; below = false; }
    }

    const cx = rect.left + rect.width / 2;
    const left = clamp(cx - bw / 2, MARGIN, vw - bw - MARGIN);

    el.bubble.style.top = `${top}px`;
    el.bubble.style.left = `${left}px`;

    // La flecha nace en el borde del bocadillo y apunta al elemento.
    const overlaps = top < rect.bottom + PAD && top + bh > rect.top - PAD;
    if (overlaps) {
        el.arrow.className = 'mix-tut-arrow hidden';
    } else {
        el.arrow.className = `mix-tut-arrow ${below ? 'up' : 'down'}`;
        el.arrow.style.top = `${below ? top - 20 : top + bh}px`;
        el.arrow.style.left = `${clamp(cx - 15, left + 12, left + bw - 42)}px`;
    }
}

function centerBubble(vw, vh) {
    el.bubble.style.top = `${(vh - el.bubble.offsetHeight) / 2}px`;
    el.bubble.style.left = `${(vw - el.bubble.offsetWidth) / 2}px`;
}

/** El objetivo de un paso puede ser un selector fijo o calcularse al vuelo. */
function targetOf(step) {
    return typeof step.target === 'function' ? step.target() : document.querySelector(step.target);
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
