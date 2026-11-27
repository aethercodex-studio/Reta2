import { GameState, getRandomOtherPlayer } from '../main.js';
import { pickChallenge } from '../data/mezcla.js';
import { noteChallengeShown } from '../data/historial.js';
import { burstParticles, confettiRain, clearLayer, celebrateGoldenCard } from '../utils/effects.js';
import { renderIndexRows } from '../utils/playerIndex.js';
import { activeEffects, applyChallengeEffects, flashPendingEffects, subscribeEffects } from '../utils/efectos.js';
import { setupBombaModal, cleanupBomba } from '../utils/bombaCard.js';

// ================= CONFIGURACIÓN DE LA RULETA DE CASINO =================

// 14 casillas (0 al 13): 2 verdes (0 y 7, opuestas), 6 rojas y 6 negras alternadas
const WHEEL_SLOTS = [
    { num: 0,  color: 'verde' },
    { num: 3,  color: 'rojo'  },
    { num: 11, color: 'negro' },
    { num: 5,  color: 'rojo'  },
    { num: 2,  color: 'negro' },
    { num: 12, color: 'rojo'  },
    { num: 9,  color: 'negro' },
    { num: 7,  color: 'verde' },
    { num: 1,  color: 'rojo'  },
    { num: 6,  color: 'negro' },
    { num: 8,  color: 'rojo'  },
    { num: 13, color: 'negro' },
    { num: 10, color: 'rojo'  },
    { num: 4,  color: 'negro' }
];

const SLOT_COUNT = WHEEL_SLOTS.length;
const SLOT_ANGLE = (Math.PI * 2) / SLOT_COUNT;

const COLORS = {
    rojo:  '#d62828',
    negro: '#1b1b1f',
    verde: '#17a34a'
};

// Monedas y apuestas
const INITIAL_COINS = 100;
const BET_AMOUNT = 10;
const BANKRUPT_RECOVERY = 30;
const COIN_MILESTONES = [200, 300, 400, 500];
const GREEN_MULTIPLIER = 6;

// Sistema de lanzamiento por arrastre (idéntico al original)
const MIN_FLICK = 160;        // grados/s mínimos para que el giro cuente
const SAMPLE_MS = 160;
const SAMPLE_MAX = 20;

// Geometría del canvas (mundo fijo 500x500 escalado por DPR)
const SIZE = 500;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R_WOOD_OUTER = 246;
const R_WOOD_INNER = 212;
const R_TRACK = 200;
const R_DEFLECTOR = 180;
const R_POCKET_OUTER = 164;
const R_NUM_BAND = 144;
const R_POCKET_MID = 128;
const R_POCKET_INNER = 94;
const BALL_R = 8.5;
const SUB_DT = 1 / 240;

// ================= AUDIO =================

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let tickBuffer = null;
let spinBuffer = null;
let activeSpinSource = null;
let prizeBuffer = null;
let lastTickAt = 0;

fetch('media/audio/spinningwheel.mp3')
    .then(res => res.arrayBuffer())
    .then(data => audioCtx.decodeAudioData(data))
    .then(buffer => { tickBuffer = buffer; })
    .catch(err => console.error('Error cargando spinningwheel.mp3:', err));

fetch('media/audio/SpinningRoulette.mp3')
    .then(res => res.arrayBuffer())
    .then(data => audioCtx.decodeAudioData(data))
    .then(buffer => { spinBuffer = buffer; })
    .catch(err => console.error('Error cargando SpinningRoulette.mp3:', err));

fetch('media/audio/prize.mp3')
    .then(res => res.arrayBuffer())
    .then(data => audioCtx.decodeAudioData(data))
    .then(buffer => { prizeBuffer = buffer; })
    .catch(err => console.error('Error cargando prize.mp3:', err));

function startSpinAudio() {
    stopSpinAudio();
    if (!spinBuffer) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const source = audioCtx.createBufferSource();
    source.buffer = spinBuffer;
    const gn = audioCtx.createGain();
    gn.gain.value = 0.85;
    source.connect(gn);
    gn.connect(audioCtx.destination);
    source.start();
    activeSpinSource = { source, gain: gn };
}

function stopSpinAudio() {
    if (!activeSpinSource) return;
    try {
        activeSpinSource.source.stop();
        activeSpinSource.source.disconnect();
    } catch (e) {}
    activeSpinSource = null;
}

function playTick(volume = 0.45) {
    if (!tickBuffer) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    if (now - lastTickAt < 0.038) return;
    lastTickAt = now;

    const source = audioCtx.createBufferSource();
    source.buffer = tickBuffer;
    const gn = audioCtx.createGain();
    gn.gain.value = volume;
    source.connect(gn);
    gn.connect(audioCtx.destination);
    source.start();
}

function playPrizeSound() {
    if (!prizeBuffer) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const source = audioCtx.createBufferSource();
    source.buffer = prizeBuffer;
    const gn = audioCtx.createGain();
    gn.gain.value = 1.0;
    source.connect(gn);
    gn.connect(audioCtx.destination);
    source.start();
}

// ================= ESTADO =================

let phase = 'idle';           // 'betting' | 'ready' | 'spinning' | 'resolving'
let round = 0;
let order = [];
let betIndex = 0;
let bets = {};                // playerName -> 'rojo' | 'negro' | 'verde'
let coins = {};               // playerName -> number
let wins = {};                // playerName -> number
let achievedMilestones = {};  // playerName -> Set<number>
let inRecovery = {};          // playerName -> boolean (recuperándose de bancarrota)
let recoveryLosses = {};      // playerName -> number (fallos seguidos en recuperación)
let greenWinnersThisRound = [];
let usedChallengeIds = new Set();

// Estado de la ruleta y física de la pelota
let wheelAngle = 0;
let wheelOmega = 0;
let ballState = 'hidden';     // 'hidden' | 'track' | 'apron' | 'pockets' | 'settled'
let ballTheta = 0;
let ballR = R_TRACK;
let ballOmega = 0;
let ballVr = 0;
let ballZ = 0;
let ballVz = 0;
let prevRelSlot = -1;
let pocketBounceTime = 0;
let deflectorCooldown = 0;
let settledSlot = -1;
let settleHoldTime = 0;

// Arrastre
let isDragging = false;
let startAngleDeg = 0;
let lastMouseAngles = [];
let weakTimer = null;

// Render loop
let rafId = null;
let lastFrameT = 0;
let dpr = 1;
let eventsBound = false;

// ================= INICIALIZACIÓN =================

export function startRuleta() {
    window.goToScreen('ruleta-screen');
    round = 0;
    usedChallengeIds = new Set();
    coins = {};
    wins = {};
    achievedMilestones = {};
    inRecovery = {};
    recoveryLosses = {};
    GameState.players.forEach(p => {
        coins[p.name] = INITIAL_COINS;
        wins[p.name] = 0;
        achievedMilestones[p.name] = new Set();
        inRecovery[p.name] = false;
        recoveryLosses[p.name] = 0;
    });

    bindRuletaEvents();
    setupCanvas();
    startRound();
    subscribeEffects(renderRuletaIndex);
}

function isActive() {
    const screen = document.getElementById('ruleta-screen');
    return !!screen && screen.classList.contains('active');
}

function bindRuletaEvents() {
    if (eventsBound) return;
    eventsBound = true;

    ['rojo', 'negro', 'verde'].forEach(color => {
        const btn = document.getElementById(`bet-${color}`);
        if (btn) btn.addEventListener('click', () => placeBet(color));
    });

    const wrap = document.getElementById('ruleta-wheel-wrap');
    wrap.addEventListener('mousedown', startDrag);
    wrap.addEventListener('touchstart', startDrag, { passive: false });

    document.addEventListener('mousemove', drag);
    document.addEventListener('touchmove', drag, { passive: false });

    document.addEventListener('mouseup', endDrag);
    document.addEventListener('touchend', endDrag);

    window.addEventListener('resize', () => {
        if (!isActive()) return;
        setupCanvas();
        drawWheel();
    });
}

function setupCanvas() {
    const canvas = document.getElementById('ruleta-canvas');
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(SIZE * dpr);
    canvas.height = Math.round(SIZE * dpr);
}

// ================= RONDAS Y APUESTAS =================

function startRound() {
    stopLoop();
    stopSpinAudio();
    phase = 'betting';
    bets = {};
    betIndex = 0;
    greenWinnersThisRound = [];

    // Seguridad por si algún jugador entrara en ronda con menos del mínimo de apuesta
    GameState.players.forEach(p => {
        if ((coins[p.name] || 0) < BET_AMOUNT) {
            coins[p.name] = BANKRUPT_RECOVERY;
        }
    });

    const n = GameState.players.length;
    const shift = n ? round % n : 0;
    order = GameState.players.slice(shift).concat(GameState.players.slice(0, shift));

    wheelOmega = 0;
    ballState = 'hidden';
    ballZ = 0;
    ballVz = 0;
    settledSlot = -1;

    clearChips();
    setBetButtonsDisabled(false);
    clearWinnerHighlights();
    hideSpinPopup();
    hideResultPill();
    clearLayer(document.getElementById('ruleta-particles'));

    const wrap = document.getElementById('ruleta-wheel-wrap');
    if (wrap) wrap.classList.remove('can-spin');

    updateRuletaUI();
    renderRuletaIndex();
    drawWheel();
}

function placeBet(color) {
    if (phase !== 'betting') return;
    const cp = order[betIndex];
    if (!cp) return;

    if (audioCtx.state === 'suspended') audioCtx.resume();
    playTick(0.25);

    bets[cp.name] = color;
    coins[cp.name] = Math.max(0, (coins[cp.name] || 0) - BET_AMOUNT);

    addChipToZone(color, cp);
    betIndex++;

    if (betIndex >= order.length) {
        phase = 'ready';
        setBetButtonsDisabled(true);
        const wrap = document.getElementById('ruleta-wheel-wrap');
        if (wrap) wrap.classList.add('can-spin');
        showSpinPopup();
    }

    updateRuletaUI();
    renderRuletaIndex();
}

function addChipToZone(color, player) {
    const holder = document.getElementById(`chips-${color}`);
    if (!holder) return;
    const chip = document.createElement('span');
    chip.className = 'bet-chip';
    chip.innerHTML = `<span class="bet-chip-dot" style="background:${player.color}">${player.name.charAt(0)}</span>` +
                     `<span>${player.name}</span>`;
    holder.appendChild(chip);
}

function clearChips() {
    ['rojo', 'negro', 'verde'].forEach(c => {
        const holder = document.getElementById(`chips-${c}`);
        if (holder) holder.innerHTML = '';
    });
}

function setBetButtonsDisabled(disabled) {
    ['rojo', 'negro', 'verde'].forEach(c => {
        const btn = document.getElementById(`bet-${c}`);
        if (btn) btn.disabled = disabled;
    });
}

function clearWinnerHighlights() {
    ['rojo', 'negro', 'verde'].forEach(c => {
        const btn = document.getElementById(`bet-${c}`);
        if (btn) btn.classList.remove('bet-winner');
    });
}

function showSpinPopup() {
    const popup = document.getElementById('ruleta-spin-popup');
    if (!popup) return;
    popup.classList.remove('show');
    void popup.offsetWidth;
    popup.classList.add('show');
}

function hideSpinPopup() {
    const popup = document.getElementById('ruleta-spin-popup');
    if (popup) popup.classList.remove('show');
}

function showResultPill(slot) {
    const pill = document.getElementById('ruleta-result-pill');
    if (!pill) return;
    const span = pill.querySelector('span');
    span.textContent = `${slot.num} · ${slot.color.toUpperCase()}`;
    span.style.background = COLORS[slot.color];
    span.style.color = '#fff';
    pill.classList.remove('show');
    void pill.offsetWidth;
    pill.classList.add('show');
}

function hideResultPill() {
    const pill = document.getElementById('ruleta-result-pill');
    if (pill) pill.classList.remove('show');
}

// ================= ARRASTRE PARA GIRAR =================

function getPointerAngleDeg(e) {
    const wrap = document.getElementById('ruleta-wheel-wrap');
    const rect = wrap.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let clientX = e.clientX;
    let clientY = e.clientY;
    if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    }
    return Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
}

function startDrag(e) {
    if (phase !== 'ready') return;
    if (e.cancelable) e.preventDefault();
    isDragging = true;
    startAngleDeg = getPointerAngleDeg(e);
    lastMouseAngles = [];
}

function drag(e) {
    if (!isDragging || phase !== 'ready') return;
    if (e.cancelable) e.preventDefault();

    const angleDeg = getPointerAngleDeg(e);
    let deltaDeg = angleDeg - startAngleDeg;
    if (deltaDeg > 180) deltaDeg -= 360;
    if (deltaDeg < -180) deltaDeg += 360;

    wheelAngle += (deltaDeg * Math.PI) / 180;
    startAngleDeg = angleDeg;

    lastMouseAngles.push({ delta: deltaDeg, time: Date.now() });
    if (lastMouseAngles.length > SAMPLE_MAX) lastMouseAngles.shift();

    drawWheel();
}

function flickVelocity() {
    const now = Date.now();
    const recent = lastMouseAngles.filter(s => now - s.time <= SAMPLE_MS);
    if (recent.length < 2) return 0;

    const swept = recent.reduce((sum, s) => sum + s.delta, 0);
    const span = Math.max(0.04, (now - recent[0].time) / 1000);
    return swept / span;
}

function endDrag() {
    if (!isDragging) return;
    isDragging = false;
    if (phase !== 'ready') return;

    const velocityDeg = flickVelocity();
    if (Math.abs(velocityDeg) < MIN_FLICK) {
        showWeakFlick();
        return;
    }

    launchSpin(velocityDeg);
}

function showWeakFlick() {
    const el = document.getElementById('ruleta-weak');
    if (!el) return;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(weakTimer);
    weakTimer = setTimeout(() => el.classList.remove('show'), 1000);
}

// ================= FÍSICA DE LA RULETA Y LA PELOTA =================

function launchSpin(velocityDeg) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    startSpinAudio();
    phase = 'spinning';
    hideSpinPopup();

    const wrap = document.getElementById('ruleta-wheel-wrap');
    if (wrap) wrap.classList.remove('can-spin');

    const dir = Math.sign(velocityDeg);
    const power = Math.min(1, (Math.abs(velocityDeg) - MIN_FLICK) / 1400);

    // La rueda gira en la dirección del lanzamiento; la pelota en dirección contraria
    wheelOmega = dir * (4.4 + power * 5.8);

    ballState = 'track';
    ballR = R_TRACK;
    ballTheta = ((startAngleDeg * Math.PI) / 180) + Math.PI * 0.5;
    ballOmega = -dir * (10.8 + power * 4.8 + Math.random() * 2.0);
    ballVr = 0;
    ballZ = 0;
    ballVz = 0;
    prevRelSlot = -1;
    pocketBounceTime = 0;
    deflectorCooldown = 0;
    settledSlot = -1;
    settleHoldTime = 0;

    updateRuletaUI();
    startLoop();
}

function startLoop() {
    stopLoop();
    lastFrameT = performance.now();
    rafId = requestAnimationFrame(loop);
}

function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
}

function loop(t) {
    if (!isActive()) { stopLoop(); stopSpinAudio(); return; }

    let dt = (t - lastFrameT) / 1000;
    lastFrameT = t;
    if (dt > 0.05) dt = 0.05;

    let remaining = dt;
    while (remaining > 0) {
        const s = Math.min(SUB_DT, remaining);
        stepPhysics(s);
        remaining -= s;
    }

    drawWheel();

    if (phase === 'spinning' && ballState === 'settled' && settleHoldTime >= 0.9 && Math.abs(wheelOmega) < 0.08) {
        stopLoop();
        finishSpin();
        return;
    }

    rafId = requestAnimationFrame(loop);
}

function normalizeAngle(a) {
    const tau = Math.PI * 2;
    let res = a % tau;
    if (res < 0) res += tau;
    return res;
}

function signedAngleDiff(a, b) {
    const tau = Math.PI * 2;
    let d = (a - b) % tau;
    if (d > Math.PI) d -= tau;
    if (d < -Math.PI) d += tau;
    return d;
}

function stepPhysics(dt) {
    // Giro de la rueda: frena suave; una vez la pelota cae, frena algo más rápido para no alargar el final
    const wheelDrag = ballState === 'settled' ? 1.45 : 0.36;
    wheelOmega *= Math.exp(-wheelDrag * dt);
    if (Math.abs(wheelOmega) < 0.015) wheelOmega = 0;
    wheelAngle = normalizeAngle(wheelAngle + wheelOmega * dt);

    if (deflectorCooldown > 0) deflectorCooldown -= dt;

    if (ballState === 'track') {
        ballOmega *= Math.exp(-0.34 * dt);
        ballTheta = normalizeAngle(ballTheta + ballOmega * dt);
        ballR = R_TRACK;

        // Cuando pierde fuerza centrífuga, cae de la pista exterior hacia el plano inclinado
        if (Math.abs(ballOmega) < 6.4) {
            ballState = 'apron';
            ballVr = -45;
        }
    } else if (ballState === 'apron') {
        ballVr -= 460 * dt;
        ballR += ballVr * dt;
        if (ballR > R_WOOD_INNER - BALL_R) {
            ballR = R_WOOD_INNER - BALL_R;
            ballVr = -Math.abs(ballVr) * 0.5;
        }
        ballOmega *= Math.exp(-0.38 * dt);
        ballTheta = normalizeAngle(ballTheta + ballOmega * dt);

        // Física vertical si acaba de rebotar en un deflector
        if (ballZ > 0 || ballVz !== 0) {
            ballVz -= 850 * dt;
            ballZ += ballVz * dt;
            if (ballZ <= 0) {
                ballZ = 0;
                ballVz = ballVz < -25 ? -ballVz * 0.45 : 0;
            }
        }

        // 8 deflectores metálicos (rombos) en el borde del plato
        if (deflectorCooldown <= 0 && Math.abs(ballR - R_DEFLECTOR) < 9) {
            for (let k = 0; k < 8; k++) {
                const dAngle = k * (Math.PI / 4);
                if (Math.abs(signedAngleDiff(ballTheta, dAngle)) < 0.12) {
                    deflectorCooldown = 0.09;
                    ballVr = -Math.abs(ballVr) * 0.42 - 30 + (Math.random() - 0.5) * 90;
                    ballOmega += (Math.random() - 0.5) * 2.4;
                    ballVz = 105 + Math.random() * 55;
                    playTick(0.6);
                    break;
                }
            }
        }

        if (ballR <= R_POCKET_OUTER) {
            ballState = 'pockets';
            ballVz = Math.max(ballVz, 95);
            prevRelSlot = Math.floor(normalizeAngle(ballTheta - wheelAngle) / SLOT_ANGLE);
            playTick(0.55);
        }
    } else if (ballState === 'pockets') {
        pocketBounceTime += dt;

        // Bote vertical visible (z) sobre los separadores de las casillas
        ballVz -= 840 * dt;
        ballZ += ballVz * dt;
        if (ballZ <= 0) {
            ballZ = 0;
            if (ballVz < -24) {
                ballVz = -ballVz * 0.52;
                playTick(Math.min(0.85, 0.25 + Math.abs(ballVz) / 220));
            } else {
                ballVz = 0;
            }
        }

        // Cuna radial hacia el centro de la casilla (R_POCKET_MID)
        ballVr += (R_POCKET_MID - ballR) * 19 * dt;
        ballVr *= Math.exp(-3.6 * dt);
        ballR += ballVr * dt;

        // Rebote contra la corona central
        if (ballR < R_POCKET_INNER + BALL_R) {
            ballR = R_POCKET_INNER + BALL_R;
            ballVr = Math.abs(ballVr) * 0.56 + 48;
            ballVz = Math.max(ballVz, 72);
            playTick(0.65);
        }
        // Rebote contra el borde exterior de los bolsillos
        if (ballR > R_POCKET_OUTER - BALL_R) {
            ballR = R_POCKET_OUTER - BALL_R;
            ballVr = -Math.abs(ballVr) * 0.56 - 24;
            ballVz = Math.max(ballVz, 60);
            playTick(0.6);
        }

        ballTheta = normalizeAngle(ballTheta + ballOmega * dt);
        const relTheta = normalizeAngle(ballTheta - wheelAngle);
        const currSlot = Math.min(SLOT_COUNT - 1, Math.floor(relTheta / SLOT_ANGLE));

        // Choque con los trastes/separadores metálicos entre casillas
        if (currSlot !== prevRelSlot) {
            const relOmega = ballOmega - wheelOmega;
            if (ballZ < 16 && Math.abs(relOmega) > 0.65) {
                // Rebota al cruzar el separador: pierde energía y salta hacia arriba
                if (Math.abs(relOmega) < 2.2 && Math.random() < 0.45) {
                    ballOmega = wheelOmega - relOmega * 0.42;
                } else {
                    ballOmega = wheelOmega + relOmega * (0.58 + Math.random() * 0.14);
                }
                ballVr += (Math.random() - 0.5) * 95;
                ballVz = Math.max(ballVz, 62 + Math.min(115, Math.abs(relOmega) * 15));
                playTick(0.75);
            }
            prevRelSlot = currSlot;
        }

        // Fricción con la casilla y centrado suave dentro del hueco
        const relOmega = ballOmega - wheelOmega;
        ballOmega += (wheelOmega - ballOmega) * Math.min(1, 1.85 * dt);

        if (Math.abs(relOmega) < 2.1) {
            const slotCenter = (currSlot + 0.5) * SLOT_ANGLE;
            const err = signedAngleDiff(slotCenter, relTheta);
            ballOmega += err * 7.5 * dt;
            if (ballZ < 3) {
                ballTheta = normalizeAngle(ballTheta + err * Math.min(1, 3.2 * dt));
            }
        }

        const settledByPhysics =
            Math.abs(ballOmega - wheelOmega) < 0.22 &&
            ballZ < 1.0 &&
            Math.abs(ballVz) < 15 &&
            Math.abs(ballVr) < 16 &&
            Math.abs(ballR - R_POCKET_MID) < 10;

        if (settledByPhysics || pocketBounceTime > 3.2) {
            ballState = 'settled';
            settledSlot = currSlot;
            ballZ = 0;
            ballVz = 0;
            ballVr = 0;
            ballR = R_POCKET_MID;
            ballOmega = wheelOmega;
            ballTheta = normalizeAngle(wheelAngle + (settledSlot + 0.5) * SLOT_ANGLE);
            playTick(0.4);
        }
    } else if (ballState === 'settled') {
        settleHoldTime += dt;
        ballR = R_POCKET_MID;
        ballTheta = normalizeAngle(wheelAngle + (settledSlot + 0.5) * SLOT_ANGLE);
    }
}

// ================= DIBUJO EN CANVAS =================

function drawWheel() {
    const canvas = document.getElementById('ruleta-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);

    // 1. Plato exterior de madera de caoba + pista de la bola
    const woodGrad = ctx.createRadialGradient(CX, CY, R_WOOD_INNER - 20, CX, CY, R_WOOD_OUTER);
    woodGrad.addColorStop(0, '#5a2810');
    woodGrad.addColorStop(0.55, '#7c3918');
    woodGrad.addColorStop(0.85, '#4c200b');
    woodGrad.addColorStop(1, '#261005');

    ctx.beginPath();
    ctx.arc(CX, CY, R_WOOD_OUTER, 0, Math.PI * 2);
    ctx.fillStyle = woodGrad;
    ctx.fill();

    // Pista de rodadura de la bola
    ctx.beginPath();
    ctx.arc(CX, CY, R_TRACK + 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pendiente interior del plato (apron)
    const apronGrad = ctx.createRadialGradient(CX, CY, R_POCKET_OUTER, CX, CY, R_WOOD_INNER);
    apronGrad.addColorStop(0, '#2a1308');
    apronGrad.addColorStop(1, '#683015');
    ctx.beginPath();
    ctx.arc(CX, CY, R_WOOD_INNER, 0, Math.PI * 2);
    ctx.fillStyle = apronGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d4a017';
    ctx.stroke();

    // 2. Deflectores metálicos dorados (rombos) en el borde
    for (let k = 0; k < 8; k++) {
        const a = k * (Math.PI / 4);
        const dx = CX + Math.cos(a) * R_DEFLECTOR;
        const dy = CY + Math.sin(a) * R_DEFLECTOR;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 8);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fillStyle = '#ffd700';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.restore();
    }

    // 3. Rotor giratorio (14 casillas 0..13)
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(wheelAngle);

    WHEEL_SLOTS.forEach((slot, i) => {
        const a0 = i * SLOT_ANGLE;
        const a1 = a0 + SLOT_ANGLE;

        // Fondo de la casilla
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * R_POCKET_INNER, Math.sin(a0) * R_POCKET_INNER);
        ctx.arc(0, 0, R_POCKET_OUTER, a0, a1);
        ctx.lineTo(Math.cos(a1) * R_POCKET_INNER, Math.sin(a1) * R_POCKET_INNER);
        ctx.arc(0, 0, R_POCKET_INNER, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = COLORS[slot.color];
        ctx.fill();

        // Resaltado dorado de la casilla ganadora al terminar
        if (ballState === 'settled' && settledSlot === i) {
            ctx.fillStyle = 'rgba(255, 255, 180, 0.25)';
            ctx.fill();
        }

        // Sombra interior del bolsillo
        ctx.beginPath();
        ctx.arc(0, 0, R_POCKET_MID - 6, a0, a1);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Número de la casilla
        const mid = a0 + SLOT_ANGLE / 2;
        ctx.save();
        ctx.rotate(mid + Math.PI / 2);
        ctx.font = 'bold 20px "Fredoka One", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#000';
        ctx.strokeText(String(slot.num), 0, -R_NUM_BAND);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(slot.num), 0, -R_NUM_BAND);
        ctx.restore();
    });

    // Separadores metálicos (trastes) entre las 14 casillas
    for (let i = 0; i < SLOT_COUNT; i++) {
        const a = i * SLOT_ANGLE;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R_POCKET_INNER, Math.sin(a) * R_POCKET_INNER);
        ctx.lineTo(Math.cos(a) * R_POCKET_OUTER, Math.sin(a) * R_POCKET_OUTER);
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#ffd700';
        ctx.stroke();
    }

    // Aro exterior e interior del rotor
    ctx.beginPath();
    ctx.arc(0, 0, R_POCKET_OUTER, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffd700';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000';
    ctx.stroke();

    // Cono central dorado + cruceta de casino
    const coneGrad = ctx.createRadialGradient(-18, -18, 8, 0, 0, R_POCKET_INNER);
    coneGrad.addColorStop(0, '#fffbe0');
    coneGrad.addColorStop(0.45, '#ffd700');
    coneGrad.addColorStop(0.85, '#b8860b');
    coneGrad.addColorStop(1, '#6b4a00');

    ctx.beginPath();
    ctx.arc(0, 0, R_POCKET_INNER, 0, Math.PI * 2);
    ctx.fillStyle = coneGrad;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000';
    ctx.stroke();

    // Brazos de la torreta central
    for (let s = 0; s < 4; s++) {
        const sa = s * (Math.PI / 2);
        ctx.save();
        ctx.rotate(sa);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(54, -3);
        ctx.lineTo(54, 3);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fillStyle = '#ffe680';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#000';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(54, 0, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fff8d0';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#fff8d0';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000';
    ctx.stroke();

    ctx.restore();

    // 4. Pelota de marfil con altura de bote (ballZ) y sombra dinámica
    if (ballState !== 'hidden') {
        const bx = CX + Math.cos(ballTheta) * ballR;
        const by = CY + Math.sin(ballTheta) * ballR;

        // Sombra proyectada en el plato: se separa cuando bota en el aire
        ctx.beginPath();
        ctx.arc(bx + 2.5 + ballZ * 0.25, by + 3 + ballZ * 0.32, BALL_R * (1 - Math.min(0.25, ballZ * 0.008)), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.18, 0.48 - ballZ * 0.01)})`;
        ctx.fill();

        const drawX = bx;
        const drawY = by - ballZ * 0.55;
        const drawR = BALL_R * (1 + Math.min(0.35, ballZ * 0.012));

        const ballGrad = ctx.createRadialGradient(
            drawX - drawR * 0.35, drawY - drawR * 0.35, drawR * 0.1,
            drawX, drawY, drawR
        );
        ballGrad.addColorStop(0, '#ffffff');
        ballGrad.addColorStop(0.55, '#f2f0e6');
        ballGrad.addColorStop(1, '#9c988c');

        ctx.beginPath();
        ctx.arc(drawX, drawY, drawR, 0, Math.PI * 2);
        ctx.fillStyle = ballGrad;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#000';
        ctx.stroke();
    }
}

// ================= RESOLUCIÓN DE LA TIRADA =================

function finishSpin() {
    stopSpinAudio();
    phase = 'resolving';
    const slot = WHEEL_SLOTS[settledSlot] || WHEEL_SLOTS[0];
    const winColor = slot.color;

    showResultPill(slot);
    const winZone = document.getElementById(`bet-${winColor}`);
    if (winZone) winZone.classList.add('bet-winner');

    const winners = [];
    const losers = [];
    order.forEach(p => {
        if (bets[p.name] === winColor) winners.push(p);
        else losers.push(p);
    });

    // Sumamos +1 en el marcador a quienes acertaron, repartimos monedas y comprobamos marcas/bancarrota
    const milestoneAwards = [];
    const bankruptPlayers = [];
    const roundGoldenNames = new Set(winColor === 'verde' ? winners.map(p => p.name) : []);

    winners.forEach(p => {
        wins[p.name] = (wins[p.name] || 0) + 1;
        const multiplier = winColor === 'verde' ? GREEN_MULTIPLIER : 2;
        coins[p.name] = (coins[p.name] || 0) + BET_AMOUNT * multiplier;

        // Al ganar una apuesta sale del estado de recuperación por bancarrota
        inRecovery[p.name] = false;
        recoveryLosses[p.name] = 0;

        // Marcas de 200, 300, 400 o 500 monedas (solo la primera vez que se alcanza cada una)
        const reached = achievedMilestones[p.name] || (achievedMilestones[p.name] = new Set());
        COIN_MILESTONES.forEach(mark => {
            if (coins[p.name] >= mark && !reached.has(mark)) {
                reached.add(mark);
                milestoneAwards.push({ player: p, mark });
                roundGoldenNames.add(p.name);
            }
        });
    });

    losers.forEach(p => {
        let fellBankrupt = (coins[p.name] || 0) <= 0;
        if (!fellBankrupt && inRecovery[p.name]) {
            recoveryLosses[p.name] = (recoveryLosses[p.name] || 0) + 1;
            if (recoveryLosses[p.name] >= 2) {
                fellBankrupt = true;
                coins[p.name] = 0;
            }
        }
        if (fellBankrupt) {
            bankruptPlayers.push(p);
        }
    });

    greenWinnersThisRound = Array.from(roundGoldenNames);
    renderRuletaIndex();
    updateRuletaUI(slot);

    const layer = document.getElementById('ruleta-particles');
    const wrap = document.getElementById('ruleta-wheel-wrap');
    if (layer && wrap) {
        const lr = layer.getBoundingClientRect();
        const wr = wrap.getBoundingClientRect();
        const px = wr.left - lr.left + wr.width / 2;
        const py = wr.top - lr.top + wr.height / 2;
        burstParticles(layer, {
            x: px, y: py,
            count: winColor === 'verde' || milestoneAwards.length ? 60 : 35,
            spread: 240,
            colors: winColor === 'verde' || milestoneAwards.length ? ['#FFD700', '#17a34a', '#fff8d0'] : undefined
        });
    }

    const modalQueue = buildModalQueue(slot, winners, losers, milestoneAwards, bankruptPlayers);
    setTimeout(() => {
        if (!isActive()) return;
        runModalQueue(modalQueue, () => {
            flashPendingEffects();
            round++;
            startRound();
        });
    }, 900);
}

function joinNames(players) {
    const names = players.map(p => p.name);
    if (names.length <= 1) return names[0] || '';
    if (names.length === 2) return `${names[0]} y ${names[1]}`;
    return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

function buildModalQueue(slot, winners, losers, milestoneAwards = [], bankruptPlayers = []) {
    const queue = [];
    const winColor = slot.color;

    // 1. Si salió VERDE y alguien apostó a verde -> CARTA DORADA (misma que en el resto de minijuegos)
    if (winColor === 'verde' && winners.length > 0) {
        const desc = winners.length === 1
            ? `¡${winners[0].name} ha acertado el VERDE (${slot.num})! Invéntate un reto y el resto de jugadores tendrán que cumplirlo.`
            : `¡${joinNames(winners)} han acertado el VERDE (${slot.num})! Inventaos un reto y el resto de jugadores tendrán que cumplirlo.`;
        queue.push({
            text: 'RETO DE ORO',
            icon: 'fa-crown',
            desc,
            cat: 'golden'
        });
    }

    // 2. Cartas doradas por llegar por primera vez a 200, 300, 400 o 500 monedas
    milestoneAwards.forEach(({ player, mark }) => {
        queue.push({
            text: 'RETO DE ORO',
            icon: 'fa-crown',
            desc: `¡${player.name} ha llegado por primera vez a ${mark} monedas! Invéntate un reto y el resto de jugadores tendrán que cumplirlo.`,
            cat: 'golden'
        });
    });

    // 3. Los que se equivocaron cogen carta respetando el % de mezcla:
    //    - 1 jugador equivocado -> cualquier carta
    //    - +1 jugador equivocado -> retos de pareja (!exclusivoIndividual)
    if (losers.length === 1) {
        const loser = losers[0];
        const pick = pickChallenge(null, usedChallengeIds) || pickChallenge();
        if (pick) {
            const ch = pick.challenge;
            const cat = pick.category;
            noteChallengeShown(ch);
            let finalDesc = ch.description.replace(/\{playerName\}/g, getRandomOtherPlayer(loser.name));
            finalDesc += applyChallengeEffects(ch, loser.name, finalDesc);
            queue.push({
                text: ch.text,
                icon: ch.icon,
                desc: `Para ${loser.name}:\n\n${finalDesc}`,
                cat,
                iconColor: ch.iconColor,
                challenge: ch
            });
        }
    } else if (losers.length > 1) {
        const pick = pickChallenge(c => !c.exclusivoIndividual, usedChallengeIds) || pickChallenge();
        if (pick) {
            const ch = pick.challenge;
            const cat = pick.category;
            noteChallengeShown(ch);

            const names = losers.map(p => p.name);
            const partnerWord = losers.length === 2 ? 'el otro jugador' : 'otro de los perdedores';
            const displayDesc = ch.description.replace(/\{playerName\}/g, partnerWord);

            const extra = applyChallengeEffects(ch, names, name => {
                if (losers.length === 2) {
                    const other = name === losers[0].name ? losers[1].name : losers[0].name;
                    return ch.description.replace(/\{playerName\}/g, other);
                }
                return ch.description.replace(/\{playerName\}/g, 'otro de los perdedores');
            });

            queue.push({
                text: ch.text,
                icon: ch.icon,
                desc: `Para ${joinNames(losers)}:\n\n${displayDesc}${extra}`,
                cat,
                iconColor: ch.iconColor,
                challenge: ch
            });
        }
    } else if (winColor !== 'verde' && milestoneAwards.length === 0) {
        // Todos acertaron Rojo o Negro -> todos se salvan
        queue.push({
            text: '¡TODOS SE SALVAN!',
            icon: 'fa-shield-halved',
            desc: `Salió el ${slot.num} (${winColor.toUpperCase()}) y todos habéis acertado. +1 en el marcador y cobráis vuestras monedas.`,
            cat: 'sencillos',
            iconColor: 'blue',
            safeConfetti: true
        });
    }

    // 4. Bancarrota: quien se quede a 0 (o falle 2 apuestas seguidas tras recuperarse)
    bankruptPlayers.forEach(p => {
        queue.push({
            text: '¡BANCARROTA!',
            icon: 'fa-skull-crossbones',
            desc: `¡${p.name} ha caído en BANCARROTA! Todos los jugadores debéis prepararle el reto que queráis.\n\nRecuperas ${BANKRUPT_RECOVERY} monedas para volver a intentarlo (si fallas 2 apuestas seguidas volverás a caer).`,
            cat: 'bomba',
            onAfterClose: () => {
                coins[p.name] = BANKRUPT_RECOVERY;
                inRecovery[p.name] = true;
                recoveryLosses[p.name] = 0;
                renderRuletaIndex();
            }
        });
    });

    return queue;
}

function runModalQueue(queue, done) {
    if (!queue.length) { done(); return; }
    const next = queue.shift();
    showCard(next, () => {
        if (next.onAfterClose) next.onAfterClose();
        runModalQueue(queue, done);
    });
}

function showCard(data, onClose) {
    const content = document.getElementById('card-content');
    content.className = `challenge-card cartoon-box ${data.cat}`;
    content.style.backgroundColor = '';

    document.getElementById('card-title').innerText = data.text;
    const iconEl = document.getElementById('card-icon');
    iconEl.className = `main-icon fa-solid ${data.icon}`;
    iconEl.style.color = data.iconColor || '';
    document.getElementById('card-desc').innerText = data.desc;

    const btnClose = document.getElementById('btn-close-modal');
    const oldOnClick = btnClose.onclick;

    btnClose.onclick = () => {
        cleanupBomba();
        document.getElementById('card-modal').style.display = 'none';
        clearLayer(document.getElementById('modal-particles'));
        btnClose.onclick = oldOnClick;
        if (onClose) onClose();
    };

    setupBombaModal(data.challenge);
    document.getElementById('card-modal').style.display = 'flex';

    if (data.cat === 'golden') {
        playPrizeSound();
        celebrateGoldenCard();
    } else if (data.cat === 'bomba') {
        const layer = document.getElementById('modal-particles');
        clearLayer(layer);
        burstParticles(layer, {
            x: (layer.clientWidth || window.innerWidth) / 2,
            y: (layer.clientHeight || window.innerHeight) / 2,
            count: 55, spread: 340, duration: 1000, scale: 1.2,
            colors: ['#ff3b3b', '#8f0000', '#ffb703', '#2b0b0b', '#ffffff']
        });
    } else if (data.safeConfetti) {
        const layer = document.getElementById('modal-particles');
        clearLayer(layer);
        confettiRain(layer, { count: 60 });
    }
}

// ================= INTERFAZ Y MARCADOR =================

function nameTag(player) {
    return `<span style="color:${player.color}; font-size: 1.5em; -webkit-text-stroke: 1.5px black; text-shadow: 2px 2px 0 #000">${player.name}</span>`;
}

function updateRuletaUI(resultSlot = null) {
    const indicator = document.getElementById('ruleta-turn-indicator');
    const subhint = document.getElementById('ruleta-subhint');
    const hint = document.getElementById('ruleta-hint');
    if (!indicator) return;

    if (phase === 'betting') {
        const cp = order[betIndex];
        indicator.innerHTML = cp ? `Apuesta: ${nameTag(cp)}` : 'Apuestas listas';
        if (subhint) {
            subhint.textContent = cp
                ? `Clica en ROJO, NEGRO o VERDE (${betIndex + 1}º de ${order.length}) · ${BET_AMOUNT} monedas`
                : '¡Todos habéis apostado!';
        }
        if (hint) hint.textContent = 'Esperando a que todos apuesten...';
    } else if (phase === 'ready') {
        indicator.innerHTML = '¡APUESTAS CERRADAS!';
        if (subhint) subhint.textContent = 'Ya podéis lanzar la bola';
        if (hint) hint.textContent = 'Arrastra la ruleta para girar';
    } else if (phase === 'spinning') {
        indicator.innerHTML = '¡NO VA MÁS!';
        if (subhint) subhint.textContent = 'La bola está rodando...';
        if (hint) hint.textContent = '¡Suerte a todos!';
    } else if (phase === 'resolving' && resultSlot) {
        indicator.innerHTML = `¡SALIÓ EL ${resultSlot.num} ${resultSlot.color.toUpperCase()}!`;
        if (subhint) subhint.textContent = 'Repartiendo premios y retos...';
        if (hint) hint.textContent = '';
    }
}

function renderRuletaIndex() {
    const list = document.getElementById('ruleta-index-list');
    if (!list) return;

    const cp = phase === 'betting' ? order[betIndex] : null;

    renderIndexRows(list, GameState.players.map(p => ({
        name: p.name,
        color: p.color,
        badge: `<span class="r-wins">${wins[p.name] || 0}</span>` +
               `<span class="r-coins"><i class="fa-solid fa-coins"></i>${coins[p.name] ?? INITIAL_COINS}</span>`,
        badgeClass: 'ruleta-badge',
        active: !!cp && cp.name === p.name,
        highlight: greenWinnersThisRound.includes(p.name),
        effects: activeEffects(p.name)
    })));
}
