import { GameState, getRandomOtherPlayer } from '../../main.js';
import { noteChallengeShown } from '../../data/historial.js';
import { burstParticles, celebrateGoldenCard, clearLayer } from '../../utils/effects.js';
import { applyChallengeEffects, flashPendingEffects, subscribeEffects } from '../../utils/efectos.js';
import { setupBombaModal, cleanupBomba } from '../../utils/bombaCard.js';
import {
    BOARD_SIZE,
    BUILDINGS,
    JAIL_BAIL,
    LOTTERY_COST,
    ROMAN_LEVELS,
    addCoins,
    buildOnTile,
    clearGoldenLottery,
    createMonopolyState,
    currentPlayer,
    damageBuilding,
    nextPlayerTurn,
    ownedBuiltTiles,
    pick3BuildingChallenges,
    spendCoins,
    trySpawnGoldenLottery,
    upgradeCost
} from './state.js';
import { probeBuildingAssets } from './buildings.js';
import {
    disposeBoard3D,
    initBoard3D,
    resetCamera3D,
    resizeBoard3D,
    rollDie3D,
    triggerEarthquake3D
} from './board-3d.js';
import { runEarthquake, runPoliceRaid, runUrbanEvent } from './events.js';
import {
    renderBoard,
    renderChooseBuildingPanel,
    renderChooseChallengePanel,
    renderJailTurnPanel,
    renderLotteryPromptPanel,
    renderLotteryRpsPanel,
    renderMessagePanel,
    renderMonopolyIndex,
    renderOwnBuildingPanel,
    renderRivalBuildingPanel,
    renderRollPanel,
    renderRollResult,
    renderShopPanel,
    renderStartUpgradePanel,
    setCenterHtml,
    renderSwapChallengePanel,
    is3DMode,
    set3DMode,
    updateCenterHeader
} from './board-ui.js';

// ================= AUDIO =================

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const soundBuffers = {};

const AUDIO_FILES = {
    dice: 'media/audio/dice.mp3',
    jump: 'media/audio/jump.mp3',
    hit: 'media/audio/hit.mp3',
    prize: 'media/audio/prize.mp3',
    explosion: 'media/audio/explosion.mp3'
};

Object.entries(AUDIO_FILES).forEach(([key, url]) => {
    fetch(url)
        .then(res => res.arrayBuffer())
        .then(data => audioCtx.decodeAudioData(data))
        .then(buf => { soundBuffers[key] = buf; })
        .catch(err => console.warn(`Error cargando audio ${url}:`, err));
});

function playSound(key, volume = 0.75) {
    const buf = soundBuffers[key];
    if (!buf) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const gn = audioCtx.createGain();
    gn.gain.value = volume;
    src.connect(gn);
    gn.connect(audioCtx.destination);
    src.start();
}

// ================= CONTROL DE PARTIDA =================

let state = null;
let uiTicker = null;
let eventsBound = false;
let moveTimer = null;

function isActive() {
    const screen = document.getElementById('monopoly-screen');
    return !!screen && screen.classList.contains('active');
}

export async function startMonopoly() {
    window.goToScreen('monopoly-screen');
    clearInterval(moveTimer);
    clearInterval(uiTicker);

    state = createMonopolyState(GameState.players);
    bindMonopolyEvents();
    subscribeEffects(() => {
        if (state && isActive()) renderMonopolyIndex(state);
    });

    // El tablero 2D de reserva vive dentro del mismo escenario que el 3D: solo se
    // alterna el lienzo, la interfaz (marcador, barra, tarjeta) se queda igual
    const canvas3d = document.getElementById('monopoly-3d-canvas');
    const fallbackBoard = document.getElementById('monopoly-board');
    if (canvas3d) canvas3d.style.display = '';
    if (fallbackBoard) fallbackBoard.style.display = 'none';

    setCenterHtml('<div class="mp-prompt mp-ui"><span class="mp-prompt-hint">Preparando el tablero…</span></div>', 'prompt');
    const ok3d = await initBoard3D(state, isActive);
    if (!isActive()) return;
    set3DMode(ok3d);
    if (!ok3d) {
        if (canvas3d) canvas3d.style.display = 'none';
        if (fallbackBoard) fallbackBoard.style.display = 'grid';
    }

    probeBuildingAssets(() => {
        if (state && isActive()) renderAll();
    });

    renderAll();
    beginTurn();

    uiTicker = setInterval(() => {
        if (!isActive() || !state) {
            clearInterval(uiTicker);
            uiTicker = null;
            disposeBoard3D();
            return;
        }
        const spawned = trySpawnGoldenLottery(state);
        if (spawned) {
            playSound('prize', 0.55);
            renderBoard(state);
        }
        updateCenterHeader(state);
    }, 1000);
}

function bindMonopolyEvents() {
    if (eventsBound) return;
    eventsBound = true;

    const rulesModal = document.getElementById('monopoly-rules-modal');
    const btnOpen = document.getElementById('btn-monopoly-rules');
    const btnClose = document.getElementById('btn-close-monopoly-rules');
    const btnCam = document.getElementById('btn-monopoly-reset-cam');

    if (btnCam) btnCam.addEventListener('click', resetCamera3D);

    // Espacio / Intro para tirar el dado (sin tener que apuntar a la bola)
    document.addEventListener('keydown', e => {
        if (!isActive() || !state || state.phase !== 'roll') return;
        if (e.key !== ' ' && e.key !== 'Enter') return;
        if (document.getElementById('card-modal')?.style.display === 'flex') return;
        if (rulesModal && rulesModal.style.display === 'flex') return;
        const btn = document.getElementById('mp-btn-roll');
        if (btn && !btn.disabled) {
            e.preventDefault();
            btn.click();
        }
    });
    window.addEventListener('resize', () => { if (isActive()) resizeBoard3D(); });

    if (btnOpen && rulesModal) {
        btnOpen.addEventListener('click', () => { rulesModal.style.display = 'flex'; });
    }
    if (btnClose && rulesModal) {
        btnClose.addEventListener('click', () => { rulesModal.style.display = 'none'; });
    }
    if (rulesModal) {
        rulesModal.addEventListener('click', (e) => {
            if (e.target === rulesModal) rulesModal.style.display = 'none';
        });
    }
}

function renderAll(animPlayer = null) {
    if (!state) return;
    renderMonopolyIndex(state);
    renderBoard(state, animPlayer);
    updateCenterHeader(state);
}

// ================= TURNO Y MOVIMIENTO =================

function beginTurn() {
    if (!state || !isActive()) return;
    state.goldenWinners = [];

    const spawned = trySpawnGoldenLottery(state);
    if (spawned) playSound('prize', 0.55);

    renderAll();

    const cp = currentPlayer(state);
    if (cp.jailed) {
        state.phase = 'action';
        renderJailTurnPanel(
            cp,
            () => {
                if (!spendCoins(state, cp.name, JAIL_BAIL)) return;
                cp.jailed = false;
                playSound('hit', 0.55);
                renderAll();
                showRollStage();
            },
            () => {
                cp.jailed = false;
                playSound('jump', 0.5);
                renderAll();
                showRollStage();
            }
        );
    } else {
        showRollStage();
    }
}

function showRollStage() {
    state.phase = 'roll';
    const cp = currentPlayer(state);
    renderAll();
    renderRollPanel(cp, handleRollDice);
}

async function handleRollDice() {
    if (!state || state.phase !== 'roll') return;
    state.phase = 'moving';
    playSound('dice', 0.8);

    const cp = currentPlayer(state);
    const roll = 1 + Math.floor(Math.random() * 6);

    if (is3DMode()) {
        await rollDie3D(roll);
    } else {
        await animateFallbackDice(roll);
    }
    if (!isActive() || !state) return;

    renderRollResult(cp, roll);
    setTimeout(() => {
        if (isActive()) movePlayerSteps(roll);
    }, 250);
}

/** Dado de iconos para el tablero 2D de reserva (sin WebGL). */
function animateFallbackDice(roll) {
    const diceBox = document.getElementById('mp-dice-box');
    const diceIcon = document.getElementById('mp-dice-icon');
    const faces = ['fa-dice-one', 'fa-dice-two', 'fa-dice-three', 'fa-dice-four', 'fa-dice-five', 'fa-dice-six'];
    if (diceBox) diceBox.classList.add('rolling');

    return new Promise(resolve => {
        let ticks = 0;
        const rollAnim = setInterval(() => {
            ticks++;
            if (diceIcon) diceIcon.className = `fa-solid ${faces[Math.floor(Math.random() * 6)]}`;
            if (ticks >= 9 || !isActive()) {
                clearInterval(rollAnim);
                if (diceBox) diceBox.classList.remove('rolling');
                if (diceIcon) diceIcon.className = `fa-solid ${faces[roll - 1]}`;
                setTimeout(resolve, 380);
            }
        }, 85);
    });
}

function movePlayerSteps(steps) {
    const cp = currentPlayer(state);
    let remaining = steps;
    let passedStart = false;

    clearInterval(moveTimer);
    moveTimer = setInterval(() => {
        if (!isActive()) { clearInterval(moveTimer); return; }

        if (remaining > 0) {
            remaining--;
            cp.pos = (cp.pos + 1) % BOARD_SIZE;
            if (cp.pos === 0 && remaining > 0) {
                passedStart = true;
            }
            playSound('jump', 0.42);
            renderAll(cp.name);
        } else {
            clearInterval(moveTimer);
            moveTimer = null;
            onArrived(passedStart);
        }
    }, 360);
}

function onArrived(passedStart) {
    const cp = currentPlayer(state);
    state.phase = 'action';

    if (passedStart && cp.pos !== 0) {
        const { gained, toPot } = addCoins(state, cp.name, 3);
        const upgradables = ownedBuiltTiles(state, cp.name).filter(t => t.building.level < 5);
        renderAll();
        if (upgradables.length && cp.coins >= 1) {
            renderStartUpgradePanel(
                cp,
                upgradables,
                gained,
                toPot,
                tileIdx => {
                    const t = state.tiles[tileIdx];
                    const nextLv = t.building.level + 1;
                    const cost = nextLv <= 3 ? 1 : 2;
                    if (!spendCoins(state, cp.name, cost)) return;
                    t.building.level = nextLv;
                    playSound('hit', 0.65);
                    renderAll();
                    maybeSwapAfterReinforce(t, nextLv, () => resolveCurrentTile());
                },
                () => resolveCurrentTile()
            );
            return;
        }
    }

    resolveCurrentTile();
}

function resolveCurrentTile() {
    const cp = currentPlayer(state);
    const tile = state.tiles[cp.pos];

    // 1. Comprobar si la casilla actual tiene activa la Lotería (Carta Dorada)
    if (state.goldenTile === tile.index && tile.building && tile.building.owner !== cp.name) {
        renderLotteryPromptPanel(
            tile,
            cp,
            () => {
                if (!spendCoins(state, cp.name, LOTTERY_COST)) return;
                renderAll();
                renderLotteryRpsPanel(cp, tile.building.owner, winnerName => {
                    clearGoldenLottery(state);
                    state.goldenWinners = [winnerName];
                    renderAll();
                    openChallengeModal({
                        text: 'RETO DE ORO',
                        icon: 'fa-crown',
                        desc: `¡${winnerName} ha ganado Piedra, Papel o Tijera en La Lotería! Invéntate un reto y el resto de jugadores tendrán que cumplirlo.`,
                        cat: 'golden'
                    }, finishTurn);
                });
            },
            () => resolveStandardTile(tile)
        );
        return;
    }

    resolveStandardTile(tile);
}

function resolveStandardTile(tile) {
    const cp = currentPlayer(state);

    if (tile.type === 'start') {
        const { gained, toPot } = addCoins(state, cp.name, 3);
        const upgradables = ownedBuiltTiles(state, cp.name).filter(t => t.building.level < 5);
        renderAll();
        if (upgradables.length && cp.coins >= 1) {
            renderStartUpgradePanel(
                cp,
                upgradables,
                gained,
                toPot,
                tileIdx => {
                    const t = state.tiles[tileIdx];
                    const nextLv = t.building.level + 1;
                    const cost = nextLv <= 3 ? 1 : 2;
                    if (!spendCoins(state, cp.name, cost)) return;
                    t.building.level = nextLv;
                    playSound('hit', 0.65);
                    renderAll();
                    maybeSwapAfterReinforce(t, nextLv, finishTurn);
                },
                finishTurn
            );
        } else {
            const potNote = toPot > 0 ? ` (+${toPot} al Bote Central)` : '';
            renderMessagePanel({
                title: 'SALIDA · DÍA DE COBRO',
                icon: 'fa-flag-checkered',
                tone: 'good',
                desc: `${cp.name} cobra +${gained} monedas${potNote}.`,
                onContinue: finishTurn
            });
        }
        return;
    }

    if (tile.type === 'shop') {
        openShopMenu();
        return;
    }

    if (tile.type === 'jail') {
        renderMessagePanel({
            title: 'EL CALABOZO (DE VISITA)',
            icon: 'fa-bars',
            desc: 'Solo estás de visita mirando los barrotes. ¡Siguiente turno!',
            onContinue: finishTurn
        });
        return;
    }

    if (tile.type === 'raid') {
        const res = runPoliceRaid(state, cp);
        playSound('hit', 0.7);
        renderAll(cp.name);
        renderMessagePanel({
            title: res.title,
            icon: res.icon,
            tone: 'bad',
            desc: res.desc,
            onContinue: finishTurn
        });
        return;
    }

    if (tile.type === 'quake') {
        const res = runEarthquake(state);
        triggerEarthquakeFx();
        renderAll();
        renderMessagePanel({
            title: res.title,
            icon: res.icon,
            tone: 'bad',
            desc: res.desc,
            onContinue: finishTurn
        });
        return;
    }

    if (tile.type === 'event') {
        const res = runUrbanEvent(state, cp);
        if (res.tone === 'gold') playSound('prize', 0.85);
        else if (res.tone === 'bad') playSound('hit', 0.65);
        else playSound('jump', 0.55);

        renderAll(res.jailed ? cp.name : null);
        if (res.collapsed) triggerCollapseFx();

        renderMessagePanel({
            title: res.title,
            icon: res.icon,
            tone: res.tone || 'info',
            desc: res.desc,
            onContinue: finishTurn
        });
        return;
    }

    // Solar
    if (!tile.building) {
        if (cp.coins < 2) {
            renderMessagePanel({
                title: `SOLAR LIBRE · ${tile.name}`,
                icon: 'fa-location-dot',
                desc: `No tienes monedas suficientes para construir (mínimo 2 monedas). Pasas turno sin construir.`,
                onContinue: finishTurn
            });
            return;
        }
        openBuildingPicker(tile);
        return;
    }

    if (tile.building.owner === cp.name) {
        openOwnBuildingMenu(tile);
        return;
    }

    // Edificio rival: ¿Cumples o Sobornas?
    renderRivalBuildingPanel(
        tile,
        cp,
        () => {
            const b = tile.building;
            const def = BUILDINGS[b.type];
            const cost = def.baseCost + b.level;
            if (!spendCoins(state, cp.name, cost)) return;
            const { gained, toPot } = addCoins(state, b.owner, cost);
            playSound('hit', 0.6);
            renderAll();
            renderMessagePanel({
                title: '¡SOBORNO PAGADO!',
                icon: 'fa-hand-holding-dollar',
                tone: 'good',
                desc: `${cp.name} paga ${cost} monedas y se libra del reto. ${b.owner} recibe +${gained} monedas${toPot > 0 ? ` (+${toPot} al Bote Central)` : ''}.`,
                onContinue: finishTurn
            });
        },
        () => executeRivalChallenge(tile)
    );
}

// ================= SUBMENÚS DE EDIFICIOS Y RETOS =================

function openBuildingPicker(tile) {
    const cp = currentPlayer(state);
    renderChooseBuildingPanel(
        tile,
        cp,
        bType => {
            const def = BUILDINGS[bType];
            const options = pick3BuildingChallenges(def.category);
            renderChooseChallengePanel(
                tile,
                cp,
                bType,
                options,
                choice => {
                    const built = buildOnTile(state, tile.index, cp.name, bType, choice);
                    if (!built) return;
                    playSound('hit', 0.7);
                    trySpawnGoldenLottery(state);
                    renderAll();
                    renderMessagePanel({
                        title: '¡EDIFICIO CONSTRUIDO!',
                        icon: def.icon,
                        tone: 'good',
                        desc: `${cp.name} construye ${def.name} en ${tile.name} con Escudo III y reto "${choice.challenge.text}".`,
                        onContinue: finishTurn
                    });
                },
                () => openBuildingPicker(tile),
                finishTurn
            );
        },
        finishTurn
    );
}

function openShopMenu() {
    const cp = currentPlayer(state);
    const upgradables = ownedBuiltTiles(state, cp.name).filter(t => t.building.level < 5);
    renderShopPanel(
        cp,
        upgradables,
        (tileIndex, targetLv) => {
            const tile = state.tiles[tileIndex];
            const cost = upgradeCost(tile.building.level, targetLv);
            if (!spendCoins(state, cp.name, cost)) return;
            const crossedHigh = tile.building.level < 4 && targetLv >= 4;
            tile.building.level = targetLv;
            playSound('hit', 0.65);
            renderAll();
            if (crossedHigh || targetLv >= 4) {
                maybeSwapAfterReinforce(tile, targetLv, openShopMenu);
            } else {
                openShopMenu();
            }
        },
        finishTurn
    );
}

function openOwnBuildingMenu(tile) {
    const cp = currentPlayer(state);
    renderOwnBuildingPanel(
        tile,
        cp,
        targetLv => {
            const cost = upgradeCost(tile.building.level, targetLv);
            if (!spendCoins(state, cp.name, cost)) return;
            tile.building.level = targetLv;
            playSound('hit', 0.65);
            renderAll();
            maybeSwapAfterReinforce(tile, targetLv, () => openOwnBuildingMenu(tile));
        },
        finishTurn
    );
}

function maybeSwapAfterReinforce(tile, newLv, nextFn) {
    if (newLv < 4) {
        nextFn();
        return;
    }
    const def = BUILDINGS[tile.building.type];
    const options = pick3BuildingChallenges(def.category);
    renderSwapChallengePanel(
        tile,
        options,
        choice => {
            tile.building.challenge = choice.challenge;
            tile.building.difficulty = choice.difficulty;
            playSound('jump', 0.55);
            renderAll();
            nextFn();
        },
        nextFn
    );
}

function executeRivalChallenge(tile) {
    const cp = currentPlayer(state);
    const b = tile.building;
    const ownerName = b.owner;
    const ch = b.challenge;
    const cat = b.category;

    noteChallengeShown(ch);
    let finalDesc = ch.description.replace(/\{playerName\}/g, getRandomOtherPlayer(cp.name));
    finalDesc += applyChallengeEffects(ch, cp.name, finalDesc);
    renderMonopolyIndex(state);

    openChallengeModal({
        text: ch.text,
        icon: ch.icon,
        desc: `Reto de ${cp.name} en ${tile.name} (de ${ownerName}):\n\n${finalDesc}`,
        cat,
        iconColor: ch.iconColor,
        challenge: ch
    }, () => {
        const pGain = addCoins(state, cp.name, 1);
        const oGain = addCoins(state, ownerName, 1);
        const dmg = damageBuilding(state, tile.index, 1);
        renderAll();

        if (dmg.collapsed) {
            triggerCollapseFx();
            renderMessagePanel({
                title: '¡EDIFICIO DERRUMBADO!',
                icon: 'fa-explosion',
                tone: 'bad',
                desc: `${cp.name} (+${pGain.gained}🪙) y ${ownerName} (+${oGain.gained}🪙) cobran su moneda. El edificio se ha quedado sin escudo y el solar vuelve a quedar libre.`,
                onContinue: finishTurn
            });
        } else {
            const potTotal = pGain.toPot + oGain.toPot;
            renderMessagePanel({
                title: '¡RETO CUMPLIDO!',
                icon: 'fa-shield-halved',
                tone: 'good',
                desc: `${cp.name} gana +${pGain.gained}🪙 y ${ownerName} +${oGain.gained}🪙.${potTotal > 0 ? ` (+${potTotal} al Bote Central)` : ''} El edificio baja a escudo ${ROMAN_LEVELS[dmg.newLevel]}.`,
                onContinue: finishTurn
            });
        }
    });
}

// ================= EFECTOS Y MODAL COMPARTIDO =================

function triggerEarthquakeFx() {
    playSound('explosion', 0.9);
    triggerEarthquake3D();
    if (is3DMode()) return; // en 3D el temblor y los escombros ya los pinta el tablero
    const board = document.getElementById('monopoly-board');
    if (board) {
        board.classList.remove('mp-quake-shake');
        void board.offsetWidth;
        board.classList.add('mp-quake-shake');
    }
    const layer = document.getElementById('monopoly-particles');
    if (layer) {
        burstParticles(layer, {
            x: (layer.clientWidth || 400) / 2,
            y: (layer.clientHeight || 400) / 2,
            count: 55, spread: 300, duration: 950,
            colors: ['#ff5a5a', '#ffd700', '#666666', '#ffffff']
        });
    }
}

function triggerCollapseFx() {
    playSound('explosion', 0.8);
    if (is3DMode()) return; // el derrumbe se anima en el propio edificio
    const layer = document.getElementById('monopoly-particles');
    if (layer) {
        burstParticles(layer, {
            x: (layer.clientWidth || 400) / 2,
            y: (layer.clientHeight || 400) / 2,
            count: 45, spread: 260, duration: 900,
            colors: ['#ff3b3b', '#ff9f1c', '#222222', '#ffffff']
        });
    }
}

function openChallengeModal(data, onClose) {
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
        flashPendingEffects();
        if (onClose) onClose();
    };

    setupBombaModal(data.challenge);
    document.getElementById('card-modal').style.display = 'flex';

    if (data.cat === 'golden') {
        playSound('prize', 1.0);
        celebrateGoldenCard();
    }
}

function finishTurn() {
    if (!state || !isActive()) return;
    nextPlayerTurn(state);
    beginTurn();
}
