// Lógica compartida para las cartas LA BOMBA (extremos_25) y LA BOMBA HOT (hot_36)
import { burstParticles, clearLayer } from './effects.js';

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let songBuffer = null;
let explosionBuffer = null;

const songReady = fetch('media/audio/Cancion.mp3')
    .then(res => res.arrayBuffer())
    .then(data => audioCtx.decodeAudioData(data))
    .then(buffer => { songBuffer = buffer; })
    .catch(err => console.error('Error cargando Cancion.mp3:', err));

fetch('media/audio/explosion.mp3')
    .then(res => res.arrayBuffer())
    .then(data => audioCtx.decodeAudioData(data))
    .then(buffer => { explosionBuffer = buffer; })
    .catch(err => console.error('Error cargando explosion.mp3:', err));

const MIN_EXPLODE_MS = 30000;
const MAX_EXPLODE_MS = 65000;

let activeSongSource = null;
let explodeTimer = null;
let armed = false;

export function isBombaChallenge(challenge) {
    if (!challenge) return false;
    if (challenge.id === 'hot_36' || challenge.id === 'extremos_25') return true;
    const t = String(challenge.text || '').trim().toUpperCase();
    return t === 'LA BOMBA' || t === 'LA BOMBA HOT';
}

function stopSong() {
    if (activeSongSource) {
        try { activeSongSource.stop(); } catch (e) {}
        activeSongSource.disconnect();
        activeSongSource = null;
    }
}

function playSong() {
    stopSong();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const start = () => {
        if (!songBuffer || !armed) return;
        const src = audioCtx.createBufferSource();
        src.buffer = songBuffer;
        src.loop = true;
        const gn = audioCtx.createGain();
        gn.gain.value = 0.85;
        src.connect(gn);
        gn.connect(audioCtx.destination);
        src.start();
        activeSongSource = src;
    };
    if (songBuffer) start();
    else songReady.then(start);
}

function playExplosion() {
    if (!explosionBuffer) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const src = audioCtx.createBufferSource();
    src.buffer = explosionBuffer;
    const gn = audioCtx.createGain();
    gn.gain.value = 1.0;
    src.connect(gn);
    gn.connect(audioCtx.destination);
    src.start();
}

export function cleanupBomba() {
    armed = false;
    clearTimeout(explodeTimer);
    explodeTimer = null;
    stopSong();

    const content = document.getElementById('card-content');
    if (content) content.classList.remove('bomba-ticking', 'bomba-exploded');

    const btnListo = document.getElementById('btn-bomba-listo');
    if (btnListo) {
        btnListo.style.display = 'none';
        btnListo.disabled = false;
        btnListo.innerHTML = '<i class="fa-solid fa-bomb"></i> LISTO';
        btnListo.onclick = null;
    }

    const btnClose = document.getElementById('btn-close-modal');
    if (btnClose) btnClose.style.display = '';
}

/**
 * Configura el modal compartido para cartas normales o cartas de LA BOMBA.
 * Debe llamarse cada vez que se abre #card-modal.
 */
export function setupBombaModal(challenge) {
    cleanupBomba();
    if (!isBombaChallenge(challenge)) return;

    const content = document.getElementById('card-content');
    const iconEl = document.getElementById('card-icon');
    const btnListo = document.getElementById('btn-bomba-listo');
    const btnClose = document.getElementById('btn-close-modal');
    if (!btnListo || !btnClose || !content) return;

    // Mientras la bomba no haya explotado, se oculta CERRAR para jugar el reto completo
    btnClose.style.display = 'none';
    btnListo.style.display = 'inline-flex';
    btnListo.disabled = false;
    btnListo.innerHTML = '<i class="fa-solid fa-play"></i> LISTO';

    btnListo.onclick = () => {
        if (armed) return;
        armed = true;
        btnListo.disabled = true;
        btnListo.innerHTML = '<i class="fa-solid fa-music"></i> ¡PASAD LA BOMBA!';
        content.classList.add('bomba-ticking');

        playSong();

        const delay = MIN_EXPLODE_MS + Math.random() * (MAX_EXPLODE_MS - MIN_EXPLODE_MS);
        explodeTimer = setTimeout(() => {
            if (!armed) return;
            armed = false;
            stopSong();
            playExplosion();

            content.classList.remove('bomba-ticking');
            content.classList.add('bomba-exploded');
            if (iconEl) iconEl.className = 'main-icon fa-solid fa-burst';

            btnListo.innerHTML = '<i class="fa-solid fa-explosion"></i> ¡BOOM!';
            btnClose.style.display = '';

            const layer = document.getElementById('modal-particles');
            if (layer) {
                clearLayer(layer);
                burstParticles(layer, {
                    x: (layer.clientWidth || window.innerWidth) / 2,
                    y: (layer.clientHeight || window.innerHeight) / 2,
                    count: 75,
                    spread: 360,
                    duration: 1100,
                    scale: 1.35,
                    colors: ['#ff3b3b', '#ff9f1c', '#ffd700', '#2b0b0b', '#ffffff']
                });
            }
        }, delay);
    };
}
