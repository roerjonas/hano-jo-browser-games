// === Mörder finden ===
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const posterCv = document.getElementById('poster');
const posterCtx = posterCv.getContext('2d');
const inspectCv = document.getElementById('inspect');
const inspectCtx = inspectCv.getContext('2d');

const START_TIME = 120;   // 2 Minuten
const WRONG_PENALTY = 10; // Sekunden Abzug pro falscher Verhaftung

// === Aussehen-Pools ===
// Alle diese Merkmale sieht man auf dem Fahndungsfoto (Kopf + Oberkörper),
// deshalb bilden genau sie die "Signatur" einer Person.
const SKIN     = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524'];
const HAIRCOL  = ['#1a1a1a', '#5d4037', '#e8c070', '#c0392b', '#adb5bd', '#2b1b0e'];
const HAIRSTY  = ['short', 'long', 'spiky', 'bald', 'bun', 'afro'];
const FACIAL   = ['none', 'mustache', 'beard', 'goatee'];
const GLASSES  = ['none', 'round', 'square', 'sun'];
const HAT      = ['none', 'cap', 'beanie', 'tophat', 'party'];
const SHIRT    = ['#2980b9', '#27ae60', '#c0392b', '#8e44ad', '#e67e22',
                  '#16a085', '#d4a017', '#e84393', '#2c3e50', '#00b894'];
const PANTS    = ['#2c3e50', '#34495e', '#5d4037', '#1a237e', '#37474f'];
const ACCESS   = ['none', 'tie', 'bowtie', 'scarf'];
const DRINKS   = ['wine', 'beer', 'cocktail', 'cup'];
const BEHAVIOR = ['talk', 'talk', 'listen', 'listen', 'dance', 'drink', 'laugh'];

const ATTRS = ['skin', 'hairColor', 'hairStyle', 'facial', 'glasses', 'hat', 'shirt', 'accessory'];
const POOL = {
  skin: SKIN, hairColor: HAIRCOL, hairStyle: HAIRSTY, facial: FACIAL,
  glasses: GLASSES, hat: HAT, shirt: SHIRT, accessory: ACCESS
};

// Reihen der Party-Menge (hinten klein, vorne groß)
const ROWS = [
  { feetY: 300, scale: 0.62, count: 9 },
  { feetY: 372, scale: 0.74, count: 8 },
  { feetY: 452, scale: 0.88, count: 7 },
  { feetY: 544, scale: 1.03, count: 6 }
];

const BEAT = 0.5; // Sekunden pro Beat (120 BPM)

const state = {
  phase: 'menu',
  people: [],
  murderer: null,
  timeLeft: START_TIME,
  wrong: 0,
  hover: -1,
  selected: -1,
  t: 0,
  flash: 0,
  confetti: [],
  chatter: [],
  chatterTimer: 0,
  lights: [],
  bgCrowd: [],
  result: null
};

// === DOM ===
const overlayMenu = document.getElementById('overlay-menu');
const overlayWin = document.getElementById('overlay-win');
const overlayLose = document.getElementById('overlay-lose');
const timerEl = document.getElementById('timer');
const timebarFill = document.getElementById('timebar-fill');
const statusMsg = document.getElementById('status-msg');
const wrongCount = document.getElementById('wrong-count');
const inspectCaption = document.getElementById('inspect-caption');
const btnStart = document.getElementById('btn-start');
const btnAccuse = document.getElementById('btn-accuse');
const btnRestartWin = document.getElementById('btn-restart-win');
const btnRestartLose = document.getElementById('btn-restart-lose');
const winTime = document.getElementById('win-time');
const winWrong = document.getElementById('win-wrong');
const loseReason = document.getElementById('lose-reason');

btnStart.addEventListener('click', startGame);
btnRestartWin.addEventListener('click', startGame);
btnRestartLose.addEventListener('click', startGame);
btnAccuse.addEventListener('click', accuse);

// === Helfer ===
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pickOther(arr, not) {
  let v = not;
  while (v === not) v = pick(arr);
  return v;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

function randPerson() {
  const behavior = pick(BEHAVIOR);
  return {
    skin: pick(SKIN),
    hairColor: pick(HAIRCOL),
    hairStyle: pick(HAIRSTY),
    facial: pick(FACIAL),
    glasses: pick(GLASSES),
    hat: pick(HAT),
    shirt: pick(SHIRT),
    pants: pick(PANTS),
    accessory: pick(ACCESS),
    behavior,
    hasDrink: behavior === 'drink' || Math.random() < 0.4,
    drinkType: pick(DRINKS),
    phase: Math.random() * Math.PI * 2,
    bob: 1.2 + Math.random() * 1.2,
    facing: Math.random() < 0.5 ? 1 : -1,
    isMurderer: false,
    x: 0, feetY: 0, scale: 1
  };
}

// Bei Glatze ist die Haarfarbe nicht sichtbar -> aus der Signatur nehmen
function sig(v) {
  const hc = v.hairStyle === 'bald' ? 'x' : v.hairColor;
  return [v.skin, hc, v.hairStyle, v.facial, v.glasses, v.hat, v.shirt, v.accessory].join('|');
}
function visibleAttrs(v) {
  return ATTRS.filter(a => !(a === 'hairColor' && v.hairStyle === 'bald'));
}

// === Runde aufbauen ===
function genRound() {
  const murderer = randPerson();
  murderer.isMurderer = true;
  const target = ROWS.reduce((s, r) => s + r.count, 0);
  const people = [murderer];
  const mSig = sig(murderer);

  // 1) Knappe Doppelgänger: gleichen dem Mörder bis auf EIN sichtbares Merkmal
  const varyable = shuffle(visibleAttrs(murderer).slice());
  const nearMiss = Math.min(6, varyable.length);
  for (let i = 0; i < nearMiss; i++) {
    const clone = randPerson();
    for (const a of ATTRS) clone[a] = murderer[a];
    const attr = varyable[i];
    clone[attr] = pickOther(POOL[attr], murderer[attr]);
    if (sig(clone) !== mSig) people.push(clone);
  }

  // 2) Rest mit zufälligen Leuten auffüllen (nie exakt wie der Mörder)
  let guard = 0;
  while (people.length < target && guard < 2000) {
    guard++;
    const p = randPerson();
    if (sig(p) === mSig) continue;
    people.push(p);
  }

  // 3) Plätze bauen und Leute zufällig verteilen
  const slots = [];
  const margin = 70;
  const usable = W - margin * 2;
  for (let r = 0; r < ROWS.length; r++) {
    const row = ROWS[r];
    const step = usable / row.count;
    const stagger = (r % 2) ? step * 0.35 : 0;
    for (let i = 0; i < row.count; i++) {
      slots.push({
        x: margin + (i + 0.5) * step + stagger + (Math.random() - 0.5) * 16,
        feetY: row.feetY + (Math.random() - 0.5) * 10,
        scale: row.scale
      });
    }
  }
  shuffle(people);
  for (let i = 0; i < slots.length; i++) {
    people[i].x = slots[i].x;
    people[i].feetY = slots[i].feetY;
    people[i].scale = slots[i].scale;
    // zur Party-Mitte schauen (mit etwas Zufall) -> wirkt wie Gruppen
    people[i].facing = slots[i].x < W / 2 ? 1 : -1;
    if (Math.random() < 0.3) people[i].facing *= -1;
  }

  state.people = people;
  state.murderer = murderer;
}

function startGame() {
  genRound();
  state.phase = 'play';
  state.timeLeft = START_TIME;
  state.wrong = 0;
  state.hover = -1;
  state.selected = -1;
  state.flash = 0;
  state.confetti = [];
  state.chatter = [];
  state.result = null;
  wrongCount.textContent = '0';
  statusMsg.textContent = 'Finde den Mörder auf der Party!';
  overlayMenu.classList.add('hidden');
  overlayWin.classList.add('hidden');
  overlayLose.classList.add('hidden');
  canvas.classList.add('playing');
  drawPortrait(posterCtx, state.murderer, posterCv.width, posterCv.height);
  clearInspect();
  updateAccuseBtn();
}

function updateAccuseBtn() {
  btnAccuse.disabled = !(state.phase === 'play' && state.selected >= 0);
}

// === Eingabe ===
function toCanvas(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (W / rect.width),
    y: (clientY - rect.top) * (H / rect.height)
  };
}

function personBox(p) {
  const hw = 46 * p.scale;
  return {
    left: p.x - hw,
    right: p.x + hw,
    top: p.feetY - 195 * p.scale,
    bottom: p.feetY + 10 * p.scale
  };
}

function personAt(x, y) {
  for (let i = state.people.length - 1; i >= 0; i--) {
    const b = personBox(state.people[i]);
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return i;
  }
  return -1;
}

canvas.addEventListener('mousemove', (e) => {
  if (state.phase !== 'play') return;
  const { x, y } = toCanvas(e.clientX, e.clientY);
  state.hover = personAt(x, y);
});
canvas.addEventListener('mouseleave', () => { state.hover = -1; });

canvas.addEventListener('click', (e) => {
  if (state.phase !== 'play') return;
  const { x, y } = toCanvas(e.clientX, e.clientY);
  const idx = personAt(x, y);
  if (idx >= 0) {
    state.selected = idx;
    statusMsg.textContent = 'Verdächtiger ausgewählt — vergleiche mit dem Foto!';
    updateAccuseBtn();
  }
});

function accuse() {
  if (state.phase !== 'play' || state.selected < 0) return;
  const p = state.people[state.selected];
  if (p.isMurderer) {
    state.phase = 'result';
    state.result = { type: 'win', idx: state.selected, t: 0 };
    spawnConfetti(p);
    canvas.classList.remove('playing');
    updateAccuseBtn();
  } else {
    state.wrong++;
    state.timeLeft = Math.max(0, state.timeLeft - WRONG_PENALTY);
    wrongCount.textContent = state.wrong;
    state.flash = 1;
    statusMsg.textContent = `Das ist nicht der Mörder! −${WRONG_PENALTY} Sekunden`;
    p.cleared = true;
    state.selected = -1;
    clearInspect();
    updateAccuseBtn();
    if (state.timeLeft <= 0) triggerLose();
  }
}

function triggerLose() {
  const mIdx = state.people.indexOf(state.murderer);
  state.phase = 'result';
  state.result = { type: 'lose', idx: mIdx, t: 0 };
  canvas.classList.remove('playing');
  updateAccuseBtn();
}

function showWin() {
  state.phase = 'win';
  const used = START_TIME - Math.ceil(state.timeLeft);
  winTime.textContent = formatTime(Math.max(0, used));
  winWrong.textContent = state.wrong;
  overlayWin.classList.remove('hidden');
}

function showLose() {
  state.phase = 'lose';
  loseReason.textContent = state.wrong > 0
    ? `Du hast ${state.wrong}× die falsche Person verhaftet — das kostete wertvolle Zeit.`
    : 'Die Zeit ist abgelaufen — der Mörder ist entkommen!';
  overlayLose.classList.remove('hidden');
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

// === Update ===
function update(dt) {
  state.t += dt;
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2);

  for (const l of state.lights) {
    l.x = W / 2 + Math.sin(state.t * l.sp + l.ph) * (W * 0.42);
    l.y = 120 + Math.cos(state.t * l.sp * 0.7 + l.ph) * 80;
  }

  for (let i = state.confetti.length - 1; i >= 0; i--) {
    const c = state.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 320 * dt;
    c.rot += c.vr * dt;
    c.life -= dt;
    if (c.life <= 0 || c.y > H + 20) state.confetti.splice(i, 1);
  }
  if (state.phase === 'play' && state.confetti.length < 40 && Math.random() < 0.25) {
    state.confetti.push(makeConfetti(Math.random() * W, -10, false));
  }

  // Sprechblasen-Gequatsche
  for (let i = state.chatter.length - 1; i >= 0; i--) {
    state.chatter[i].life -= dt;
    if (state.chatter[i].life <= 0) state.chatter.splice(i, 1);
  }
  if (state.phase === 'play') {
    state.chatterTimer -= dt;
    if (state.chatterTimer <= 0 && state.chatter.length < 5) {
      spawnChatter();
      state.chatterTimer = 0.5 + Math.random() * 0.8;
    }
  }

  if (state.phase === 'play') {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) { state.timeLeft = 0; triggerLose(); }
    timerEl.textContent = formatTime(state.timeLeft);
    const frac = state.timeLeft / START_TIME;
    timebarFill.style.width = (frac * 100) + '%';
    const low = state.timeLeft <= 20;
    timerEl.classList.toggle('low', low);
    timebarFill.classList.toggle('low', low);
  }

  if (state.phase === 'result') {
    state.result.t += dt;
    const done = state.result.type === 'win' ? 1.3 : 1.8;
    if (state.result.t >= done) {
      if (state.result.type === 'win') showWin();
      else showLose();
    }
  }

  const showIdx = state.selected >= 0 ? state.selected : state.hover;
  if (state.phase === 'play') {
    if (showIdx >= 0) {
      drawPortrait(inspectCtx, state.people[showIdx], inspectCv.width, inspectCv.height);
      inspectCaption.textContent = state.selected >= 0 ? 'Ausgewählt' : 'Verdächtig?';
    } else {
      clearInspect();
    }
  }
}

function spawnChatter() {
  const eligible = [];
  for (let i = 0; i < state.people.length; i++) {
    const b = state.people[i].behavior;
    if (b === 'listen') continue;
    if (state.chatter.some(c => c.idx === i)) continue;
    eligible.push(i);
  }
  if (!eligible.length) return;
  const idx = pick(eligible);
  const b = state.people[idx].behavior;
  const bag = b === 'dance' ? ['♪', '♫', '🎶', '🕺', '💃']
    : b === 'laugh' ? ['Haha!', '😄', 'hihi', '😂']
    : b === 'drink' ? ['Prost! 🥂', 'Cheers!', 'mmh']
    : ['Na?', 'Echt?', 'Cool!', 'Hey!', '...', 'Ach ja?', 'Genau!'];
  state.chatter.push({ idx, text: pick(bag), life: 2.2, maxLife: 2.2 });
}

function makeConfetti(x, y, burst) {
  const cols = ['#e84393', '#00cec9', '#ffd700', '#0984e3', '#6c5ce7', '#e17055', '#00b894'];
  return {
    x, y,
    vx: (Math.random() - 0.5) * (burst ? 340 : 40),
    vy: burst ? -120 - Math.random() * 200 : 40 + Math.random() * 60,
    rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
    size: 4 + Math.random() * 5, color: pick(cols),
    life: burst ? 1.6 : 4.5
  };
}
function spawnConfetti(p) {
  for (let i = 0; i < 80; i++) {
    state.confetti.push(makeConfetti(p.x, p.feetY - 140 * p.scale, true));
  }
}

function clearInspect() {
  const g = inspectCtx, cw = inspectCv.width, ch = inspectCv.height;
  g.clearRect(0, 0, cw, ch);
  g.fillStyle = '#20141a';
  g.fillRect(0, 0, cw, ch);
  g.fillStyle = '#5a4a55';
  g.font = '13px -apple-system, system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('Fahre über', cw / 2, ch / 2 - 8);
  g.fillText('eine Person', cw / 2, ch / 2 + 10);
  inspectCaption.textContent = '—';
}

// ======================================================================
//  RENDER
// ======================================================================
function render() {
  drawParty();
  drawBackgroundCrowd();
  drawCrowd();
  drawChatter();
  drawConfetti(ctx);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(200, 30, 30, ${state.flash * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawParty() {
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#1a0f2e');
  wall.addColorStop(0.55, '#2a1b3d');
  wall.addColorStop(1, '#3a2b1a');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);

  const floorY = H * 0.46;
  const floor = ctx.createLinearGradient(0, floorY, 0, H);
  floor.addColorStop(0, '#241832');
  floor.addColorStop(1, '#120b1c');
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let x = -H; x < W + H; x += 70) {
    ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x + (H - floorY), H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x - (H - floorY), H); ctx.stroke();
  }

  // Bewegte Spotlights (additiv), pulsieren zum Beat
  const beatPulse = 0.75 + 0.25 * Math.pow(Math.max(0, Math.sin(state.t / BEAT * Math.PI)), 4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of state.lights) {
    const g = ctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, 340);
    g.addColorStop(0, l.color.replace('ALPHA', (0.26 * beatPulse).toFixed(3)));
    g.addColorStop(1, l.color.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Lichtkegel-Strahl von oben
    ctx.fillStyle = l.color.replace('ALPHA', (0.05 * beatPulse).toFixed(3));
    ctx.beginPath();
    ctx.moveTo(W / 2, 40);
    ctx.lineTo(l.x - 60, H);
    ctx.lineTo(l.x + 60, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Lichterkette oben
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 10) {
    const y = 12 + Math.sin(x / 90) * 8;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  const bulbCols = ['#ff6b6b', '#feca57', '#48dbfb', '#1dd1a1', '#ff9ff3'];
  for (let x = 20; x < W; x += 44) {
    const y = 12 + Math.sin(x / 90) * 8 + 6;
    const tw = 0.6 + 0.4 * Math.sin(state.t * 4 + x);
    ctx.fillStyle = bulbCols[(x / 44 | 0) % bulbCols.length];
    ctx.globalAlpha = tw;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawDiscoBall(W / 2, 58, beatPulse);

  const vig = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.3, W / 2, H * 0.55, H * 0.9);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

function drawDiscoBall(cx, cy, pulse) {
  const r = 26;
  ctx.save();
  ctx.strokeStyle = '#666';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, cy - r); ctx.stroke();
  const grad = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, r);
  grad.addColorStop(0, '#eef6ff');
  grad.addColorStop(1, '#7a8aa0');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  for (let a = 0; a < 6; a++) {
    for (let b = 0; b < 8; b++) {
      const px = cx + Math.cos(b / 8 * Math.PI * 2) * (r - 4) * (1 - a / 8);
      const py = cy - r + a * (r * 2 / 6) + 3;
      const sh = 0.2 + 0.8 * Math.abs(Math.sin(state.t * 3 + a + b));
      ctx.fillStyle = `rgba(255,255,255,${sh * 0.5 * pulse})`;
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
  }
  ctx.restore();
}

// Ferne, dunkle Party-Silhouetten für "Riesenparty"-Tiefe
function drawBackgroundCrowd() {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 4, 16, 0.72)';
  for (const b of state.bgCrowd) {
    const sway = Math.sin(state.t * b.sp + b.ph) * 3;
    const y = b.y;
    ctx.beginPath();
    ctx.ellipse(b.x + sway, y, 13 * b.s, 30 * b.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + sway, y - 34 * b.s, 10 * b.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCrowd() {
  for (let i = 0; i < state.people.length; i++) {
    const p = state.people[i];

    // Schatten
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(p.x, p.feetY + 4, 32 * p.scale, 7 * p.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const isSel = i === state.selected;
    const isHov = i === state.hover;
    if (isSel || isHov) drawHighlight(p, isSel ? '#ff9f1a' : '#ffe066', isSel);

    ctx.save();
    ctx.translate(p.x, p.feetY);
    ctx.scale(p.scale, p.scale);
    if (p.cleared) ctx.globalAlpha = 0.5;
    drawPerson(ctx, p, { time: state.t });
    ctx.restore();

    if (p.cleared) drawClearMark(p);
  }

  if (state.phase === 'result' && state.result) {
    const p = state.people[state.result.idx];
    if (state.result.type === 'win') {
      drawHighlight(p, '#2ecc71', true);
      floatLabel(p, '👮 Gefasst!', '#2ecc71');
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(state.result.t * 8);
      drawHighlight(p, `rgba(231,76,60,${0.6 + pulse * 0.4})`, true);
      floatLabel(p, '🔪 DER MÖRDER!', '#ff6b6b');
    }
  }
}

function drawHighlight(p, color, strong) {
  const b = personBox(p);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = strong ? 4 : 3;
  ctx.shadowColor = color;
  ctx.shadowBlur = strong ? 18 : 10;
  roundRectP(ctx, b.left, b.top, b.right - b.left, b.bottom - b.top, 12);
  ctx.stroke();
  ctx.restore();
}

function drawClearMark(p) {
  const b = personBox(p);
  ctx.save();
  ctx.font = `bold ${Math.round(22 * p.scale)}px -apple-system, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(120,120,130,0.9)';
  ctx.fillText('✓', p.x, b.top + 12 * p.scale);
  ctx.restore();
}

function floatLabel(p, text, color) {
  const b = personBox(p);
  ctx.save();
  ctx.font = 'bold 26px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1a1a2e';
  ctx.strokeText(text, p.x, b.top - 6);
  ctx.fillStyle = color;
  ctx.fillText(text, p.x, b.top - 6);
  ctx.restore();
}

function drawChatter() {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of state.chatter) {
    const p = state.people[c.idx];
    if (!p || p.cleared) continue;
    const k = c.life / c.maxLife;
    const appear = clamp01((1 - k) * 5) * clamp01(k * 5); // ein-/ausblenden
    const rise = (1 - k) * 14;
    const bx = p.x + 26 * p.scale;
    const by = p.feetY - 168 * p.scale - rise;
    ctx.globalAlpha = appear;
    const w = Math.max(34, ctx.measureText(c.text).width + 20);
    ctx.font = 'bold 15px -apple-system, system-ui, sans-serif';
    const ww = Math.max(32, ctx.measureText(c.text).width + 18);
    ctx.fillStyle = 'rgba(250,250,255,0.95)';
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    roundRectP(ctx, bx - ww / 2, by - 14, ww, 26, 9);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + 10);
    ctx.lineTo(bx - 16, by + 20);
    ctx.lineTo(bx - 2, by + 11);
    ctx.closePath();
    ctx.fillStyle = 'rgba(250,250,255,0.95)';
    ctx.fill();
    ctx.fillStyle = '#1a1a2e';
    ctx.fillText(c.text, bx, by);
  }
  ctx.restore();
}

function drawConfetti(g) {
  for (const c of state.confetti) {
    g.save();
    g.globalAlpha = Math.max(0, Math.min(1, c.life));
    g.translate(c.x, c.y);
    g.rotate(c.rot);
    g.fillStyle = c.color;
    g.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    g.restore();
  }
  g.globalAlpha = 1;
}

// ======================================================================
//  PERSON ZEICHNEN  (Füße bei y=0, Kopf oben)
// ======================================================================
const B = {
  hipY: -54, shoulderY: -116, shoulderHalf: 22, waistHalf: 16,
  neckTop: -130, headCy: -150, headRx: 17, headRy: 20,
  shoulderJoint: 19
};

// Animations-Zustand je nach Verhalten
function computeAnim(v, t, portrait) {
  const neutral = {
    bob: 0, sway: 0, hipShift: 0, lean: 0, headTilt: 0, headTurn: 0, mouth: 0,
    armR: { ex: 6, ey: 26, hx: 4, hy: 50 },
    armL: { ex: -6, ey: 26, hx: -4, hy: 50 },
    drinkHand: null
  };
  if (portrait) return neutral;

  const beat = Math.sin(t / BEAT * Math.PI * 2 + v.phase);
  const a = {
    bob: 0, sway: Math.sin(t * 1.1 + v.phase) * 2,
    hipShift: Math.sin(t * 1.1 + v.phase) * 2.5,
    lean: Math.sin(t * 0.7 + v.phase) * 0.02,
    headTilt: Math.sin(t * 0.8 + v.phase) * 0.05,
    headTurn: v.facing * 0.14 + Math.sin(t * 0.4 + v.phase) * 0.05,
    mouth: 0,
    armR: { ex: 6, ey: 26, hx: 4, hy: 50 },
    armL: { ex: -6, ey: 26, hx: -4, hy: 50 },
    drinkHand: v.hasDrink ? 'R' : null
  };
  a.bob = Math.sin(t * v.bob + v.phase) * 2;

  switch (v.behavior) {
    case 'dance': {
      a.bob = Math.abs(beat) * 6 - 2;
      a.hipShift = beat * 6;
      a.sway = beat * 4;
      a.headTilt = beat * 0.09;
      a.armR = { ex: 15, ey: 2, hx: 22 + beat * 3, hy: -16 + beat * 5 };
      a.armL = { ex: -15, ey: 2, hx: -22 - beat * 3, hy: -16 - beat * 5 };
      a.drinkHand = null;
      break;
    }
    case 'talk': {
      const g = Math.sin(t * 4 + v.phase);
      a.armR = { ex: 12, ey: 20, hx: 20, hy: 6 + g * 8 };
      a.mouth = speakEnv(t, v.phase);
      a.bob = Math.sin(t * 2 + v.phase) * 1.4;
      if (v.hasDrink) { a.armL = { ex: -10, ey: 22, hx: -15, hy: 40 }; a.drinkHand = 'L'; }
      break;
    }
    case 'laugh': {
      a.mouth = 0.55 + 0.45 * Math.abs(Math.sin(t * 6 + v.phase));
      a.headTilt = -0.14 + Math.sin(t * 3 + v.phase) * 0.04;
      a.armR = { ex: 10, ey: 20, hx: 2, hy: 20 };
      if (v.hasDrink) { a.armL = { ex: -10, ey: 22, hx: -15, hy: 40 }; a.drinkHand = 'L'; }
      break;
    }
    case 'drink': {
      const sip = (Math.sin(t * 0.7 + v.phase) + 1) / 2;
      const raise = clamp01((sip - 0.55) / 0.45);
      a.armR = {
        ex: lerp(10, 6, raise), ey: lerp(22, 16, raise),
        hx: lerp(15, 5, raise), hy: lerp(40, -18, raise)
      };
      a.drinkHand = 'R';
      a.mouth = raise > 0.6 ? 0.15 : 0;
      break;
    }
    default: { // listen
      a.mouth = 0;
      a.headTilt = Math.sin(t * 0.9 + v.phase) * 0.06;
      if (v.hasDrink) { a.armR = { ex: 10, ey: 22, hx: 15, hy: 40 }; a.drinkHand = 'R'; }
    }
  }
  return a;
}

// Sprech-Hüllkurve: Bursts von offenem Mund
function speakEnv(t, phase) {
  const s = Math.sin(t * 9 + phase) * 0.5 + 0.5;
  const gate = Math.sin(t * 1.7 + phase * 2);
  return gate > -0.1 ? s : 0;
}

function drawPerson(g, v, o) {
  const a = computeAnim(v, o.time || 0, o.portrait);

  // --- Beine + Schuhe (fest am Boden) ---
  const hipX = a.hipShift;
  drawLeg(g, v, -11 + hipX * 0.4, hipX * 0.3);
  drawLeg(g, v, 11 + hipX * 0.4, hipX * 0.3);

  // --- Oberkörper-Gruppe (wippt & schwankt) ---
  g.save();
  g.translate(a.sway + hipX * 0.5, -a.bob);
  g.rotate(a.lean);

  const skinLight = shade(v.skin, 22);
  const skinDark = shade(v.skin, -28);

  // Arme hinter Torso: hinterer Arm zuerst
  const backSide = v.facing >= 0 ? 'L' : 'R';
  drawArm(g, v, backSide === 'R' ? a.armR : a.armL, backSide === 'R' ? 1 : -1,
    skinLight, skinDark, a.drinkHand === backSide ? v.drinkType : null, true);

  drawTorso(g, v);
  drawAccessory(g, v);

  // Hals
  g.fillStyle = skinDark;
  g.beginPath();
  g.moveTo(-7, B.neckTop + 6); g.lineTo(7, B.neckTop + 6);
  g.lineTo(6, B.neckTop - 8); g.lineTo(-6, B.neckTop - 8);
  g.closePath(); g.fill();

  // Kopf
  drawHead(g, v, a, skinLight, skinDark);

  // vorderer Arm über Torso
  const frontSide = backSide === 'R' ? 'L' : 'R';
  drawArm(g, v, frontSide === 'R' ? a.armR : a.armL, frontSide === 'R' ? 1 : -1,
    skinLight, skinDark, a.drinkHand === frontSide ? v.drinkType : null, false);

  g.restore();
}

function drawLeg(g, v, x, lean) {
  const top = B.hipY, bottom = -2;
  g.save();
  // Hose (leicht konisch)
  const grd = g.createLinearGradient(x - 8, 0, x + 8, 0);
  grd.addColorStop(0, shade(v.pants, -18));
  grd.addColorStop(0.5, v.pants);
  grd.addColorStop(1, shade(v.pants, -30));
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(x - 8, top);
  g.lineTo(x + 8, top);
  g.lineTo(x + 6 + lean, bottom);
  g.lineTo(x - 6 + lean, bottom);
  g.closePath(); g.fill();
  // Schuh
  g.fillStyle = '#1a1a1a';
  g.beginPath();
  g.ellipse(x + lean - 1, 0, 11, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.15)';
  g.beginPath();
  g.ellipse(x + lean - 3, -2, 4, 2, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawTorso(g, v) {
  const sh = B.shoulderY, sw = B.shoulderHalf, ww = B.waistHalf, hip = B.hipY;
  g.beginPath();
  g.moveTo(-ww, hip);
  g.lineTo(-sw, sh + 8);
  g.quadraticCurveTo(-sw, sh - 4, -sw + 8, sh - 6);
  g.lineTo(sw - 8, sh - 6);
  g.quadraticCurveTo(sw, sh - 4, sw, sh + 8);
  g.lineTo(ww, hip);
  g.closePath();
  const grd = g.createLinearGradient(-sw, 0, sw, 0);
  grd.addColorStop(0, shade(v.shirt, -30));
  grd.addColorStop(0.45, shade(v.shirt, 12));
  grd.addColorStop(1, shade(v.shirt, -34));
  g.fillStyle = grd;
  g.fill();
  // Kragen-Andeutung
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath();
  g.moveTo(-7, sh - 5); g.lineTo(0, sh + 3); g.lineTo(7, sh - 5);
  g.closePath(); g.fill();
}

function drawArm(g, v, arm, side, skinLight, skinDark, drink, isBack) {
  const sx = side * B.shoulderJoint, sy = B.shoulderY + 2;
  const ex = sx + arm.ex, ey = sy + arm.ey;
  const hx = sx + arm.hx, hy = sy + arm.hy;

  // Ärmel (Schulter -> Ellbogen)
  g.strokeStyle = isBack ? shade(v.shirt, -30) : shade(v.shirt, -6);
  g.lineCap = 'round';
  g.lineWidth = 13;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
  // Unterarm skin (Ellbogen -> Hand)
  g.strokeStyle = isBack ? skinDark : skinLight;
  g.lineWidth = 10;
  g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
  // Hand
  g.fillStyle = isBack ? skinDark : skinLight;
  g.beginPath(); g.arc(hx, hy, 6, 0, Math.PI * 2); g.fill();

  if (drink) drawDrink(g, hx, hy, drink);
}

function drawDrink(g, x, y, type) {
  g.save();
  g.translate(x, y - 2);
  if (type === 'wine') {
    g.strokeStyle = 'rgba(230,230,255,0.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 8); g.stroke();
    g.beginPath(); g.moveTo(-4, 8); g.lineTo(4, 8); g.stroke();
    g.fillStyle = 'rgba(200,220,255,0.35)';
    g.beginPath(); g.moveTo(-5, -8); g.quadraticCurveTo(-5, 0, 0, 0); g.quadraticCurveTo(5, 0, 5, -8); g.closePath(); g.fill();
    g.fillStyle = '#7a1030';
    g.beginPath(); g.moveTo(-4, -3); g.quadraticCurveTo(-4, 0, 0, 0); g.quadraticCurveTo(4, 0, 4, -3); g.closePath(); g.fill();
  } else if (type === 'beer') {
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(-5, -12, 10, 14);
    g.fillStyle = '#e6a817';
    g.fillRect(-5, -6, 10, 8);
    g.fillStyle = '#fff8e7';
    g.beginPath(); g.ellipse(0, -12, 5, 2.5, 0, 0, Math.PI * 2); g.fill();
  } else if (type === 'cocktail') {
    g.strokeStyle = 'rgba(230,230,255,0.85)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 2); g.lineTo(0, -4); g.stroke();
    g.fillStyle = 'rgba(255,120,180,0.7)';
    g.beginPath(); g.moveTo(-7, -12); g.lineTo(7, -12); g.lineTo(0, -4); g.closePath(); g.fill();
    g.fillStyle = '#ff5b5b';
    g.beginPath(); g.arc(6, -13, 2, 0, Math.PI * 2); g.fill();
  } else { // cup
    g.fillStyle = '#c0392b';
    g.beginPath(); g.moveTo(-5, -11); g.lineTo(5, -11); g.lineTo(4, 1); g.lineTo(-4, 1); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(-5, -11, 10, 2.5);
  }
  g.restore();
}

function drawHead(g, v, a, skinLight, skinDark) {
  const cy = B.headCy, rx = B.headRx, ry = B.headRy;
  g.save();
  g.translate(0, cy);
  g.rotate(a.headTilt);
  const tx = a.headTurn * 5; // Blickrichtung

  // Ohren
  g.fillStyle = skinDark;
  g.beginPath(); g.ellipse(-rx + 2, 0, 4, 6, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(rx - 2, 0, 4, 6, 0, 0, Math.PI * 2); g.fill();

  // Kopf-Oval mit Verlauf
  const grd = g.createRadialGradient(-5, -6, 4, 0, 0, ry + 4);
  grd.addColorStop(0, skinLight);
  grd.addColorStop(1, skinDark);
  g.fillStyle = grd;
  g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
  // Kinn-/Wangenschatten
  g.fillStyle = 'rgba(0,0,0,0.08)';
  g.beginPath(); g.ellipse(0, ry * 0.35, rx * 0.8, ry * 0.5, 0, 0, Math.PI * 2); g.fill();

  drawFacial(g, v);
  drawHair(g, v);
  drawFace(g, v, a, tx);
  drawHat(g, v);
  g.restore();
}

// Ab hier arbeiten Gesicht/Haar/Hut relativ zum Kopfmittelpunkt (0,0)
function drawFacial(g, v) {
  const rx = B.headRx, ry = B.headRy;
  g.fillStyle = v.hairColor;
  g.strokeStyle = v.hairColor;
  if (v.facial === 'beard') {
    g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 1, rx - 1, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
    g.beginPath(); g.ellipse(0, ry - 5, 7, 7, 0, 0, Math.PI * 2); g.fill();
    // Koteletten
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(-rx + 1, -4); g.lineTo(-rx + 2, 5); g.stroke();
    g.beginPath(); g.moveTo(rx - 1, -4); g.lineTo(rx - 2, 5); g.stroke();
  } else if (v.facial === 'goatee') {
    g.beginPath(); g.ellipse(0, ry - 4, 5, 7, 0, 0, Math.PI * 2); g.fill();
  } else if (v.facial === 'mustache') {
    g.beginPath();
    g.ellipse(-5, 8, 5, 2.6, 0.3, 0, Math.PI * 2);
    g.ellipse(5, 8, 5, 2.6, -0.3, 0, Math.PI * 2);
    g.fill();
  }
}

function drawHair(g, v) {
  const rx = B.headRx, ry = B.headRy;
  g.fillStyle = v.hairColor;
  const hlite = shade(v.hairColor, 26);
  switch (v.hairStyle) {
    case 'bald':
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.ellipse(-5, -ry + 7, 6, 4, -0.5, 0, Math.PI * 2); g.fill();
      break;
    case 'short':
      capHair(g, -5);
      hairSheen(g, hlite);
      break;
    case 'long':
      capHair(g, -5);
      g.fillStyle = v.hairColor;
      g.beginPath();
      g.moveTo(-rx, -4); g.quadraticCurveTo(-rx - 4, ry + 6, -rx + 2, ry + 14);
      g.lineTo(-rx + 6, ry + 6); g.lineTo(-rx + 5, -2); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(rx, -4); g.quadraticCurveTo(rx + 4, ry + 6, rx - 2, ry + 14);
      g.lineTo(rx - 6, ry + 6); g.lineTo(rx - 5, -2); g.closePath(); g.fill();
      hairSheen(g, hlite);
      break;
    case 'spiky':
      capHair(g, -2);
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.moveTo(i * 5 - 4, -ry + 4);
        g.lineTo(i * 5 + 1, -ry - 12);
        g.lineTo(i * 5 + 5, -ry + 4);
        g.closePath(); g.fill();
      }
      break;
    case 'bun':
      capHair(g, -5);
      g.fillStyle = v.hairColor;
      g.beginPath(); g.arc(0, -ry - 4, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.15)';
      g.beginPath(); g.arc(0, -ry - 4, 8, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
      hairSheen(g, hlite);
      break;
    case 'afro':
      g.fillStyle = v.hairColor;
      for (let ang = Math.PI * 0.95; ang <= Math.PI * 2.05; ang += 0.28) {
        g.beginPath();
        g.arc(Math.cos(ang) * (rx + 1), Math.sin(ang) * (ry - 1) - 2, 9, 0, Math.PI * 2);
        g.fill();
      }
      g.beginPath(); g.arc(-rx + 1, -2, 8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(rx - 1, -2, 8, 0, Math.PI * 2); g.fill();
      break;
  }
}

function capHair(g, foreheadY) {
  const rx = B.headRx, ry = B.headRy;
  g.beginPath();
  g.ellipse(0, -2, rx + 1.5, ry + 1, 0, Math.PI, Math.PI * 2);
  g.lineTo(rx + 1.5, foreheadY);
  g.quadraticCurveTo(0, foreheadY + 7, -(rx + 1.5), foreheadY);
  g.closePath();
  g.fill();
}

function hairSheen(g, color) {
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(-4, -B.headRy + 5, 7, 4, -0.4, Math.PI * 0.9, Math.PI * 1.7);
  g.stroke();
}

function drawFace(g, v, a, tx) {
  const eyeY = -2;
  // Augenbrauen
  g.strokeStyle = v.hairStyle === 'bald' ? shade(v.skin, -45) : v.hairColor;
  g.lineWidth = 2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-11 + tx, eyeY - 6); g.lineTo(-4 + tx, eyeY - 7); g.stroke();
  g.beginPath(); g.moveTo(4 + tx, eyeY - 7); g.lineTo(11 + tx, eyeY - 6); g.stroke();

  // Augen (Mandelform + Iris)
  for (const ex of [-7, 7]) {
    const x = ex + tx;
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(x, eyeY, 4, 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a2a1a';
    g.beginPath(); g.arc(x + tx * 0.3, eyeY, 2.1, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111';
    g.beginPath(); g.arc(x + tx * 0.3, eyeY, 1, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(x + tx * 0.3 - 0.8, eyeY - 1, 0.6, 0, Math.PI * 2); g.fill();
  }

  // Nase
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0 + tx, eyeY + 2); g.lineTo(-2 + tx, eyeY + 7);
  g.lineTo(1 + tx, eyeY + 8); g.stroke();

  // Mund (animiert)
  const my = eyeY + 12;
  const open = a.mouth;
  if (open > 0.08) {
    g.fillStyle = '#5a1f24';
    g.beginPath();
    g.ellipse(tx, my + open * 1.5, 4.5, 1.5 + open * 3.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.fillRect(tx - 3, my - 1, 6, 1.4); // Zähne oben
  } else {
    g.strokeStyle = '#8a3b3b';
    g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath();
    if (v.behavior === 'laugh' || v.behavior === 'talk') g.arc(tx, my - 1, 5, Math.PI * 0.12, Math.PI * 0.88);
    else g.arc(tx, my, 4.5, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  }

  // Brille
  drawGlasses(g, v, eyeY, tx);
}

function drawGlasses(g, v, eyeY, tx) {
  if (v.glasses === 'none') return;
  if (v.glasses === 'sun') {
    g.fillStyle = 'rgba(15,15,20,0.9)';
    g.beginPath(); g.ellipse(-7 + tx, eyeY, 6, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(7 + tx, eyeY, 6, 5, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#111'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-1 + tx, eyeY - 1); g.lineTo(1 + tx, eyeY - 1); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-9 + tx, eyeY - 2); g.lineTo(-5 + tx, eyeY - 3); g.stroke();
  } else {
    g.strokeStyle = '#20242a'; g.lineWidth = 1.8;
    if (v.glasses === 'round') {
      g.beginPath(); g.arc(-7 + tx, eyeY, 5.5, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(7 + tx, eyeY, 5.5, 0, Math.PI * 2); g.stroke();
    } else {
      g.strokeRect(-12.5 + tx, eyeY - 4.5, 10, 9);
      g.strokeRect(2.5 + tx, eyeY - 4.5, 10, 9);
    }
    g.beginPath(); g.moveTo(-1.5 + tx, eyeY); g.lineTo(1.5 + tx, eyeY); g.stroke();
    // Bügel zu den Ohren
    g.beginPath(); g.moveTo(-12.5 + tx, eyeY - 1); g.lineTo(-B.headRx + 1, eyeY - 2); g.stroke();
    g.beginPath(); g.moveTo(12.5 + tx, eyeY - 1); g.lineTo(B.headRx - 1, eyeY - 2); g.stroke();
  }
}

function drawHat(g, v) {
  const rx = B.headRx, ry = B.headRy, top = -ry;
  switch (v.hat) {
    case 'cap':
      g.fillStyle = '#c0392b';
      g.beginPath(); g.ellipse(0, top + 5, rx + 1, 8, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillRect(-rx - 1, top + 4, (rx + 1) * 2, 4);
      g.fillStyle = '#a93226';
      g.beginPath(); g.ellipse(2, top + 6, rx + 8, 4, 0, Math.PI * 1.05, Math.PI * 1.95); g.fill();
      g.fillStyle = '#e74c3c';
      g.beginPath(); g.arc(0, top + 2, 2, 0, Math.PI * 2); g.fill();
      break;
    case 'beanie':
      g.fillStyle = '#2980b9';
      g.beginPath(); g.ellipse(0, top + 6, rx + 1, 9, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillRect(-rx - 1, top + 4, (rx + 1) * 2, 6);
      g.fillStyle = '#3498db';
      g.fillRect(-rx - 1, top + 8, (rx + 1) * 2, 4);
      g.fillStyle = '#5dade2';
      g.beginPath(); g.arc(0, top - 2, 3, 0, Math.PI * 2); g.fill();
      break;
    case 'tophat':
      g.fillStyle = '#1a1a1a';
      g.fillRect(-rx - 4, top + 2, (rx + 4) * 2, 4);
      g.fillRect(-rx + 3, top - 20, (rx - 3) * 2, 24);
      g.fillStyle = '#c0392b';
      g.fillRect(-rx + 3, top - 3, (rx - 3) * 2, 4);
      g.fillStyle = 'rgba(255,255,255,0.1)';
      g.fillRect(-rx + 5, top - 18, 3, 20);
      break;
    case 'party':
      g.fillStyle = '#e84393';
      g.beginPath();
      g.moveTo(-12, top + 5); g.lineTo(0, top - 26); g.lineTo(12, top + 5);
      g.closePath(); g.fill();
      g.strokeStyle = '#ffd700'; g.lineWidth = 2;
      for (let k = 1; k <= 3; k++) {
        const yy = top + 5 - k * 8, ww = 9 - k * 2.3;
        g.beginPath(); g.moveTo(-ww, yy); g.lineTo(ww, yy); g.stroke();
      }
      g.fillStyle = '#ffd700';
      g.beginPath(); g.arc(0, top - 26, 4, 0, Math.PI * 2); g.fill();
      break;
  }
}

function drawAccessory(g, v) {
  const sh = B.shoulderY;
  if (v.accessory === 'tie') {
    g.fillStyle = '#c0392b';
    g.beginPath();
    g.moveTo(0, sh - 2); g.lineTo(-4, sh + 6); g.lineTo(-3, sh + 34);
    g.lineTo(0, sh + 42); g.lineTo(3, sh + 34); g.lineTo(4, sh + 6);
    g.closePath(); g.fill();
    g.fillStyle = '#922b21';
    g.beginPath(); g.moveTo(0, sh - 2); g.lineTo(-4, sh + 4); g.lineTo(4, sh + 4); g.closePath(); g.fill();
  } else if (v.accessory === 'bowtie') {
    g.fillStyle = '#e84393';
    g.beginPath(); g.moveTo(0, sh); g.lineTo(-11, sh - 5); g.lineTo(-11, sh + 6); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, sh); g.lineTo(11, sh - 5); g.lineTo(11, sh + 6); g.closePath(); g.fill();
    g.fillStyle = '#b7297a';
    g.beginPath(); g.arc(0, sh, 3, 0, Math.PI * 2); g.fill();
  } else if (v.accessory === 'scarf') {
    g.fillStyle = '#e67e22';
    g.beginPath();
    g.moveTo(-14, sh - 4); g.quadraticCurveTo(0, sh + 6, 14, sh - 4);
    g.quadraticCurveTo(0, sh + 12, -14, sh - 4); g.closePath(); g.fill();
    g.fillStyle = '#d35400';
    g.fillRect(-4, sh + 4, 8, 24);
  }
}

// Porträt (Kopf + Oberkörper) für Foto / Lupe — neutrale Pose
function drawPortrait(g, v, cw, ch) {
  g.clearRect(0, 0, cw, ch);
  const bg = g.createRadialGradient(cw / 2, ch * 0.42, 10, cw / 2, ch * 0.42, ch);
  bg.addColorStop(0, '#3a2833');
  bg.addColorStop(1, '#160e13');
  g.fillStyle = bg;
  g.fillRect(0, 0, cw, ch);
  g.save();
  g.translate(cw / 2, ch * 1.15);
  const s = ch / 150;
  g.scale(s, s);
  drawPerson(g, v, { portrait: true });
  g.restore();
}

// === Farb-Helfer: aufhellen/abdunkeln ===
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, r + amt));
  g = Math.max(0, Math.min(255, g + amt));
  b = Math.max(0, Math.min(255, b + amt));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function roundRectP(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// === Init ===
function initLights() {
  const cols = [
    'rgba(255,80,80,ALPHA)', 'rgba(80,140,255,ALPHA)',
    'rgba(80,255,160,ALPHA)', 'rgba(255,200,60,ALPHA)'
  ];
  state.lights = cols.map((c, i) => ({
    color: c, sp: 0.4 + i * 0.15, ph: i * 1.7, x: W / 2, y: 120
  }));
}

function initBgCrowd() {
  state.bgCrowd = [];
  for (let i = 0; i < 14; i++) {
    state.bgCrowd.push({
      x: 40 + Math.random() * (W - 80),
      y: 250 + Math.random() * 26,
      s: 0.5 + Math.random() * 0.2,
      sp: 0.8 + Math.random() * 1.4,
      ph: Math.random() * Math.PI * 2
    });
  }
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

initLights();
initBgCrowd();
clearInspect();
requestAnimationFrame(frame);
