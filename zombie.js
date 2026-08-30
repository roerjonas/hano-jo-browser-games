// === Zombie an der Tür ===
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const TARGET = 10;   // so viele Menschen muss man reinlassen
const PRIZE = 20;    // Belohnung in Euro

// Besucher-Typen pro Klingeln
const P_HUMAN = 0.52;  // Mensch
const P_ZOMBIE = 0.36; // Zombie (immer mit Anzeichen!)
// Rest (0.12) = Clown (Schere-Stein-Papier)

// === Zombie-Anzeichen (Steckbrief-Pool) ===
// lupe:true   = nur unter der Lupe gut sichtbar
// herring:true = darf als Ablenkung auch bei Menschen auftauchen,
//                WENN es heute nicht im Steckbrief steht
// subtle:true  = subtiles Anzeichen (leicht zu übersehen)
const SIGN_POOL = [
  { id: 'skin',  flag: 'skinGrey',    icon: '🩶', lupe: false, herring: false, subtle: true,
    label: 'Blasse, gräuliche Haut',                  short: 'graue Haut' },
  { id: 'lips',  flag: 'darkLips',    icon: '💜', lupe: false, herring: false, subtle: true,
    label: 'Bläulich-lila Lippen',                    short: 'lila Lippen' },
  { id: 'shoes', flag: 'oddShoes',    icon: '👟', lupe: false, herring: false, subtle: true,
    label: 'Zwei verschiedene Schuhe',                short: 'verschiedene Schuhe' },
  { id: 'eyes',  flag: 'redEyes',     icon: '👁️', lupe: false, herring: true,  subtle: true,
    label: 'Blutunterlaufene, rote Augen',            short: 'rote Augen' },
  { id: 'dot',   flag: 'bellyDot',    icon: '🔬', lupe: true,  herring: false, subtle: true,
    label: 'Grüner Punkt auf dem Bauch',              short: 'grüner Bauch-Punkt' },
  { id: 'claws', flag: 'claws',       icon: '🦴', lupe: true,  herring: false, subtle: true,
    label: 'Lange Krallen an den Händen',             short: 'Krallen' },
  { id: 'bite',  flag: 'biteWound',   icon: '🩹', lupe: false, herring: true,  subtle: false,
    label: 'Bisswunde / Pflaster am Arm',             short: 'Bisswunde am Arm' },
  { id: 'drool', flag: 'drool',       icon: '💧', lupe: false, herring: true,  subtle: false,
    label: 'Sabber läuft aus dem Mund',               short: 'Sabber' },
  { id: 'hair',  flag: 'messyHair',   icon: '⚡', lupe: false, herring: true,  subtle: false,
    label: 'Wirre, abstehende Haare',                 short: 'wirre Haare' },
  { id: 'torn',  flag: 'tornClothes', icon: '🧥', lupe: false, herring: true,  subtle: false,
    label: 'Zerrissene, dreckige Kleidung',           short: 'zerrissene Kleidung' }
];

// === Aussehen-Varianten ===
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const SKIN_DEAD = '#a6b0a2';
const SHIRT = ['#3b82c4', '#c0392b', '#8e44ad', '#e67e22', '#d4a017', '#5d6d7e', '#2c3e50', '#b03a6e'];
const SHIRT_GREEN = ['#27ae60', '#2ecc71', '#16a085', '#1e8449'];
const PANTS = ['#2c3e50', '#34495e', '#5d4037', '#1a237e', '#37474f', '#4e342e'];
const HAIR = ['#2b1b0e', '#5d4037', '#b8860b', '#1a1a1a', '#7a5230', '#909497', '#c0392b'];
const SHOES = ['#1a1a1a', '#5d3a1a', '#7a2222', '#22407a', '#3a3a3a'];

const LINES = [
  'Darf ich reinkommen? Draußen ist eine Zombie-Apokalypse!',
  'Bitte lass mich rein! Die Zombies sind hinter mir her!',
  'Schnell, mach auf! Hier draußen ist es gefährlich!',
  'Hallo? Ich brauche dringend einen sicheren Ort!',
  'Bitte! Ich will doch nur überleben!',
  'Mach auf, bevor es zu spät ist!',
  'Ich bin ganz normal, versprochen — lass mich rein!'
];
const CLOWN_LINES = [
  'Hihihi! Spielst du Schere-Stein-Papier mit mir?',
  'Ein Spielchen gefällig? Schere, Stein oder Papier!',
  'Komm schon, nur eine Runde Schnick-Schnack-Schnuck!'
];

const RPS = ['stein', 'schere', 'papier'];
const RPS_EMOJI = { stein: '✊', schere: '✌️', papier: '✋' };
const RPS_BEATS = { stein: 'schere', schere: 'papier', papier: 'stein' };

const state = {
  phase: 'menu',     // 'menu' | 'play' | 'win' | 'lose'
  mode: 'decide',    // 'decide' | 'rps'
  paused: false,
  briefingMode: 'start',
  letIn: 0,
  zapped: 0,
  bonusEuro: 0,
  signs: [],
  signIds: new Set(),
  visitor: null,
  lupe: { x: W / 2, y: H * 0.5, inside: false },
  water: [],
  popups: [],
  anim: { name: null, t: 0, dur: 0 },
  loseReason: '',
  // Atmosphäre
  t: 0,
  light: 0.85,
  bulbSwing: 0,
  lightningT: 3,
  lightning: 0
};

// === DOM ===
const overlayMenu = document.getElementById('overlay-menu');
const overlayWin = document.getElementById('overlay-win');
const overlayLose = document.getElementById('overlay-lose');
const briefingTitle = document.getElementById('briefing-title');
const signListEl = document.getElementById('sign-list');
const letInEl = document.getElementById('let-in');
const zappedEl = document.getElementById('zapped');
const btnStart = document.getElementById('btn-start');
const btnHints = document.getElementById('btn-hints');
const btnRestartWin = document.getElementById('btn-restart-win');
const btnRestartLose = document.getElementById('btn-restart-lose');
const btnWater = document.getElementById('btn-water');
const btnOpen = document.getElementById('btn-open');
const controlsMain = document.getElementById('controls-main');
const controlsRps = document.getElementById('controls-rps');
const rpsButtons = Array.from(document.querySelectorAll('.rps-btn'));
const winLetin = document.getElementById('win-letin');
const winZapped = document.getElementById('win-zapped');
const winEuro = document.getElementById('win-euro');
const loseLetin = document.getElementById('lose-letin');
const loseReasonEl = document.getElementById('lose-reason');

btnStart.addEventListener('click', () => {
  if (state.briefingMode === 'resume') {
    overlayMenu.classList.add('hidden');
    state.paused = false;
    updateButtons();
  } else {
    startGame();
  }
});
btnHints.addEventListener('click', () => {
  if (state.phase === 'play' && state.anim.name === null) openBriefing('resume');
});
btnRestartWin.addEventListener('click', newRound);
btnRestartLose.addEventListener('click', newRound);
btnWater.addEventListener('click', () => decide(false));
btnOpen.addEventListener('click', () => decide(true));
rpsButtons.forEach(b => b.addEventListener('click', () => playRps(b.dataset.rps)));

// === Helfer ===
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// === Steckbrief ===
function generateSigns() {
  const lupePool = SIGN_POOL.filter(s => s.lupe);
  const otherPool = shuffle(SIGN_POOL.filter(s => !s.lupe));
  const chosen = [pick(lupePool), otherPool[0], otherPool[1]];
  return shuffle(chosen);
}

function fillSignList() {
  signListEl.innerHTML = '';
  for (const s of state.signs) {
    const row = document.createElement('div');
    row.className = 'sign-item';
    row.innerHTML = `
      <span class="ic">${s.icon}</span>
      <span class="tx">${s.label}</span>
      ${s.lupe ? '<span class="lupe-tag">🔍 nur mit Lupe</span>' : ''}
    `;
    signListEl.appendChild(row);
  }
}

function openBriefing(mode) {
  state.briefingMode = mode;
  briefingTitle.textContent = mode === 'start' ? '🧟 Zombie an der Tür' : '📋 Heutiger Steckbrief';
  btnStart.textContent = mode === 'start' ? "Los geht's!" : 'Weiter';
  overlayMenu.classList.remove('hidden');
  if (mode === 'resume') state.paused = true;
  updateButtons();
}

function newRound() {
  state.signs = generateSigns();
  state.signIds = new Set(state.signs.map(s => s.id));
  fillSignList();
  overlayWin.classList.add('hidden');
  overlayLose.classList.add('hidden');
  canvas.classList.remove('playing');
  state.phase = 'menu';
  state.visitor = null;
  openBriefing('start');
}

function startGame() {
  state.phase = 'play';
  state.paused = false;
  state.letIn = 0;
  state.zapped = 0;
  state.bonusEuro = 0;
  state.water = [];
  state.popups = [];
  state.visitor = null;
  letInEl.textContent = '0';
  zappedEl.textContent = '0';
  overlayMenu.classList.add('hidden');
  overlayWin.classList.add('hidden');
  overlayLose.classList.add('hidden');
  canvas.classList.add('playing');
  spawnVisitor();
}

// === Besucher ===
function baseAppearance() {
  return {
    isZombie: false,
    isClown: false,
    skin: pick(SKIN),
    shirt: pick(SHIRT),
    pants: pick(PANTS),
    hair: pick(HAIR),
    shoeL: pick(SHOES),
    shoeR: null, // gleich wie shoeL, ausser oddShoes
    longHair: Math.random() < 0.45,
    hat: Math.random() < 0.22,
    line: pick(LINES),
    skinGrey: false, darkLips: false, oddShoes: false, redEyes: false,
    bellyDot: false, claws: false, biteWound: false, drool: false,
    messyHair: false, tornClothes: false, greenOutfit: false,
    offsetX: 0, offsetY: -50, scale: 1, alpha: 0,
    swayPhase: Math.random() * Math.PI * 2
  };
}

function addHerrings(v) {
  for (const s of SIGN_POOL) {
    if (!s.herring) continue;
    if (state.signIds.has(s.id)) continue;
    if (Math.random() < 0.18) v[s.flag] = true;
  }
}

function spawnVisitor() {
  const r = Math.random();
  let type;
  if (r < P_HUMAN) type = 'human';
  else if (r < P_HUMAN + P_ZOMBIE) type = 'zombie';
  else type = 'clown';

  const v = baseAppearance();

  if (type === 'clown') {
    v.isClown = true;
    v.line = pick(CLOWN_LINES);
  } else {
    v.isZombie = type === 'zombie';
    if (v.isZombie) {
      // immer mindestens ein Anzeichen aus dem heutigen Steckbrief
      const signs = shuffle(state.signs.slice());
      const n = Math.random() < 0.55 ? 1 : 2;
      for (let i = 0; i < n && i < signs.length; i++) v[signs[i].flag] = true;
    }
    addHerrings(v);
    // grüne Kleidung = sicheres Menschen-Zeichen
    if (!v.isZombie && Math.random() < 0.30) {
      v.greenOutfit = true;
      v.shirt = pick(SHIRT_GREEN);
    }
  }

  // abgeleitete Darstellung
  if (v.skinGrey) v.skin = SKIN_DEAD;
  v.shoeR = v.oddShoes ? pick(SHOES.filter(c => c !== v.shoeL)) : v.shoeL;

  state.visitor = v;
  state.mode = v.isClown ? 'rps' : 'decide';
  state.anim = { name: 'arrive', t: 0, dur: 0.55 };
  updateButtons();
}

function updateButtons() {
  const playing = state.phase === 'play' && state.anim.name === null && !state.paused;
  // passende Knopfreihe zeigen
  const showRps = state.mode === 'rps';
  controlsMain.classList.toggle('hidden', showRps);
  controlsRps.classList.toggle('hidden', !showRps);

  const decideReady = playing && state.mode === 'decide';
  btnWater.disabled = !decideReady;
  btnOpen.disabled = !decideReady;
  const rpsReady = playing && state.mode === 'rps';
  rpsButtons.forEach(b => { b.disabled = !rpsReady; });
  btnHints.disabled = !playing;
}

// === Entscheidung (Mensch/Zombie) ===
function decide(letInPerson) {
  if (state.phase !== 'play' || state.mode !== 'decide' || state.anim.name !== null || state.paused || !state.visitor) return;
  const v = state.visitor;

  if (letInPerson) {
    if (v.isZombie) {
      const had = state.signs.filter(s => v[s.flag]);
      const list = had.map(s => s.icon + ' ' + s.short).join(', ');
      state.loseReason = 'Das war ein Zombie! Du hättest ihn am Steckbrief erkennen können: ' + list + '.';
      state.anim = { name: 'attack', t: 0, dur: 1.1 };
    } else {
      state.letIn++;
      letInEl.textContent = state.letIn;
      spawnPopup('Willkommen! 😊', '#7ed957');
      state.anim = { name: 'enter', t: 0, dur: 0.8 };
    }
  } else {
    spawnWater();
    if (v.isZombie) {
      state.zapped++;
      zappedEl.textContent = state.zapped;
      spawnPopup('🧟 Zombie abgewehrt!', '#7ed957');
    } else {
      spawnPopup('Oh nein, das war ein Mensch! 😟', '#ffd166');
    }
    v.fleeDir = Math.random() < 0.5 ? -1 : 1;
    state.anim = { name: 'flee', t: 0, dur: 0.95 };
  }
  updateButtons();
}

// === Schere-Stein-Papier (Clown) ===
function playRps(choice) {
  if (state.phase !== 'play' || state.mode !== 'rps' || state.anim.name !== null || state.paused || !state.visitor) return;
  const v = state.visitor;
  const cc = pick(RPS);
  let res;
  if (choice === cc) res = 'draw';
  else if (RPS_BEATS[choice] === cc) res = 'win';
  else res = 'lose';

  spawnPopup(`Du ${RPS_EMOJI[choice]}   🤡 ${RPS_EMOJI[cc]}`, '#fff', 95);
  if (res === 'win') {
    state.bonusEuro += 2;
    spawnPopup('Gewonnen! +2 € vom Clown 🎉', '#7ed957', 150);
  } else if (res === 'draw') {
    spawnPopup('Unentschieden! 🤝', '#ffd166', 150);
  } else {
    spawnPopup('Der Clown gewinnt — hihihi! 🤡', '#ff9f9f', 150);
  }
  v.fleeDir = Math.random() < 0.5 ? -1 : 1;
  state.anim = { name: 'flee', t: 0, dur: 1.1 };
  updateButtons();
}

function spawnPopup(text, color, y) {
  state.popups.push({ text, color, y: y || 120, life: 1.8, maxLife: 1.8 });
}

function spawnWater() {
  for (let i = 0; i < 70; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    const sp = 520 + Math.random() * 260;
    state.water.push({
      x: W / 2 + (Math.random() - 0.5) * 40,
      y: H + 10,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      r: 2 + Math.random() * 3,
      life: 0.7 + Math.random() * 0.3
    });
  }
}

// === Update ===
function update(dt) {
  // Atmosphäre läuft immer (auch im Menü, für Stimmung)
  state.t += dt;
  state.bulbSwing += dt * 1.6;
  let f = 0.84 + 0.05 * Math.sin(state.t * 12.7) + 0.04 * Math.sin(state.t * 27.1);
  if (Math.random() < 0.018) f -= Math.random() * 0.45;      // kurze Aussetzer
  state.light += (f - state.light) * Math.min(1, dt * 18);
  state.light = Math.max(0.3, Math.min(1, state.light));
  state.lightningT -= dt;
  if (state.lightningT <= 0) { state.lightning = 1; state.lightningT = 5 + Math.random() * 8; }
  if (state.lightning > 0) state.lightning = Math.max(0, state.lightning - dt * 3.5);

  if (state.paused) return;

  if (state.anim.name) {
    state.anim.t += dt;
    const p = Math.min(1, state.anim.t / state.anim.dur);
    const v = state.visitor;
    switch (state.anim.name) {
      case 'arrive':
        if (v) { v.alpha = p; v.offsetY = -50 * (1 - easeOut(p)); }
        break;
      case 'enter':
        if (v) { v.offsetY = 150 * easeIn(p); v.scale = 1 + 0.5 * p; v.alpha = 1 - p; }
        break;
      case 'flee':
        if (v) { v.offsetX = v.fleeDir * 700 * easeIn(p); v.offsetY = -10 * Math.sin(p * Math.PI * 3); v.alpha = 1 - p * 0.6; }
        break;
      case 'attack':
        if (v) { v.scale = 1 + 1.4 * easeIn(p); v.offsetY = 60 * p; }
        break;
    }
    if (p >= 1) finishAnim();
  }

  for (let i = state.water.length - 1; i >= 0; i--) {
    const w = state.water[i];
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.vy += 900 * dt;
    w.life -= dt;
    if (w.life <= 0 || w.y > H + 20) state.water.splice(i, 1);
  }

  for (let i = state.popups.length - 1; i >= 0; i--) {
    const p = state.popups[i];
    p.life -= dt;
    if (p.life <= 0) state.popups.splice(i, 1);
  }

  if (state.visitor && state.anim.name === null) state.visitor.swayPhase += dt * 2;
}

function finishAnim() {
  const name = state.anim.name;
  state.anim = { name: null, t: 0, dur: 0 };
  if (name === 'arrive') {
    updateButtons();
  } else if (name === 'attack') {
    endLose();
  } else if (name === 'enter') {
    if (state.letIn >= TARGET) endWin();
    else spawnVisitor();
  } else if (name === 'flee') {
    spawnVisitor();
  }
}

function endWin() {
  state.phase = 'win';
  state.visitor = null;
  canvas.classList.remove('playing');
  winLetin.textContent = state.letIn;
  winZapped.textContent = state.zapped;
  winEuro.textContent = (PRIZE + state.bonusEuro) + ' €';
  overlayWin.classList.remove('hidden');
  updateButtons();
}

function endLose() {
  state.phase = 'lose';
  canvas.classList.remove('playing');
  loseLetin.textContent = state.letIn;
  loseReasonEl.textContent = state.loseReason;
  overlayLose.classList.remove('hidden');
  updateButtons();
}

function easeOut(t) { return 1 - (1 - t) * (1 - t); }
function easeIn(t) { return t * t; }

// === Lupe-Eingabe ===
function setLupe(clientX, clientY, offsetY) {
  const rect = canvas.getBoundingClientRect();
  state.lupe.x = (clientX - rect.left) * (W / rect.width);
  state.lupe.y = (clientY - rect.top) * (H / rect.height) - (offsetY || 0);
  state.lupe.x = Math.max(0, Math.min(W, state.lupe.x));
  state.lupe.y = Math.max(0, Math.min(H, state.lupe.y));
  state.lupe.inside = true;
}
canvas.addEventListener('mousemove', (e) => setLupe(e.clientX, e.clientY, 0));
canvas.addEventListener('mouseleave', () => { state.lupe.inside = false; });

const TOUCH_OFFSET_Y = 90;
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (e.touches.length) setLupe(e.touches[0].clientX, e.touches[0].clientY, TOUCH_OFFSET_Y);
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (e.touches.length) setLupe(e.touches[0].clientX, e.touches[0].clientY, TOUCH_OFFSET_Y);
}, { passive: false });
canvas.addEventListener('touchend', (e) => { e.preventDefault(); }, { passive: false });

window.addEventListener('keydown', (e) => {
  if (state.phase !== 'play' || state.paused || state.mode !== 'decide') return;
  if (e.key === 'ArrowRight' || e.key === 'g') decide(true);
  else if (e.key === 'ArrowLeft' || e.key === 'r') decide(false);
});

// ======================================================================
//  RENDER
// ======================================================================
function render() {
  drawScene(false);
  drawWater();
  drawAtmosphere();              // Dunkelheit + flackerndes Licht + Blitz
  if (state.visitor && (state.anim.name === null || state.anim.name === 'arrive')) {
    drawSpeechBubble(state.visitor.line);
  }
  if (state.phase === 'play' && !state.paused && state.visitor &&
      (state.anim.name === null || state.anim.name === 'arrive') && state.lupe.inside) {
    drawLupe();
  }
  drawPopups();
}

function drawScene(showDot) {
  drawRoom();
  drawDoorway();
  if (state.visitor) drawPerson(state.visitor, showDot);
  drawDoorFrame();
}

// --- Hausinnenraum ---
function drawRoom() {
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#3a3026');
  wall.addColorStop(1, '#24201a');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < W; x += 60) ctx.fillRect(x, 0, 30, H);

  const floorY = H * 0.78;
  const floor = ctx.createLinearGradient(0, floorY, 0, H);
  floor.addColorStop(0, '#3a2614');
  floor.addColorStop(1, '#22160b');
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 2;
  for (let x = 40; x < W; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    ctx.lineTo(x - 30, H);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();

  drawPicture(120, 160);
  drawCoatRack(W - 130, 140);

  // Teppich
  ctx.fillStyle = '#5a2222';
  ctx.beginPath();
  ctx.ellipse(W / 2, H * 0.9, 230, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#722a2a';
  ctx.beginPath();
  ctx.ellipse(W / 2, H * 0.9, 190, 32, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPicture(x, y) {
  ctx.fillStyle = '#5a4a24';
  ctx.fillRect(x - 42, y - 32, 84, 64);
  ctx.fillStyle = '#2a3a4a';
  ctx.fillRect(x - 36, y - 26, 72, 52);
  // schiefes, gruseliges Portrait
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.04);
  ctx.fillStyle = '#1a2530';
  ctx.beginPath(); ctx.arc(0, -2, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9d6dd';
  ctx.beginPath(); ctx.arc(-5, -4, 2, 0, Math.PI * 2); ctx.arc(5, -4, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCoatRack(x, y) {
  ctx.strokeStyle = '#1f1610';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + 120);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y + 10); ctx.lineTo(x - 16, y + 2);
  ctx.moveTo(x, y + 10); ctx.lineTo(x + 16, y + 2);
  ctx.stroke();
  ctx.fillStyle = '#243a52';
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 4);
  ctx.quadraticCurveTo(x - 28, y + 70, x - 14, y + 90);
  ctx.lineTo(x + 14, y + 90);
  ctx.quadraticCurveTo(x + 24, y + 60, x + 14, y + 6);
  ctx.closePath();
  ctx.fill();
}

// --- Türöffnung ---
const DOOR = { x: W * 0.30, y: H * 0.08, w: W * 0.40, h: H * 0.80 };

function drawDoorway() {
  const d = DOOR;
  ctx.save();
  ctx.beginPath();
  ctx.rect(d.x, d.y, d.w, d.h);
  ctx.clip();

  const flash = state.lightning;
  const sky = ctx.createLinearGradient(0, d.y, 0, d.y + d.h);
  sky.addColorStop(0, flash > 0.3 ? '#3a4a55' : '#0a160e');
  sky.addColorStop(0.55, flash > 0.3 ? '#33473a' : '#13291b');
  sky.addColorStop(1, '#1c2818');
  ctx.fillStyle = sky;
  ctx.fillRect(d.x, d.y, d.w, d.h);

  // Mond
  ctx.fillStyle = 'rgba(150, 230, 130, 0.8)';
  ctx.beginPath();
  ctx.arc(d.x + d.w * 0.74, d.y + d.h * 0.16, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150, 230, 130, 0.18)';
  ctx.beginPath();
  ctx.arc(d.x + d.w * 0.74, d.y + d.h * 0.16, 50, 0, Math.PI * 2);
  ctx.fill();

  // Ruinen-Skyline
  ctx.fillStyle = '#0a140c';
  const horizon = d.y + d.h * 0.62;
  const bx = d.x;
  drawRuin(bx + 20, horizon, 36, 70);
  drawRuin(bx + 70, horizon, 30, 50);
  drawRuin(bx + d.w - 90, horizon, 40, 85);
  drawRuin(bx + d.w - 40, horizon, 26, 45);
  ctx.fillRect(d.x, horizon, d.w, d.h);

  // Zombie-Silhouetten
  ctx.fillStyle = 'rgba(18, 44, 22, 0.92)';
  drawFarZombie(d.x + d.w * 0.22, horizon + 18, 0.5);
  drawFarZombie(d.x + d.w * 0.5, horizon + 26, 0.42);
  drawFarZombie(d.x + d.w * 0.82, horizon + 14, 0.55);

  // Nebel
  ctx.fillStyle = 'rgba(120, 150, 130, 0.10)';
  for (let i = 0; i < 3; i++) {
    const fy = horizon - 30 + i * 26 + Math.sin(state.t * 0.5 + i) * 6;
    ctx.beginPath();
    ctx.ellipse(d.x + d.w * 0.5 + Math.sin(state.t * 0.3 + i) * 30, fy, d.w * 0.6, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Regen
  ctx.strokeStyle = 'rgba(170, 190, 210, 0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 50; i++) {
    const seed = i * 53.13;
    const rx = d.x + (seed % d.w);
    const ry = d.y + ((seed * 1.7 + state.t * 700) % d.h);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 4, ry + 14);
    ctx.stroke();
  }

  // Blitz-Aufhellung im Türrahmen
  if (flash > 0) {
    ctx.fillStyle = `rgba(200, 230, 255, ${flash * 0.5})`;
    ctx.fillRect(d.x, d.y, d.w, d.h);
  }

  ctx.restore();
}

function drawRuin(x, baseY, w, h) {
  ctx.fillRect(x, baseY - h, w, h);
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x + w * 0.3, baseY - h - 8);
  ctx.lineTo(x + w * 0.6, baseY - h + 4);
  ctx.lineTo(x + w, baseY - h - 6);
  ctx.lineTo(x + w, baseY - h);
  ctx.closePath();
  ctx.fill();
}

function drawFarZombie(x, baseY, s) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.ellipse(0, -30, 12, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -60, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = ctx.fillStyle;
  ctx.beginPath();
  ctx.moveTo(-10, -40); ctx.lineTo(-22, -48);
  ctx.moveTo(10, -40); ctx.lineTo(22, -48);
  ctx.stroke();
  ctx.restore();
}

function drawDoorFrame() {
  const d = DOOR;
  const t = 24;
  ctx.fillStyle = '#2e1d0f';
  ctx.fillRect(d.x - t, d.y - t, t, d.h + t);
  ctx.fillRect(d.x + d.w, d.y - t, t, d.h + t);
  ctx.fillRect(d.x - t, d.y - t, d.w + 2 * t, t);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(d.x - t, d.y - t, d.w + 2 * t, 4);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 3;
  ctx.strokeRect(d.x, d.y, d.w, d.h);
}

// --- Person ---
function drawPerson(v, showDot) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, v.alpha);

  const cx = W / 2 + v.offsetX;
  const feetY = H * 0.86 + v.offsetY;
  const s = v.scale;
  const sway = Math.sin(v.swayPhase) * 3;

  // Schatten auf dem Boden
  ctx.save();
  ctx.globalAlpha = Math.max(0, v.alpha) * 0.4;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(cx, feetY + 6, 70 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.translate(cx + sway, feetY);
  ctx.scale(s, s);

  if (v.isClown) { drawClown(v); ctx.restore(); return; }

  const legH = 78, torsoH = 120, torsoW = 96, headR = 40;
  const legTop = -legH;
  const torsoTop = legTop - torsoH;
  const headCy = torsoTop - headR + 6;

  // Beine
  ctx.fillStyle = v.pants;
  ctx.fillRect(-30, legTop, 24, legH);
  ctx.fillRect(6, legTop, 24, legH);
  // Schuhe (evtl. verschieden)
  ctx.fillStyle = v.shoeL;
  ctx.beginPath(); ctx.ellipse(-18, 0, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = v.shoeR;
  ctx.beginPath(); ctx.ellipse(18, 0, 18, 9, 0, 0, Math.PI * 2); ctx.fill();

  // Torso
  ctx.fillStyle = v.shirt;
  if (v.tornClothes) drawTornTorso(-torsoW / 2, torsoTop, torsoW, torsoH);
  else { roundRect(-torsoW / 2, torsoTop, torsoW, torsoH, 22); ctx.fill(); }
  // Schattierung am Körper für Plastizität
  const bodyShade = ctx.createLinearGradient(-torsoW / 2, 0, torsoW / 2, 0);
  bodyShade.addColorStop(0, 'rgba(0,0,0,0.28)');
  bodyShade.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  bodyShade.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = bodyShade;
  roundRect(-torsoW / 2, torsoTop, torsoW, torsoH, 22); ctx.fill();
  if (v.tornClothes) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, torsoTop + 30); ctx.lineTo(4, torsoTop + 60); ctx.lineTo(-6, torsoTop + 80);
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,25,12,0.6)';
    ctx.beginPath(); ctx.arc(20, torsoTop + 50, 9, 0, Math.PI * 2); ctx.fill();
  }

  // Arme
  ctx.fillStyle = v.shirt;
  const armLen = torsoH * 0.66;
  roundRect(-torsoW / 2 - 18, torsoTop + 8, 20, armLen, 10); ctx.fill();
  roundRect(torsoW / 2 - 2, torsoTop + 8, 20, armLen, 10); ctx.fill();
  const handLY = torsoTop + 8 + armLen;
  const handRX = torsoW / 2 + 8;
  ctx.fillStyle = v.skin;
  ctx.beginPath(); ctx.arc(-torsoW / 2 - 8, handLY, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(handRX, handLY, 11, 0, Math.PI * 2); ctx.fill();

  // Bisswunde / Pflaster
  if (v.biteWound) {
    const wx = handRX, wy = torsoTop + 8 + armLen * 0.5;
    ctx.save();
    ctx.translate(wx, wy); ctx.rotate(0.5);
    ctx.fillStyle = '#e8d8a0';
    ctx.fillRect(-7, -5, 14, 10);
    ctx.strokeStyle = '#b9a35e'; ctx.lineWidth = 1;
    ctx.strokeRect(-7, -5, 14, 10);
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(180,30,30,0.5)';
    ctx.beginPath(); ctx.arc(wx - 6, wy + 6, 3, 0, Math.PI * 2); ctx.fill();
  }

  // Krallen (Lupe)
  if (v.claws && showDot) {
    ctx.fillStyle = '#d8d2c0';
    ctx.strokeStyle = '#3a2e1a'; ctx.lineWidth = 0.8;
    for (const [hx, dir] of [[-torsoW / 2 - 8, -1], [handRX, 1]]) {
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(hx + k * 4, handLY + 8);
        ctx.lineTo(hx + k * 4 + dir * 2, handLY + 20);
        ctx.lineTo(hx + k * 4 + dir * 5, handLY + 9);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
  }

  // grüner Bauch-Punkt (Lupe)
  const bellyY = legTop - 38;
  if (v.bellyDot && showDot) {
    ctx.save();
    ctx.shadowColor = 'rgba(50, 230, 60, 0.9)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#2ee03c';
    ctx.beginPath(); ctx.arc(0, bellyY, 11, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(200,255,200,0.8)';
    ctx.beginPath(); ctx.arc(-3, bellyY - 3, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Hals
  ctx.fillStyle = v.skin;
  ctx.fillRect(-12, torsoTop - 16, 24, 22);

  // Kopf
  ctx.fillStyle = v.skin;
  ctx.beginPath(); ctx.arc(0, headCy, headR, 0, Math.PI * 2); ctx.fill();
  if (v.skinGrey) {
    ctx.fillStyle = 'rgba(60,80,60,0.25)';
    ctx.beginPath(); ctx.arc(8, headCy + 8, headR * 0.7, 0, Math.PI * 2); ctx.fill();
  }

  // Ohren
  ctx.fillStyle = v.skin;
  ctx.beginPath(); ctx.arc(-headR + 4, headCy, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(headR - 4, headCy, 7, 0, Math.PI * 2); ctx.fill();

  // Haare
  ctx.fillStyle = v.hair;
  if (v.messyHair) {
    for (let i = -4; i <= 4; i++) {
      const ang = -Math.PI / 2 + i * 0.32;
      const r1 = headR - 2, r2 = headR + 16 + (i % 2 === 0 ? 8 : 0);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang - 0.12) * r1, headCy + Math.sin(ang - 0.12) * r1);
      ctx.lineTo(Math.cos(ang) * r2, headCy + Math.sin(ang) * r2);
      ctx.lineTo(Math.cos(ang + 0.12) * r1, headCy + Math.sin(ang + 0.12) * r1);
      ctx.closePath(); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, headCy - 4, headR, Math.PI, 0); ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, headCy - 6, headR + 2, Math.PI * 1.05, Math.PI * 1.95);
    if (v.longHair) {
      ctx.lineTo(headR + 6, headCy + headR * 0.9);
      ctx.lineTo(headR - 6, headCy + headR * 0.9);
      ctx.lineTo(headR - 8, headCy);
      ctx.lineTo(-headR + 8, headCy);
      ctx.lineTo(-headR + 6, headCy + headR * 0.9);
      ctx.lineTo(-headR - 6, headCy + headR * 0.9);
    }
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, headCy - headR + 8, headR - 4, 16, 0, Math.PI, 0); ctx.fill();
  }

  if (v.hat) {
    ctx.fillStyle = '#2a3744';
    ctx.fillRect(-headR - 6, headCy - headR + 2, (headR + 6) * 2, 8);
    ctx.fillRect(-headR + 8, headCy - headR - 18, (headR - 8) * 2, 22);
  }

  // Augen
  const eyeColor = v.redEyes ? '#e81f1f' : '#1a1a1a';
  if (v.redEyes) { ctx.save(); ctx.shadowColor = 'rgba(255,40,40,0.9)'; ctx.shadowBlur = 8; }
  ctx.fillStyle = eyeColor;
  ctx.beginPath(); ctx.arc(-14, headCy - 2, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(14, headCy - 2, 4.5, 0, Math.PI * 2); ctx.fill();
  if (v.redEyes) ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-12.5, headCy - 3.5, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(15.5, headCy - 3.5, 1.6, 0, Math.PI * 2); ctx.fill();

  // Augenbrauen
  ctx.strokeStyle = v.hair; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-20, headCy - 12); ctx.lineTo(-8, headCy - 9);
  ctx.moveTo(20, headCy - 12); ctx.lineTo(8, headCy - 9);
  ctx.stroke();

  // Mund (evtl. lila Lippen)
  const mouthColor = v.darkLips ? '#7d4fb0' : '#7a2e2e';
  ctx.strokeStyle = mouthColor;
  ctx.lineWidth = v.darkLips ? 4 : 2.5;
  ctx.beginPath();
  if (state.anim.name === 'attack' && v.isZombie) {
    ctx.arc(0, headCy + 14, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#5a0a14'; ctx.fill();
  } else {
    ctx.arc(0, headCy + 16, 8, Math.PI * 1.15, Math.PI * 1.85);
  }
  ctx.stroke();

  // Sabber
  if (v.drool) {
    ctx.fillStyle = 'rgba(150, 220, 160, 0.85)';
    ctx.beginPath();
    ctx.moveTo(6, headCy + 18);
    ctx.quadraticCurveTo(9, headCy + 30, 7, headCy + 38);
    ctx.quadraticCurveTo(5, headCy + 30, 2, headCy + 20);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(7, headCy + 40, 3, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
}

// --- Clown ---
function drawClown(v) {
  const legH = 78, torsoH = 120, torsoW = 96, headR = 40;
  const legTop = -legH;
  const torsoTop = legTop - torsoH;
  const headCy = torsoTop - headR + 6;

  // Beine (bunt gestreift)
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-30, legTop, 24, legH);
  ctx.fillStyle = '#2980b9';
  ctx.fillRect(6, legTop, 24, legH);
  // große Clownsschuhe
  ctx.fillStyle = '#d4a017';
  ctx.beginPath(); ctx.ellipse(-22, 2, 26, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(22, 2, 26, 11, 0, 0, Math.PI * 2); ctx.fill();

  // Anzug mit Punkten
  ctx.fillStyle = '#ecf0f1';
  roundRect(-torsoW / 2, torsoTop, torsoW, torsoH, 22); ctx.fill();
  const dots = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6'];
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = dots[i % dots.length];
    const dx = -torsoW / 2 + 16 + (i % 3) * 30;
    const dy = torsoTop + 18 + Math.floor(i / 3) * 34;
    ctx.beginPath(); ctx.arc(dx, dy, 7, 0, Math.PI * 2); ctx.fill();
  }
  // Rüschenkragen
  ctx.fillStyle = '#f39c12';
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(i * 13, torsoTop, 9, 0, Math.PI * 2); ctx.fill();
  }

  // Arme
  ctx.fillStyle = '#ecf0f1';
  const armLen = torsoH * 0.66;
  roundRect(-torsoW / 2 - 18, torsoTop + 8, 20, armLen, 10); ctx.fill();
  roundRect(torsoW / 2 - 2, torsoTop + 8, 20, armLen, 10); ctx.fill();
  ctx.fillStyle = '#fff';
  const handLY = torsoTop + 8 + armLen;
  ctx.beginPath(); ctx.arc(-torsoW / 2 - 8, handLY, 13, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(torsoW / 2 + 8, handLY, 13, 0, Math.PI * 2); ctx.fill();

  // Hals + Kopf
  ctx.fillStyle = '#ffe0c4';
  ctx.fillRect(-12, torsoTop - 16, 24, 22);
  ctx.fillStyle = '#fff7f0';
  ctx.beginPath(); ctx.arc(0, headCy, headR, 0, Math.PI * 2); ctx.fill();

  // bunte Haare (links/rechts Büschel)
  ctx.fillStyle = '#e74c3c';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(side * (headR - 2) - side * i * 6, headCy - 14 + i * 12, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // kahler bunter Hut
  ctx.fillStyle = '#8e44ad';
  ctx.beginPath();
  ctx.moveTo(-26, headCy - headR + 6);
  ctx.lineTo(0, headCy - headR - 30);
  ctx.lineTo(26, headCy - headR + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f1c40f';
  ctx.beginPath(); ctx.arc(0, headCy - headR - 30, 6, 0, Math.PI * 2); ctx.fill();

  // Augen
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(-14, headCy - 2, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(14, headCy - 2, 4.5, 0, Math.PI * 2); ctx.fill();
  // blaue Rauten um die Augen
  ctx.fillStyle = 'rgba(52,152,219,0.7)';
  for (const ex of [-14, 14]) {
    ctx.beginPath();
    ctx.moveTo(ex, headCy - 16); ctx.lineTo(ex + 6, headCy - 2);
    ctx.lineTo(ex, headCy + 12); ctx.lineTo(ex - 6, headCy - 2);
    ctx.closePath(); ctx.fill();
  }

  // rote Nase
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath(); ctx.arc(0, headCy + 6, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(-3, headCy + 3, 3, 0, Math.PI * 2); ctx.fill();

  // breites rotes Lächeln
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, headCy + 12, 16, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
}

function drawTornTorso(x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x + 22, y);
  ctx.arcTo(x + w, y, x + w, y + h, 22);
  ctx.lineTo(x + w, y + h - 14);
  const teeth = 6;
  for (let i = 0; i <= teeth; i++) {
    const px = x + w - (i * w / teeth);
    const py = y + h - (i % 2 === 0 ? 0 : 16);
    ctx.lineTo(px, py);
  }
  ctx.lineTo(x, y + h - 14);
  ctx.arcTo(x, y, x + w, y, 22);
  ctx.closePath();
  ctx.fill();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --- Atmosphäre: Dunkelheit, Lampe, Blitz ---
function drawAtmosphere() {
  const lampX = W / 2 + Math.sin(state.bulbSwing) * 10;
  const lampY = 18;
  const poolY = 250; // Mitte des Lichtkegels

  // 1) alles abdunkeln
  ctx.save();
  ctx.fillStyle = `rgba(4, 6, 10, ${0.46 + (1 - state.light) * 0.42})`;
  ctx.fillRect(0, 0, W, H);

  // 2) Lichtkegel von der Lampe (additiv) — heller wenn light hoch
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(lampX, poolY - 80, 30, lampX, poolY, 520);
  const inten = state.light;
  glow.addColorStop(0, `rgba(255, 224, 170, ${0.55 * inten})`);
  glow.addColorStop(0.5, `rgba(255, 210, 150, ${0.20 * inten})`);
  glow.addColorStop(1, 'rgba(255, 210, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Blitzschein durch die Tür
  if (state.lightning > 0) {
    ctx.fillStyle = `rgba(180, 210, 255, ${state.lightning * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // 3) Lampe selbst (über der Dunkelheit)
  ctx.strokeStyle = '#15110c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(lampX, lampY + 16);
  ctx.stroke();
  // Schirm
  ctx.fillStyle = '#1a140d';
  ctx.beginPath();
  ctx.moveTo(lampX - 26, lampY + 16);
  ctx.lineTo(lampX - 10, lampY);
  ctx.lineTo(lampX + 10, lampY);
  ctx.lineTo(lampX + 26, lampY + 16);
  ctx.closePath();
  ctx.fill();
  // Glühbirne
  ctx.save();
  ctx.shadowColor = `rgba(255, 220, 150, ${inten})`;
  ctx.shadowBlur = 30 * inten;
  ctx.fillStyle = `rgb(255, ${Math.round(210 + 40 * inten)}, ${Math.round(120 + 60 * inten)})`;
  ctx.beginPath();
  ctx.arc(lampX, lampY + 22, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --- Sprechblase ---
function drawSpeechBubble(text) {
  const bx = 40, by = 40, bw = 360, bh = 92, r = 16;
  ctx.save();
  ctx.fillStyle = 'rgba(245,245,250,0.96)';
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 3;
  roundRect(bx, by, bw, bh, r);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx + bw - 60, by + bh - 2);
  ctx.lineTo(bx + bw + 10, by + bh + 34);
  ctx.lineTo(bx + bw - 20, by + bh - 2);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#1a1a2e';
  ctx.font = 'bold 18px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  wrapText(text, bx + 18, by + 16, bw - 36, 24);
  ctx.restore();
}

function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

// --- Wasserstrahl ---
function drawWater() {
  for (const w of state.water) {
    ctx.globalAlpha = Math.max(0, Math.min(1, w.life));
    ctx.fillStyle = '#6cc6ff';
    ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(w.x - w.r * 0.3, w.y - w.r * 0.3, w.r * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- Lupe ---
function drawLupe() {
  const { x, y } = state.lupe;
  const r = 90, M = 1.7;

  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.scale(M, M); ctx.translate(-x, -y);
  drawScene(true);
  // unter der Lupe etwas heller (die Linse "sammelt" Licht)
  ctx.restore();

  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(255, 245, 210, 0.10)';
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const refl = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  refl.addColorStop(0, 'rgba(255,255,255,0.35)');
  refl.addColorStop(0.25, 'rgba(255,255,255,0)');
  ctx.fillStyle = refl;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.5, r * 0.22, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const ga = Math.PI * 0.28;
  const gx = x + Math.cos(ga) * r;
  const gy = y + Math.sin(ga) * r;
  ctx.strokeStyle = '#6b4423'; ctx.lineCap = 'round'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ga) * 70, gy + Math.sin(ga) * 70); ctx.stroke();
  ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ga) * 70, gy + Math.sin(ga) * 70); ctx.stroke();

  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 11; ctx.strokeStyle = '#2a2a2a'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2);
  ctx.lineWidth = 3; ctx.strokeStyle = '#d0d0d0'; ctx.stroke();
}

// --- Popups ---
function drawPopups() {
  for (const p of state.popups) {
    const a = Math.min(1, p.life / p.maxLife);
    const rise = (1 - p.life / p.maxLife) * 26;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = 'bold 30px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1a1a2e';
    ctx.strokeText(p.text, W / 2, p.y - rise);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, W / 2, p.y - rise);
    ctx.restore();
  }
}

// === Game-Loop ===
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
newRound();
updateButtons();
requestAnimationFrame(frame);
