'use strict';
// =====================================================
//  Verrücktes Kaufhaus – Überwachungskamera-Horror
// =====================================================

const W = 960, H = 540;
const TAU = Math.PI * 2;

const camCv = document.getElementById('cam');
const ctx = camCv.getContext('2d');
const zoomCv = document.getElementById('zoom');
const zctx = zoomCv.getContext('2d');
const scareCv = document.getElementById('scare');
const sctx = scareCv.getContext('2d');
const thumbBtns = Array.from(document.querySelectorAll('.thumb'));
const thumbCtxs = thumbBtns.map(b => b.querySelector('canvas').getContext('2d'));

const $ = id => document.getElementById(id);
const el = {
  ciaLog: $('cia-log'), dossier: $('dossier-list'), attempts: $('attempts'), clock: $('clock'),
  door: $('door-status'), doorPanel: $('door-panel'), target: $('target-label'),
  btnArrest: $('btn-arrest'), btnReboot: $('btn-reboot'), btnMute: $('btn-mute'), monitor: $('monitor'),
  ovStart: $('overlay-start'), ovWin: $('overlay-win'), ovLose: $('overlay-lose'),
  btnStart: $('btn-start'), btnRestartWin: $('btn-restart-win'), btnRestartLose: $('btn-restart-lose'),
  winText: $('win-text'), winCv: $('win-portrait'), winTraits: $('win-traits'),
  loseTitle: $('lose-title'), loseText: $('lose-text'), loseCv: $('lose-portrait'), loseTraits: $('lose-traits'),
};

// ---------- Helfer ----------
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function poly(c, pts, fill) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fillStyle = fill; c.fill();
}
function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function dot(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }

// =====================================================
//  Audio (WebAudio, alles synthetisch)
// =====================================================
const audio = { ctx: null, master: null, muted: false, noise: null };
function initAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const a = new AC(); audio.ctx = a;
    audio.master = a.createGain(); audio.master.gain.value = audio.muted ? 0 : 0.7;
    audio.master.connect(a.destination);
    const len = a.sampleRate * 2;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    audio.noise = buf;
    // Brummen der Neonröhren
    const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const g = a.createGain(); g.gain.value = 0.03;
    o.connect(f); f.connect(g); g.connect(audio.master); o.start();
    // leises Rauschen
    const n = a.createBufferSource(); n.buffer = buf; n.loop = true;
    const nf = a.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 600;
    const ng = a.createGain(); ng.gain.value = 0.018;
    n.connect(nf); nf.connect(ng); ng.connect(audio.master); n.start();
  } catch (e) { audio.ctx = null; }
}
function sfxNoise(dur, vol, freq = 1500, q = 0.8) {
  const a = audio.ctx; if (!a) return;
  const t = a.currentTime;
  const s = a.createBufferSource(); s.buffer = audio.noise;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(audio.master);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function sfxTone(freq, dur, vol, type = 'sine', delay = 0, freqEnd = null) {
  const a = audio.ctx; if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(audio.master); o.start(t); o.stop(t + dur + 0.05);
}
const SFX = {
  switch() { sfxNoise(0.18, 0.22, 2500, 0.5); },
  radio() { sfxTone(1250, 0.07, 0.1, 'square'); sfxTone(1250, 0.07, 0.1, 'square', 0.12); sfxNoise(0.25, 0.07, 3000, 1); },
  heart(v = 0.6) { sfxTone(70, 0.16, v, 'sine', 0, 40); sfxTone(60, 0.14, v * 0.7, 'sine', 0.2, 35); },
  rattle() { sfxNoise(0.12, 0.4, 900, 3); sfxTone(230, 0.05, 0.15, 'square'); },
  wrong() { sfxTone(160, 0.4, 0.22, 'sawtooth'); sfxTone(110, 0.5, 0.22, 'sawtooth', 0.15); },
  win() { [523, 659, 784, 1046].forEach((f, i) => sfxTone(f, 0.3, 0.16, 'triangle', i * 0.12)); },
  scream() { sfxNoise(1.4, 0.6, 1800, 0.7); sfxTone(900, 1.2, 0.35, 'sawtooth', 0, 150); sfxTone(1300, 1.0, 0.2, 'square', 0.05, 300); },
  click() { sfxTone(900, 0.03, 0.06, 'square'); },
  buzz() { sfxNoise(0.25, 0.12, 120, 2); },
};

// =====================================================
//  Grafik-Vorrat: Rauschen, Scanlines, Vignette
// =====================================================
const noiseFrames = [];
for (let k = 0; k < 6; k++) {
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 135;
  const g = cv.getContext('2d');
  const img = g.createImageData(240, 135);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  noiseFrames.push(cv);
}
function fxFor(c) {
  if (c.__fx) return c.__fx;
  const sc = document.createElement('canvas'); sc.width = 4; sc.height = 4;
  const sg = sc.getContext('2d'); sg.fillStyle = 'rgba(0,0,0,0.22)'; sg.fillRect(0, 0, 4, 1); sg.fillRect(0, 2, 4, 1);
  const vig = c.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 600);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.7)');
  c.__fx = { scan: c.createPattern(sc, 'repeat'), vig };
  return c.__fx;
}

// =====================================================
//  Räume & Geometrie
// =====================================================
const ROOM_DEFS = [
  { name: 'SÜSSIGKEITEN', short: 'Süßes' },
  { name: 'SPIELZEUG', short: 'Spielzeug' },
  { name: 'KLEIDUNG', short: 'Kleidung' },
  { name: 'ELEKTRONIK', short: 'Elektronik' },
  { name: 'FLUR · BÜRO', short: 'Flur' },
];
const HORIZON = 235;
function wallX(y) { return 120 - (y - HORIZON) * 120 / 305; }      // linke Wand an der Bodenlinie
function scaleAt(y) { return 0.55 + (y - HORIZON) / 305 * 0.6; }  // Größe nach Tiefe
function randFloor() { const y = rand(275, 505); const m = wallX(y) + 45; return { x: rand(m, W - m), y }; }
function clampFloor(p) { p.y = clamp(p.y, 268, 510); const m = wallX(p.y) + 40; p.x = clamp(p.x, m, W - m); }

const DOOR_L = { x: 92, y: 334 };
const DOOR_R = { x: 868, y: 334 };
const STAFF_DOOR = { x: 736, y: 246 };

function backSpots(skipFrom = -1, skipTo = -1) {
  const s = [];
  for (let x = 190; x <= 780; x += 84) {
    if (x >= skipFrom && x <= skipTo) continue;
    s.push({ x, y: 258, face: 'back' });
  }
  return s;
}
const SPOTS = [
  [...backSpots(), { x: 330, y: 438, face: 'back' }, { x: 630, y: 438, face: 'back' }],
  [...backSpots(), { x: 430, y: 446, face: 'back' }, { x: 530, y: 446, face: 'back' }],
  [...backSpots(), { x: 300, y: 428, face: 'back' }, { x: 660, y: 428, face: 'back' }, { x: 225, y: 384, face: 'right' }, { x: 735, y: 384, face: 'left' }],
  [...backSpots(690, 790), { x: 330, y: 440, face: 'back' }, { x: 630, y: 440, face: 'back' }],
];

// Flur: Kamera hängt über der Bürotür und schaut den Gang hinunter
function hallSc(z) { return 1 / (1 + (1 - z) * 7); }
function hallY(s, f) { return 175 + s * (365 - 540 * f); }   // f: 0 = Boden, 1 = Decke
function hallX(s, side) { return 480 + side * 480 * s; }
function hallPos(z, lx) {
  const s = hallSc(z);
  // je näher an der Kamera, desto größer (am Ende füllt er fast das Bild)
  return { x: 480 + lx * 480 * s * 0.72, y: hallY(s, 0), scale: s * (2.6 + Math.pow(z, 6) * 0.9) };
}

// =====================================================
//  Aussehen & Hinweise
// =====================================================
const CLUE_ATTRS = ['hat', 'topKind', 'topTone', 'topPattern', 'bottom', 'bag', 'glasses', 'height'];
const POOL = {
  hat: ['none', 'cap', 'beanie', 'fedora'], topKind: ['shirt', 'coat'], topTone: ['light', 'dark'],
  topPattern: ['plain', 'stripes', 'checked'], bottom: ['lightPants', 'darkPants', 'skirt'],
  bag: ['none', 'handbag', 'backpack'], glasses: ['none', 'sun'], height: ['short', 'medium', 'tall'],
};
const BEHAVIORS = ['slow', 'twitch', 'limp', 'stare', 'nobuy', 'avoid'];

const CLUE_TEXT = {
  hat: {
    none: ['Der Täter trägt nichts auf dem Kopf.', 'Keine Kopfbedeckung'],
    cap: ['Der Täter trägt eine Schirmmütze (Cap).', 'Schirmmütze'],
    beanie: ['Der Täter trägt eine Wollmütze.', 'Wollmütze'],
    fedora: ['Der Täter trägt einen Hut mit breiter Krempe.', 'Hut mit Krempe'],
  },
  topKind: {
    shirt: ['Der Täter trägt KEINEN langen Mantel.', 'Kein Mantel'],
    coat: ['Der Täter trägt einen langen Mantel.', 'Langer Mantel'],
  },
  topTone: {
    light: ['Sein Oberteil ist hell.', 'Helles Oberteil'],
    dark: ['Sein Oberteil ist dunkel.', 'Dunkles Oberteil'],
  },
  topPattern: {
    plain: ['Sein Oberteil hat kein Muster.', 'Oberteil ohne Muster'],
    stripes: ['Sein Oberteil ist gestreift.', 'Gestreiftes Oberteil'],
    checked: ['Sein Oberteil ist kariert.', 'Kariertes Oberteil'],
  },
  bottom: {
    lightPants: ['Er trägt eine helle Hose.', 'Helle Hose'],
    darkPants: ['Er trägt eine dunkle Hose.', 'Dunkle Hose'],
  },
  bag: {
    none: ['Er hat weder Umhängetasche noch Rucksack dabei. (Ein Einkaufskorb zählt nicht!)', 'Kein Rucksack, keine Umhängetasche'],
    handbag: ['Er trägt eine Umhängetasche (Riemen quer über den Körper).', 'Umhängetasche'],
    backpack: ['Er trägt einen Rucksack.', 'Rucksack'],
  },
  glasses: {
    none: ['Er trägt keine Sonnenbrille.', 'Keine Sonnenbrille'],
    sun: ['Er trägt eine Sonnenbrille – obwohl er drinnen ist!', 'Sonnenbrille'],
  },
  height: {
    short: ['Er ist kleiner als die meisten Leute.', 'Eher klein'],
    tall: ['Er ist auffällig groß.', 'Sehr groß'],
  },
};
const BEH_TEXT = {
  slow: ['Zeugen sagen: Er läuft viel langsamer als alle anderen.', 'Läuft langsam'],
  twitch: ['Er zuckt manchmal plötzlich ruckartig zusammen.', 'Zuckt manchmal'],
  limp: ['Er hinkt beim Gehen – er wackelt auf und ab.', 'Hinkt'],
  stare: ['Er bleibt manchmal stehen und starrt direkt in die Kameras.', 'Starrt in Kameras'],
  nobuy: ['Er kauft nichts: Er greift nie in ein Regal und hat keinen Einkaufskorb.', 'Kein Einkaufskorb'],
  avoid: ['Er hält immer Abstand zu anderen Menschen.', 'Hält Abstand'],
};

const TONE = { light: '#d4d4d4', dark: '#2a2a2a' };
const PANTS = { lightPants: '#acacac', darkPants: '#232323', skirt: '#5c5c5c' };
const HMUL = { short: 0.87, medium: 1, tall: 1.14 };

function randomApp(isMurderer) {
  return {
    hat: pick(['none', 'none', 'cap', 'beanie', 'fedora']),
    topKind: pick(['shirt', 'shirt', 'coat']),
    topTone: pick(['light', 'dark']),
    topPattern: pick(['plain', 'plain', 'stripes', 'checked']),
    bottom: isMurderer ? pick(['lightPants', 'darkPants']) : pick(['lightPants', 'darkPants', 'darkPants', 'skirt']),
    bag: pick(['none', 'none', 'handbag', 'backpack']),
    glasses: pick(['none', 'none', 'none', 'sun']),
    height: pick(['short', 'medium', 'medium', 'tall']),
    skin: pick(['#cbcbcb', '#ababab', '#8c8c8c', '#707070']),
    hair: pick(['#141414', '#3a3a3a', '#686868', '#9c9c9c', '#d2d2d2']),
    hairStyle: isMurderer ? pick(['short', 'bald']) : pick(['short', 'short', 'long', 'bald']),
  };
}

// =====================================================
//  Spielzustand
// =====================================================
const state = {
  phase: 'menu', time: 0, t: 0, frame: 0,
  view: 0, rooms: [], people: [], murderer: null,
  selected: null, hover: null,
  attempts: 3, clues: [], clueKeys: [], msgs: [], revealed: 0,
  probeAt: 0, finalAt: 0, probeStarted: false, finalStarted: false,
  camDown: [null, null, null, null, null], failT: 50,
  arrest: null, rattle: null, scareT: 0, hbT: 0,
  switchFx: 0, tear: null, thumbT: 0, domT: 0,
};

function makeRooms() {
  const rooms = [];
  for (let i = 0; i < 5; i++) {
    rooms.push({ id: i, light: 1, ep: 0, flT: rand(3, 12), eyeT: 0, clownTilt: 0, horseAmp: 0 });
  }
  rooms[2].mannequins = [{ x: 215, y: 478, facing: 'front' }, { x: 775, y: 298, facing: 'front' }];
  return rooms;
}

let nextId = 1;
function makePerson(app, beh, opts = {}) {
  const p = {
    id: nextId++, app, beh: new Set(beh), room: randi(0, 3), x: 0, y: 0, z: 0, lx: 0,
    mode: 'walk', target: { x: 0, y: 0 }, nextMode: 'shop', shopFace: 'back', wait: 0,
    stops: randi(2, 4), speed: rand(55, 70), speedMul: 1, phase: rand(0, TAU), facing: 'front',
    twitchT: rand(1, 4), twitch: 0, twitchDir: 1, stareT: rand(5, 14), avoidCd: 0,
    isStaff: !!opts.staff, isMurderer: !!opts.murderer, goal: null, hit: null,
    moving: false, frozen: false, staring: false,
    // Einkaufstüten: wer einkauft, trägt welche – wer "nichts kauft" (und das Personal) nie
    bags: (opts.staff || beh.includes('nobuy')) ? 0 : randi(1, 2),
    hallStage: null, hallMode: null, hallTarget: null, door: null, toRoom: 0, entry: 'L', transitT: 0,
  };
  const pt = randFloor(); p.x = pt.x; p.y = pt.y;
  return p;
}

function matchesClothes(app) {
  const M = state.murderer;
  return state.clueKeys.every(k => app[k] === M.app[k]);
}
function makeDifferent(app) {
  const M = state.murderer;
  let guard = 0;
  while (matchesClothes(app) && guard++ < 20) {
    const k = pick(state.clueKeys);
    app[k] = pick(POOL[k].filter(v => v !== M.app[k]));
  }
}

function setupWorld() {
  nextId = 1;
  state.rooms = makeRooms();
  state.people = [];
  state.selected = null; state.hover = null;
  state.attempts = 3; state.t = 0;
  state.camDown = [null, null, null, null, null]; state.failT = rand(45, 70);
  state.arrest = null; state.rattle = null; state.scareT = 0; state.hbT = 0;
  state.probeStarted = false; state.finalStarted = false;
  state.probeAt = rand(95, 130);
  state.finalAt = rand(255, 290);

  // --- Täter ---
  const mBeh = shuffle(BEHAVIORS.slice()).slice(0, 2);
  const M = makePerson(randomApp(true), mBeh, { murderer: true });
  state.murderer = M;
  const keys = shuffle(CLUE_ATTRS.filter(k => !(k === 'height' && M.app.height === 'medium'))).slice(0, 5);
  state.clueKeys = keys;
  // Reihenfolge der Hinweise: Kleidung, Kleidung, Verhalten, Kleidung, Kleidung, Verhalten, Kleidung
  state.clues = [
    { kind: 'app', key: keys[0] }, { kind: 'app', key: keys[1] }, { kind: 'beh', key: mBeh[0] },
    { kind: 'app', key: keys[2] }, { kind: 'app', key: keys[3] }, { kind: 'beh', key: mBeh[1] },
    { kind: 'app', key: keys[4] },
  ];
  state.revealed = 0;

  const people = [M];
  // --- zwei Doppelgänger: gleiche Kleidung, aber nur EIN Verhalten des Täters ---
  for (let i = 0; i < 2; i++) {
    const app = randomApp(false);
    for (const k of keys) app[k] = M.app[k];
    people.push(makePerson(app, [mBeh[i]]));
  }
  // --- normale Kunden ---
  const decoyBeh = shuffle([...BEHAVIORS, ...BEHAVIORS]);
  for (let i = 0; i < 10; i++) {
    const app = randomApp(false);
    for (const k of CLUE_ATTRS) if (Math.random() < 0.4) app[k] = M.app[k];
    makeDifferent(app);
    const beh = i < 4 ? [decoyBeh[i]] : [];
    people.push(makePerson(app, beh));
  }
  // --- zwei Mitarbeiter (gehen manchmal ins Lager im Flur) ---
  for (let i = 0; i < 2; i++) {
    const app = Object.assign(randomApp(false), {
      hat: 'none', topKind: 'shirt', topTone: 'dark', topPattern: 'plain', bottom: 'darkPants', bag: 'none', glasses: 'none',
    });
    makeDifferent(app);
    people.push(makePerson(app, [], { staff: true }));
  }
  // Nummern zufällig verteilen
  const ids = shuffle(people.map((_, i) => i + 1));
  people.forEach((p, i) => { p.id = ids[i]; });
  state.people = people;
  for (const p of people) pickSpot(p);

  // --- Funksprüche planen ---
  const clueTimes = [12, 45, 80, 115, 150, 185, 220];
  state.msgs = [
    { at: 1.5, text: 'Hier CIA-Hauptquartier. Bestätigt: Der Täter ist im Kaufhaus – und er will zu eurem Büro. Behaltet die Kameras im Blick!' },
    { at: 28, text: 'Tipp: Achtet nicht nur auf die Kleidung. Beobachtet auch, WIE sich die Leute bewegen.' },
    { at: 240, text: 'Das waren alle Hinweise, die wir haben. Jetzt liegt es an euch, Agenten!' },
  ];
  state.clues.forEach((cl, i) => state.msgs.push({ at: clueTimes[i], clue: i }));
  state.msgs.sort((a, b) => a.at - b.at);

  el.ciaLog.innerHTML = '';
  renderDossier();
  updateAttempts();
}

// =====================================================
//  Bewegung der Menschen
// =====================================================
function speedOf(p) {
  let v = p.speed * p.speedMul;
  if (p.beh.has('slow')) v *= 0.45;
  if (p.beh.has('limp')) v *= 0.8 * (0.55 + 0.9 * Math.abs(Math.sin(p.phase)));
  if (p.goal && p.isMurderer) v *= 1.1;
  return v;
}
function stepToward(p, tx, ty, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  const v = speedOf(p);
  const sp = v * (0.5 + 0.5 * scaleAt(p.y)) * dt;
  if (d <= sp) { p.x = tx; p.y = ty; return true; }
  p.x += dx / d * sp; p.y += dy / d * sp;
  p.phase += dt * Math.max(4, v / 7);
  p.moving = true;
  if (Math.abs(dy) > Math.abs(dx) * 0.7) p.facing = dy > 0 ? 'front' : 'back';
  else p.facing = dx > 0 ? 'right' : 'left';
  return false;
}
function othersInRoom(p) {
  return state.people.filter(o => o !== p && o.room === p.room && o.mode !== 'transit');
}
function nearestOther(p) {
  let best = null;
  for (const o of othersInRoom(p)) {
    const d = Math.hypot(o.x - p.x, (o.y - p.y) * 1.5);
    if (!best || d < best.d) best = { p: o, d };
  }
  return best;
}
function pickSpot(p) {
  const spots = SPOTS[p.room];
  const others = othersInRoom(p);
  const distTo = pt => others.reduce((m, o) => Math.min(m, Math.hypot(o.x - pt.x, o.y - pt.y)), 9999);
  const wantsShop = !p.beh.has('nobuy') && Math.random() < 0.8;
  if (wantsShop) {
    let s = pick(spots);
    if (p.beh.has('avoid')) {
      s = spots.slice().sort((a, b) => distTo(b) - distTo(a))[0];
    }
    p.target = { x: s.x + rand(-12, 12), y: s.y };
    p.nextMode = 'shop'; p.shopFace = s.face;
  } else {
    let t = randFloor();
    if (p.beh.has('avoid')) {
      let best = t;
      for (let i = 0; i < 8; i++) { const c = randFloor(); if (distTo(c) > distTo(best)) best = c; }
      t = best;
    } else if (others.length && Math.random() < 0.45) {
      // zu jemandem hingehen und "quatschen"
      const o = pick(others);
      t = { x: o.x + pick([-1, 1]) * rand(28, 38), y: o.y + rand(-6, 6) };
      clampFloor(t);
    }
    p.target = t; p.nextMode = 'loiter';
  }
  p.mode = 'walk';
}
function goDoor(p, d) {
  p.door = d;
  const pt = d === 'L' ? DOOR_L : d === 'R' ? DOOR_R : STAFF_DOOR;
  p.target = { x: pt.x, y: pt.y };
  p.mode = 'toDoor';
}
function routeToward(p) {
  // Ziel ist immer der Flur (über Elektronik)
  if (p.room === 3) { goDoor(p, 'S'); return; }
  const cw = (3 - p.room + 4) % 4, ccw = (p.room - 3 + 4) % 4;
  goDoor(p, cw <= ccw ? 'R' : 'L');
}
function decideNext(p) {
  if (p.goal) { routeToward(p); return; }
  p.stops--;
  if (p.stops <= 0) {
    p.stops = randi(2, 4);
    if (p.isStaff && Math.random() < 0.5) { p.goal = { room: 4, purpose: 'lager' }; routeToward(p); return; }
    goDoor(p, Math.random() < 0.5 ? 'L' : 'R');
    return;
  }
  pickSpot(p);
}
function leaveRoom(p) {
  const r = p.room;
  if (p.door === 'R') { p.toRoom = (r + 1) % 4; p.entry = 'L'; }
  else if (p.door === 'L') { p.toRoom = (r + 3) % 4; p.entry = 'R'; }
  else { p.toRoom = 4; p.entry = 'H'; }
  p.mode = 'transit';
  p.transitT = p.entry === 'H' ? 1.0 : rand(1.4, 2.6) * (p.beh.has('slow') ? 1.6 : 1);
}
function arrive(p) {
  p.room = p.toRoom;
  if (p.room === 4) {
    p.z = 0.01; p.lx = rand(-0.15, 0.15);
    p.hallStage = 'in'; p.hallMode = 'walk'; p.facing = 'front'; p.mode = 'hall';
    setHallTarget(p);
    return;
  }
  const pt = p.entry === 'L' ? DOOR_L : p.entry === 'R' ? DOOR_R : STAFF_DOOR;
  p.x = pt.x; p.y = pt.y;
  if (p.goal && p.goal.room !== p.room) {
    const t = randFloor(); t.y = clamp(t.y, 290, 420);
    t.x = (t.x + 480) / 2;
    p.target = t; p.mode = 'walk'; p.nextMode = 'loiter';
  } else {
    pickSpot(p);
  }
}

function updatePerson(p, dt) {
  p.moving = false;
  if (p.frozen) return;
  if (p.beh.has('twitch')) {
    p.twitchT -= dt;
    if (p.twitch > 0) p.twitch -= dt;
    if (p.twitchT <= 0) {
      p.twitch = 0.2; p.twitchDir = Math.random() < 0.5 ? -1 : 1; p.twitchT = rand(1.6, 4.2);
      if (p.mode === 'walk' || p.mode === 'toDoor') { p.x += p.twitchDir * 4; }
    }
  }
  if (p.mode === 'transit') { p.transitT -= dt; if (p.transitT <= 0) arrive(p); return; }
  if (p.room === 4) { updateHall(p, dt); return; }

  if (p.beh.has('stare') && !p.goal && (p.mode === 'shop' || p.mode === 'loiter' || p.mode === 'walk')) {
    p.stareT -= dt;
    if (p.stareT <= 0) { p.stareT = rand(9, 16); p.mode = 'stare'; p.wait = 3.5; p.facing = 'front'; }
  }

  switch (p.mode) {
    case 'walk':
      if (stepToward(p, p.target.x, p.target.y, dt)) {
        p.mode = p.nextMode;
        p.wait = p.goal ? rand(0.3, 0.8) : (p.mode === 'shop' ? rand(4, 9) : rand(3, 7));
        p.facing = p.mode === 'shop' ? p.shopFace : pick(['front', 'front', 'left', 'right']);
      }
      break;
    case 'shop': case 'loiter': case 'stare':
      p.wait -= dt;
      if (p.wait <= 0) {
        if (p.mode === 'shop' && !p.isStaff && !p.beh.has('nobuy') && p.bags < 3 && Math.random() < 0.6) p.bags++;
        decideNext(p);
      }
      break;
    case 'toDoor':
      if (stepToward(p, p.target.x, p.target.y, dt)) leaveRoom(p);
      break;
  }

  if (p.beh.has('avoid') && !p.goal && (p.mode === 'shop' || p.mode === 'loiter')) {
    p.avoidCd -= dt;
    if (p.avoidCd <= 0) {
      const o = nearestOther(p);
      if (o && o.d < 85) {
        p.avoidCd = 1.2;
        const ang = Math.atan2(p.y - o.p.y, p.x - o.p.x);
        const t = { x: p.x + Math.cos(ang) * 130, y: p.y + Math.sin(ang) * 70 };
        clampFloor(t);
        p.target = t; p.mode = 'walk'; p.nextMode = 'loiter';
      }
    }
  }
}

// ----- Flur -----
function setHallTarget(p) {
  if (p.hallStage === 'out' || !p.goal) { p.hallStage = 'out'; p.hallTarget = { z: 0, lx: 0 }; return; }
  const pu = p.goal.purpose;
  if (pu === 'final') p.hallTarget = { z: 0.97, lx: 0 };
  else if (pu === 'probe') p.hallTarget = { z: 0.55, lx: rand(-0.25, 0.25) };
  else p.hallTarget = { z: 0.42, lx: -1.05 };
}
function hallArrive(p) {
  if (p.hallStage === 'out') {
    p.goal = null; p.hallStage = null; p.hallMode = null;
    p.mode = 'transit'; p.toRoom = 3; p.entry = 'S'; p.transitT = 0.8;
    return;
  }
  const pu = p.goal.purpose;
  if (pu === 'final') { p.hallMode = 'door'; p.facing = 'front'; p.staring = true; startRattle(); }
  else if (pu === 'probe') { p.hallMode = 'wait'; p.wait = 4.5; p.facing = 'front'; p.staring = true; }
  else { p.hallMode = 'wait'; p.wait = rand(4, 8); p.facing = 'left'; }
}
function updateHall(p, dt) {
  if (p.hallMode === 'walk') {
    const final = p.isMurderer && p.goal && p.goal.purpose === 'final' && p.hallStage === 'in';
    const sp = final ? 0.024 * p.speedMul * (p.beh.has('slow') ? 0.8 : 1)
                     : 0.06 * (p.beh.has('slow') ? 0.6 : 1);
    const dz = p.hallTarget.z - p.z;
    if (Math.abs(dz) <= sp * dt) {
      p.z = p.hallTarget.z; p.lx = p.hallTarget.lx;
      hallArrive(p);
    } else {
      p.z += Math.sign(dz) * sp * dt;
      p.lx += (p.hallTarget.lx - p.lx) * Math.min(1, dt * 0.8);
      p.moving = true;
      p.phase += dt * (final ? 4.5 : 7);
      p.facing = dz > 0 ? 'front' : 'back';
    }
  } else if (p.hallMode === 'wait') {
    p.wait -= dt;
    if (p.wait <= 0) { p.staring = false; p.hallStage = 'out'; setHallTarget(p); p.hallMode = 'walk'; }
  }
}

// =====================================================
//  Täter-KI, Licht, Kameraausfälle
// =====================================================
function hurry(p) {
  if (p.room !== 4 && (p.mode === 'shop' || p.mode === 'loiter' || p.mode === 'stare')) p.wait = Math.min(p.wait, 0.4);
}
function updateMurderer() {
  const M = state.murderer;
  if (!M || !state.people.includes(M)) return;
  if (!state.probeStarted && state.t >= state.probeAt && !M.goal) {
    state.probeStarted = true;
    M.goal = { room: 4, purpose: 'probe' };
    hurry(M);
  }
  if (!state.finalStarted && state.t >= state.finalAt) {
    state.finalStarted = true;
    if (M.room === 4 && M.mode === 'hall') {
      M.goal = { room: 4, purpose: 'final' };
      M.hallStage = 'in'; M.hallMode = 'walk'; M.staring = false;
      setHallTarget(M);
    } else {
      M.goal = { room: 4, purpose: 'final' };
      hurry(M);
    }
    pushMsg('⚠ ACHTUNG! Unsere Sensoren zeigen: Der Täter ist jetzt auf dem Weg zu eurem Büro! Beeilt euch!', 'bad');
  }
}

function updateLights(dt) {
  const intensity = clamp(state.t / 300, 0, 1);
  for (const r of state.rooms) {
    if (r.ep > 0) {
      r.ep -= dt;
      r.light = Math.random() < 0.55 ? rand(0.04, 0.22) : rand(0.55, 0.9);
      if (r.ep <= 0) { r.light = 1; onBlackoutEnd(r); }
    } else {
      r.light = 0.93 + Math.random() * 0.07;
      r.flT -= dt;
      if (r.flT <= 0) {
        r.ep = rand(0.15, 0.45 + intensity * 1.3);
        r.flT = rand(6, 16) * (1 - intensity * 0.45) * (r.id === 4 ? 0.7 : 1);
        if (r.id === state.view && state.phase === 'play') SFX.buzz();
      }
    }
    if (r.eyeT > 0) r.eyeT -= dt;
    r.horseAmp *= Math.pow(0.85, dt);
  }
}
function onBlackoutEnd(r) {
  if (r.id === 1) { r.clownTilt = rand(-0.5, 0.5); if (Math.random() < 0.5) r.horseAmp = 0.25; }
  if (r.id === 2) {
    // Schaufensterpuppen haben sich bewegt …
    for (const m of r.mannequins) {
      if (Math.random() < 0.5) m.facing = m.facing === 'front' ? 'back' : 'front';
      m.x = clamp(m.x + rand(-12, 12), 180, 790);
    }
  }
  if (r.id === 3 && Math.random() < 0.35) r.eyeT = 1.5;
}

function updateCams(dt) {
  state.failT -= dt;
  if (state.failT <= 0) {
    state.failT = rand(40, 70);
    const opts = [0, 1, 2, 3].filter(i => !state.camDown[i]);
    if (opts.length) {
      const i = pick(opts);
      state.camDown[i] = { reboot: 0, auto: 35 };
      if (i === state.view) SFX.switch();
    }
  }
  for (let i = 0; i < 5; i++) {
    const d = state.camDown[i];
    if (!d) continue;
    if (d.reboot > 0) { d.reboot -= dt; if (d.reboot <= 0) { state.camDown[i] = null; if (i === state.view) SFX.switch(); } }
    else { d.auto -= dt; if (d.auto <= 0) state.camDown[i] = null; }
  }
}

// =====================================================
//  Festnehmen, Türklinke, Ende
// =====================================================
function startArrest() {
  const p = state.selected;
  if (!p || state.arrest || state.phase !== 'play' || !state.people.includes(p)) return;
  state.arrest = { p, t: 2.2 };
  p.frozen = true;
  SFX.radio();
}
function resolveArrest() {
  const p = state.arrest.p;
  state.arrest = null;
  if (p.isMurderer) { win(); return; }
  state.attempts--;
  updateAttempts();
  state.people = state.people.filter(o => o !== p);
  state.selected = null;
  SFX.wrong();
  if (state.attempts <= 0) { lose('attempts'); return; }
  const M = state.murderer;
  M.speedMul *= 1.15;
  state.finalAt = Math.max(state.t + 20, state.finalAt - 45);
  pushMsg(`✖ Person #${p.id} war unschuldig! Der Täter hat es mitbekommen und wird nervös. Noch ${state.attempts} ${state.attempts === 1 ? 'Versuch' : 'Versuche'}.`, 'bad');
}
function startRattle() {
  if (state.rattle) return;
  state.rattle = { t: 0, next: 0 };
}
function updateRattle(dt) {
  const R = state.rattle;
  if (!R) return;
  R.t += dt; R.next -= dt;
  if (R.next <= 0) { SFX.rattle(); R.next = rand(0.25, 0.45); }
  const busy = state.arrest && state.arrest.p.isMurderer;
  if (R.t >= 6 && !busy) triggerScare();
}
function triggerScare() {
  state.phase = 'scare';
  state.scareT = 0;
  state.rattle = null;
  scareCv.style.display = 'block';
  resizeScare();
  SFX.scream();
}
function endScare() {
  scareCv.style.display = 'none';
  lose('door');
}

function traitList(M) {
  const out = [];
  for (const k of CLUE_ATTRS) {
    const t = CLUE_TEXT[k][M.app[k]];
    if (t) out.push({ text: t[1], beh: false });
  }
  for (const b of M.beh) out.push({ text: BEH_TEXT[b][1], beh: true });
  return out;
}
function fillTraits(ul, M) {
  ul.innerHTML = '';
  for (const tr of traitList(M)) {
    const li = document.createElement('li');
    li.textContent = tr.text;
    if (tr.beh) li.className = 'beh';
    ul.appendChild(li);
  }
}
function win() {
  state.phase = 'over';
  state.rattle = null;
  const M = state.murderer;
  SFX.win();
  const used = 3 - state.attempts;
  el.winText.textContent = `Person #${M.id} war der Täter! Ihr habt ihn um ${clockStr()} geschnappt` +
    (used === 0 ? ' – ohne einen einzigen Fehler!' : ` – mit ${used} ${used === 1 ? 'Fehlversuch' : 'Fehlversuchen'}.`);
  drawPortrait(el.winCv.getContext('2d'), M, el.winCv.width, el.winCv.height);
  fillTraits(el.winTraits, M);
  state.people = state.people.filter(o => o !== M);
  state.selected = null;
  el.ovWin.classList.remove('hidden');
}
function lose(reason) {
  state.phase = 'over';
  state.rattle = null;
  const M = state.murderer;
  if (reason === 'door') {
    el.loseTitle.textContent = 'Die Tür ging auf …';
    el.loseText.textContent = `Person #${M.id} hat euer Büro erreicht. Die Schicht ist vorbei.`;
  } else {
    el.loseTitle.textContent = 'Mission gescheitert';
    el.loseText.textContent = 'Drei Mal die falsche Person! Die CIA zieht euch vom Fall ab – und der Täter verschwindet in der Nacht.';
  }
  drawPortrait(el.loseCv.getContext('2d'), M, el.loseCv.width, el.loseCv.height);
  fillTraits(el.loseTraits, M);
  el.ovLose.classList.remove('hidden');
}

// =====================================================
//  CIA-Funk & Akte
// =====================================================
function clockStr() {
  const s = 23 * 3600 + 40 * 60 + Math.floor(state.t);
  const hh = Math.floor(s / 3600) % 24, mm = Math.floor(s / 60) % 60, ss = s % 60;
  return [hh, mm, ss].map(n => String(n).padStart(2, '0')).join(':');
}
function pushMsg(text, kind = '') {
  const div = document.createElement('div');
  div.className = 'msg new ' + kind;
  div.innerHTML = `<span class="t">[${clockStr().slice(0, 5)}]</span>`;
  div.appendChild(document.createTextNode(text));
  el.ciaLog.prepend(div);
  SFX.radio();
}
function clueTexts(cl) {
  const M = state.murderer;
  return cl.kind === 'app' ? CLUE_TEXT[cl.key][M.app[cl.key]] : BEH_TEXT[cl.key];
}
function renderDossier() {
  el.dossier.innerHTML = '';
  state.clues.forEach((cl, i) => {
    const li = document.createElement('li');
    if (i < state.revealed) {
      li.className = 'known' + (cl.kind === 'beh' ? ' beh' : '');
      li.innerHTML = `<span class="cat">${cl.kind === 'beh' ? 'VERHALTEN' : 'KLEIDUNG'}</span>`;
      li.appendChild(document.createTextNode(clueTexts(cl)[1]));
    } else {
      li.textContent = '??? – Hinweis folgt';
    }
    el.dossier.appendChild(li);
  });
}
function updateMessages() {
  while (state.msgs.length && state.msgs[0].at <= state.t) {
    const m = state.msgs.shift();
    if (m.clue !== undefined) {
      state.revealed = m.clue + 1;
      const cl = state.clues[m.clue];
      pushMsg('NEUER HINWEIS: ' + clueTexts(cl)[0], 'clue');
      renderDossier();
    } else {
      pushMsg(m.text);
    }
  }
}
function updateAttempts() {
  el.attempts.textContent = '●'.repeat(state.attempts) + '○'.repeat(3 - state.attempts);
}

// =====================================================
//  Zeichnen: Menschen
// =====================================================
function drawPerson(c, p, x, y, s, eyesOut, opt) {
  const a = p.app;
  const u = s * HMUL[a.height];
  const facing = (opt && opt.facing) || p.facing || 'front';
  const front = facing !== 'back';
  const side = facing === 'left' ? -1 : facing === 'right' ? 1 : 0;
  const walk = p.moving ? Math.sin(p.phase) : 0;
  const lw1 = Math.max(1, u);

  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(0, 0, 17 * u, 4.5 * u, 0, 0, TAU); c.fill();

  let bob = p.moving ? Math.abs(Math.cos(p.phase)) * 2 * u : 0, tilt = 0;
  if (p.beh && p.beh.has('limp') && p.moving) {
    const sn = Math.sin(p.phase);
    bob = sn > 0 ? sn * 7 * u : 0; tilt = sn * 0.09;
  }
  if (p.twitch > 0) { c.translate(p.twitchDir * 4 * u, 0); tilt += p.twitchDir * 0.16; }
  c.translate(0, -bob); c.rotate(tilt);

  const legLen = 64 * u, torsoH = 50 * u, shW = 17 * u;
  const hipY = -legLen, shY = hipY - torsoH, headR = 12 * u, headY = shY - 5 * u - headR;
  const topC = TONE[a.topTone];

  // Rucksack hinter dem Körper (von vorne sieht man nur die Ränder)
  if (a.bag === 'backpack' && front) { c.fillStyle = '#474747'; c.fillRect(-shW - 4 * u, shY + 2 * u, 2 * shW + 8 * u, 30 * u); }

  // Beine
  const skirt = a.bottom === 'skirt';
  c.lineCap = 'round';
  for (const sg of [-1, 1]) {
    const sw = walk * sg * 7 * u;
    c.strokeStyle = skirt ? a.skin : PANTS[a.bottom];
    c.lineWidth = skirt ? 5 * u : 10 * u;
    c.beginPath(); c.moveTo(sg * 6 * u, hipY); c.lineTo(sg * 6 * u + sw, -4 * u); c.stroke();
    c.fillStyle = '#0e0e0e';
    c.beginPath(); c.ellipse(sg * 6 * u + sw + side * 3 * u, -2.5 * u, 6 * u, 3 * u, 0, 0, TAU); c.fill();
  }
  if (skirt) {
    c.fillStyle = PANTS.skirt;
    c.beginPath(); c.moveTo(-14 * u, hipY - 4 * u); c.lineTo(14 * u, hipY - 4 * u);
    c.lineTo(19 * u, hipY + 24 * u); c.lineTo(-19 * u, hipY + 24 * u); c.closePath(); c.fill();
  }

  // Oberkörper
  const coat = a.topKind === 'coat';
  const botY = coat ? hipY + 32 * u : hipY + 4 * u;
  const botW = coat ? shW + 3 * u : shW - 3 * u;
  const torso = () => {
    c.beginPath(); c.moveTo(-shW, shY + 3 * u);
    c.quadraticCurveTo(-shW, shY, -shW + 4 * u, shY); c.lineTo(shW - 4 * u, shY);
    c.quadraticCurveTo(shW, shY, shW, shY + 3 * u);
    c.lineTo(botW, botY); c.lineTo(-botW, botY); c.closePath();
  };
  torso(); c.fillStyle = topC; c.fill();
  if (a.topPattern !== 'plain') {
    c.save(); torso(); c.clip();
    c.strokeStyle = a.topTone === 'light' ? 'rgba(15,15,15,0.8)' : 'rgba(235,235,235,0.65)';
    c.lineWidth = Math.max(1, 2.4 * u);
    c.beginPath();
    for (let yy = shY + 4 * u; yy < botY; yy += 6.5 * u) { c.moveTo(-shW - 5 * u, yy); c.lineTo(shW + 5 * u, yy); }
    if (a.topPattern === 'checked') for (let xx = -shW + 2 * u; xx < shW + 4 * u; xx += 7 * u) { c.moveTo(xx, shY); c.lineTo(xx, botY); }
    c.stroke(); c.restore();
  }
  torso(); c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = lw1; c.stroke();
  if (coat && front) { c.beginPath(); c.moveTo(0, shY + 3 * u); c.lineTo(0, botY); c.strokeStyle = 'rgba(0,0,0,0.6)'; c.stroke(); }

  if (a.bag === 'backpack' && !front) {
    c.fillStyle = '#474747'; rr(c, -13 * u, shY + 4 * u, 26 * u, 30 * u, 4 * u); c.fill();
    c.strokeStyle = '#1b1b1b'; c.lineWidth = Math.max(1, 1.5 * u); c.stroke();
    c.beginPath(); c.moveTo(-9 * u, shY + 18 * u); c.lineTo(9 * u, shY + 18 * u); c.stroke();
  }
  if (a.bag === 'backpack' && front) {
    c.strokeStyle = '#151515'; c.lineWidth = 3 * u;
    c.beginPath(); c.moveTo(-9 * u, shY + u); c.lineTo(-10 * u, shY + 24 * u);
    c.moveTo(9 * u, shY + u); c.lineTo(10 * u, shY + 24 * u); c.stroke();
  }
  if (p.isStaff && front) { c.fillStyle = '#f4f4f4'; c.fillRect(-shW + 5 * u, shY + 8 * u, 9 * u, 6 * u); }

  // Arme
  let leftHand = null;
  for (const sg of [-1, 1]) {
    let ang = walk * sg * 0.35, len = 44 * u;
    if (p.mode === 'shop' && !front && sg === 1) { ang = Math.PI * 0.85 + Math.sin(state.time * 3 + p.id) * 0.15; len = 46 * u; }
    const sx = sg * (shW - 3 * u), sy = shY + 4 * u;
    const ex = sx + sg * 3 * u + Math.sin(ang) * len, ey = sy + Math.cos(ang) * len;
    c.strokeStyle = topC; c.lineWidth = 8 * u;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = lw1; c.stroke();
    c.fillStyle = a.skin; dot(c, ex, ey, 3.6 * u);
    if (sg === -1) leftHand = { x: ex, y: ey };
  }

  // Einkaufskorb in der linken Hand (Drahtkorb mit Henkel, Waren schauen heraus)
  if (p.bags > 0 && leftHand) {
    const bw = 22 * u, bh = 12 * u;
    const bx = leftHand.x - bw / 2, by = leftHand.y + 4 * u;
    // Waren im Korb (je mehr gekauft, desto mehr)
    const goods = [['#f0f0f0', -6, 9, 7], ['#8a8a8a', 1, 7, 10], ['#cfcfcf', 7, 6, 6]];
    for (let i = 0; i < Math.min(3, p.bags); i++) {
      const [col, gx, gw, gh] = goods[i];
      c.fillStyle = col; c.fillRect(leftHand.x + gx * u - gw * u / 2, by - gh * u + 3 * u, gw * u, gh * u);
    }
    // Henkel
    c.strokeStyle = '#1a1a1a'; c.lineWidth = Math.max(1, 1.4 * u);
    c.beginPath(); c.moveTo(bx + 3 * u, by); c.lineTo(leftHand.x, leftHand.y - u); c.lineTo(bx + bw - 3 * u, by); c.stroke();
    // Korb mit Gittermuster
    c.fillStyle = '#5a5a5a';
    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + bw, by); c.lineTo(bx + bw - 2 * u, by + bh); c.lineTo(bx + 2 * u, by + bh); c.closePath(); c.fill();
    c.strokeStyle = '#dcdcdc'; c.lineWidth = Math.max(0.7, 0.8 * u);
    c.beginPath();
    for (let gx = bx + 4 * u; gx < bx + bw - 2 * u; gx += 4 * u) { c.moveTo(gx, by); c.lineTo(gx, by + bh); }
    c.moveTo(bx + u, by + bh / 2); c.lineTo(bx + bw - u, by + bh / 2);
    c.stroke();
    c.strokeStyle = '#111'; c.lineWidth = Math.max(1, 1.2 * u);
    c.strokeRect(bx, by, bw, 1.5 * u);
  }

  // Umhängetasche
  if (a.bag === 'handbag') {
    c.strokeStyle = '#111'; c.lineWidth = Math.max(1, 1.8 * u);
    c.beginPath(); c.moveTo(-shW + 5 * u, shY + u); c.lineTo(shW + 4 * u, hipY - 6 * u); c.stroke();
    c.fillStyle = '#1d1d1d'; rr(c, shW - u, hipY - 11 * u, 13 * u, 11 * u, 2 * u); c.fill();
  }

  // Hals & Kopf
  c.fillStyle = a.skin; c.fillRect(-3.5 * u, shY - 6 * u, 7 * u, 7 * u);
  dot(c, 0, headY, headR);
  if (!front) {
    if (a.hairStyle !== 'bald') {
      c.fillStyle = a.hair; dot(c, 0, headY, headR + 0.6 * u);
      if (a.hairStyle === 'long') c.fillRect(-headR, headY, 2 * headR, 17 * u);
    }
  } else {
    if (a.hairStyle !== 'bald') {
      c.fillStyle = a.hair;
      c.beginPath(); c.arc(0, headY - u, headR + 0.8 * u, Math.PI * 1.02, Math.PI * 1.98); c.fill();
      if (a.hairStyle === 'long') { c.fillRect(-headR - u, headY - 2 * u, 4 * u, 18 * u); c.fillRect(headR - 3 * u, headY - 2 * u, 4 * u, 18 * u); }
    }
    const ex = side * 4 * u;
    if (a.glasses === 'sun') { c.fillStyle = '#050505'; rr(c, ex - 9 * u, headY - 4 * u, 18 * u, 5.5 * u, 2 * u); c.fill(); }
    else { c.fillStyle = '#111'; dot(c, ex - 4 * u, headY - u, 1.5 * u); dot(c, ex + 4 * u, headY - u, 1.5 * u); }
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(ex - 3 * u, headY + 5 * u, 6 * u, 1.3 * u);
    if ((p.mode === 'stare' || p.staring) && eyesOut) {
      const m = c.getTransform();
      const k = Math.hypot(m.a, m.b);
      for (const dx of [-4, 4]) {
        const pt = m.transformPoint(new DOMPoint(ex + dx * u, headY - u));
        eyesOut.push({ x: pt.x, y: pt.y, r: Math.max(1.1, 2.1 * u * k) });
      }
    }
  }

  // Kopfbedeckung
  if (a.hat === 'cap') {
    c.fillStyle = '#3b3b3b';
    c.beginPath(); c.arc(0, headY - 2 * u, headR + 0.8 * u, Math.PI, TAU); c.fill();
    if (front) { c.beginPath(); c.ellipse(side * 7 * u, headY - 2.5 * u, 12 * u, 3.2 * u, 0, 0, TAU); c.fill(); }
  } else if (a.hat === 'beanie') {
    c.fillStyle = '#7a7a7a';
    c.beginPath(); c.ellipse(0, headY - 4 * u, headR + 1.2 * u, headR * 1.05, 0, Math.PI, TAU); c.fill();
    c.fillStyle = '#5a5a5a'; c.fillRect(-headR - 1.2 * u, headY - 6 * u, 2 * headR + 2.4 * u, 5 * u);
    c.fillStyle = '#9a9a9a'; dot(c, 0, headY - 4 * u - headR * 1.05, 3 * u);
  } else if (a.hat === 'fedora') {
    c.fillStyle = '#1b1b1b';
    c.beginPath(); c.ellipse(0, headY - 7 * u, 21 * u, 4.2 * u, 0, 0, TAU); c.fill();
    rr(c, -10 * u, headY - 22 * u, 20 * u, 16 * u, 3 * u); c.fill();
    c.fillStyle = '#4e4e4e'; c.fillRect(-10 * u, headY - 11 * u, 20 * u, 3 * u);
  }
  c.restore();
  const top = a.hat === 'fedora' ? 156 : 150;
  return { x: x - 23 * u, y: y - top * u, w: 46 * u, h: (top + 4) * u };
}

function drawMannequin(c, m, s) {
  c.save(); c.translate(m.x, m.y);
  const u = s;
  // rundes Podest
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 0, 26 * u, 6 * u, 0, 0, TAU); c.fill();
  c.fillStyle = '#2a2a2a'; c.fillRect(-24 * u, -12 * u, 48 * u, 12 * u);
  c.beginPath(); c.ellipse(0, 0, 24 * u, 5 * u, 0, 0, TAU); c.fill();
  c.fillStyle = '#6a6a6a'; c.beginPath(); c.ellipse(0, -12 * u, 24 * u, 5 * u, 0, 0, TAU); c.fill();
  c.fillStyle = '#d0d0d0'; c.font = `bold ${Math.max(6, 8 * u)}px Arial`; c.textAlign = 'center';
  c.fillText('NEU', 0, -3 * u);
  c.translate(0, -12 * u);
  // Haltestange zwischen den Beinen
  c.fillStyle = '#444'; c.fillRect(-1.5 * u, -64 * u, 3 * u, 64 * u);
  const pale = '#dcdcdc';
  c.strokeStyle = pale; c.lineCap = 'round'; c.lineWidth = 8 * u;
  c.beginPath(); c.moveTo(-5 * u, -64 * u); c.lineTo(-5 * u, -6 * u); c.moveTo(5 * u, -64 * u); c.lineTo(5 * u, -6 * u); c.stroke();
  c.fillStyle = pale;
  c.beginPath(); c.moveTo(-15 * u, -114 * u); c.lineTo(15 * u, -114 * u); c.lineTo(10 * u, -62 * u); c.lineTo(-10 * u, -62 * u); c.closePath(); c.fill();
  c.lineWidth = 6 * u;
  c.beginPath(); c.moveTo(-15 * u, -110 * u); c.lineTo(-18 * u, -70 * u); c.moveTo(15 * u, -110 * u); c.lineTo(18 * u, -70 * u); c.stroke();
  c.fillRect(-3 * u, -121 * u, 6 * u, 8 * u);
  // glatter, eiförmiger Kopf ohne Gesicht
  c.beginPath(); c.ellipse(0, -132 * u, 9 * u, 12.5 * u, 0, 0, TAU); c.fill();
  // Gelenke als Puppen-Fugen
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = Math.max(1, u);
  c.beginPath();
  c.moveTo(-14 * u, -90 * u); c.lineTo(14 * u, -90 * u);
  c.moveTo(-9 * u, -36 * u); c.lineTo(-1 * u, -36 * u); c.moveTo(1 * u, -36 * u); c.lineTo(9 * u, -36 * u);
  c.stroke();
  // Preisschild am Arm
  const sx = m.facing === 'front' ? 18 : -18;
  c.strokeStyle = '#222'; c.beginPath(); c.moveTo(sx * u, -74 * u); c.lineTo(sx * u, -66 * u); c.stroke();
  c.fillStyle = '#f4f4f4'; c.fillRect(sx * u - 7 * u, -66 * u, 14 * u, 9 * u);
  c.fillStyle = '#111'; c.font = `bold ${Math.max(5, 5.5 * u)}px Arial`; c.textAlign = 'center';
  c.fillText('29,99', sx * u, -59.5 * u);
  c.restore();
}
function mannequinBox(m) {
  const s = scaleAt(m.y);
  return { x: m.x - 26 * s, y: m.y - 158 * s, w: 52 * s, h: 160 * s };
}

// =====================================================
//  Zeichnen: Räume
// =====================================================
function sign(c, text, x) {
  c.font = 'bold 22px Arial'; c.textAlign = 'center';
  c.fillStyle = '#1f1f1f'; c.fillRect(x - text.length * 8.5 - 14, 46, text.length * 17 + 28, 30);
  c.fillStyle = '#dedede'; c.fillText(text, x, 69);
}
function shelves(c, ys) {
  for (const y of ys) { c.fillStyle = '#2a2a2a'; c.fillRect(140, y, 680, 6); c.fillStyle = '#1b1b1b'; c.fillRect(140, y + 6, 680, 3); }
}
function drawRoomShell(c, r) {
  poly(c, [0, 0, W, 0, 840, 40, 120, 40], '#1d1d1d');
  c.fillStyle = '#585858'; c.fillRect(120, 40, 720, 195);
  poly(c, [0, 0, 120, 40, 120, 235, 0, 540], '#3c3c3c');
  poly(c, [W, 0, 840, 40, 840, 235, W, 540], '#383838');
  poly(c, [120, 235, 840, 235, W, 540, 0, 540], '#464646');
  c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.beginPath();
  for (let i = 0; i <= 12; i++) { c.moveTo(120 + i * 60, 235); c.lineTo(i * 80, 540); }
  let yy = 235, step = 8;
  while (yy < 540) { yy += step; step *= 1.28; const xl = wallX(yy); c.moveTo(xl, yy); c.lineTo(W - xl, yy); }
  c.stroke();
  c.fillStyle = '#2c2c2c'; c.fillRect(120, 228, 720, 7);
  for (const lx of [260, 480, 700]) {
    c.fillStyle = r.light > 0.5 ? '#f4f4f4' : '#5a5a5a'; c.fillRect(lx - 55, 14, 110, 8);
  }
}
function drawSideDoor(c, side, label) {
  const y1 = 290, y2 = 372;
  const h1 = 118 * scaleAt(y1), h2 = 118 * scaleAt(y2);
  let x1 = wallX(y1), x2 = wallX(y2);
  if (side === 'R') { x1 = W - x1; x2 = W - x2; }
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x2, y2 - h2); c.lineTo(x1, y1 - h1); c.closePath();
  c.fillStyle = '#0c0c0c'; c.fill();
  c.strokeStyle = '#6a6a6a'; c.lineWidth = 4; c.stroke();
  const sx = (x1 + x2) / 2 + (side === 'L' ? 6 : -6), sy = Math.min(y1 - h1, y2 - h2) - 22;
  c.fillStyle = '#cfcfcf'; c.fillRect(sx - 48, sy - 10, 96, 19);
  c.fillStyle = '#111'; c.font = 'bold 11px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(side === 'L' ? '◄ ' + label.toUpperCase() : label.toUpperCase() + ' ►', sx, sy);
  c.textBaseline = 'alphabetic';
}
function drawTeddy(c, x, y, k) {
  c.fillStyle = '#8b8b8b';
  dot(c, x, y - 12 * k * 1.6, 11 * k * 1.6);
  dot(c, x, y - 32 * k * 1.6, 8 * k * 1.6);
  dot(c, x - 7 * k * 1.6, y - 39 * k * 1.6, 3.5 * k * 1.6); dot(c, x + 7 * k * 1.6, y - 39 * k * 1.6, 3.5 * k * 1.6);
  c.fillStyle = '#111'; dot(c, x - 3 * k, y - 33 * k * 1.6, 1.4); dot(c, x + 3 * k, y - 33 * k * 1.6, 1.4);
}
function drawClown(c, x, y, tilt) {
  c.fillStyle = '#d8d8d8';
  c.beginPath(); c.moveTo(x - 16, y); c.lineTo(x + 16, y); c.lineTo(x, y - 28); c.closePath(); c.fill();
  c.fillStyle = '#555'; dot(c, x - 4, y - 8, 2.5); dot(c, x + 5, y - 14, 2.5);
  c.save(); c.translate(x, y - 36); c.rotate(tilt);
  c.fillStyle = '#9a9a9a'; dot(c, -11, 0, 6); dot(c, 11, 0, 6);
  c.fillStyle = '#efefef'; dot(c, 0, 0, 11);
  c.fillStyle = '#111'; c.fillRect(-6, -4, 4, 2); c.fillRect(2, -4, 4, 2);
  c.fillStyle = '#444'; dot(c, 0, 1, 2.6);
  c.strokeStyle = '#222'; c.lineWidth = 2; c.beginPath(); c.arc(0, 2, 7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.fillStyle = '#666'; c.beginPath(); c.moveTo(-8, -8); c.lineTo(8, -8); c.lineTo(0, -26); c.closePath(); c.fill();
  c.restore();
}
function backCandy(c) {
  sign(c, 'SÜSSIGKEITEN', 480);
  shelves(c, [118, 168, 218]);
  const tones = ['#bdbdbd', '#8a8a8a', '#e0e0e0', '#6c6c6c'];
  for (const y of [118, 168, 218]) {
    for (let x = 156, i = 0; x < 810; x += 30, i++) {
      c.fillStyle = tones[(i + y) % 4]; dot(c, x, y - 11, 10);
      c.fillStyle = '#333'; c.fillRect(x - 7, y - 24, 14, 4);
    }
  }
}
function backToys(c, r) {
  sign(c, 'SPIELZEUG', 480);
  shelves(c, [118, 168, 218]);
  const tones = ['#9a9a9a', '#6e6e6e', '#c4c4c4', '#555'];
  for (const y of [118, 168, 218]) {
    for (let x = 150, i = 0; x < 800; i++) {
      if (y === 118 && x > 740) break;
      if ((i + y) % 5 === 0) { drawTeddy(c, x + 12, y, 0.6); x += 30; continue; }
      const w = [28, 22, 34, 26][i % 4], h = [30, 22, 36, 26][(i + y) % 4];
      c.fillStyle = tones[(i * 3 + y) % 4]; c.fillRect(x, y - h, w, h);
      c.strokeStyle = '#222'; c.lineWidth = 1; c.strokeRect(x, y - h, w, h);
      x += w + 6;
    }
  }
  drawClown(c, 785, 118, r.clownTilt);
}
function backClothes(c) {
  sign(c, 'KLEIDUNG', 480);
  const tones = ['#cfcfcf', '#3a3a3a', '#8d8d8d', '#5f5f5f'];
  for (const ry of [100, 168]) {
    c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.moveTo(150, ry); c.lineTo(810, ry); c.stroke();
    for (let x = 165, i = 0; x < 800; x += 26, i++) {
      c.fillStyle = tones[(i + ry) % 4];
      c.beginPath(); c.moveTo(x - 10, ry + 6); c.lineTo(x + 10, ry + 6); c.lineTo(x + 12, ry + 48); c.lineTo(x - 12, ry + 48); c.closePath(); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, ry); c.lineTo(x, ry + 6); c.stroke();
    }
  }
}
function drawEye(c, x, y, w, h) {
  c.fillStyle = '#cfcfcf'; c.fillRect(x, y, w, h);
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.4, h * 0.3, 0, 0, TAU); c.fill();
  c.fillStyle = '#111'; dot(c, x + w / 2 + Math.sin(state.time * 2) * 6, y + h / 2, h * 0.22);
}
function backTech(c, r) {
  sign(c, 'ELEKTRONIK', 400);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 150 + col * 130, y = 92 + row * 70;
      c.fillStyle = '#0d0d0d'; c.fillRect(x - 4, y - 4, 118, 64);
      if (r.eyeT > 0) drawEye(c, x, y, 110, 56);
      else {
        c.drawImage(noiseFrames[(state.frame + col + row * 4) % noiseFrames.length], (col * 40) % 200, (row * 50) % 100, 40, 30, x, y, 110, 56);
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x, y, 110, 56);
      }
    }
  }
  c.fillStyle = '#1a1a1a'; c.fillRect(700, 128, 72, 107);
  c.strokeStyle = '#777'; c.lineWidth = 3; c.strokeRect(700, 128, 72, 107);
  c.fillStyle = '#bbb'; c.fillRect(760, 182, 6, 4);
  c.fillStyle = '#ddd'; c.fillRect(690, 106, 92, 16);
  c.fillStyle = '#111'; c.font = 'bold 11px Arial'; c.textAlign = 'center'; c.fillText('NUR PERSONAL', 736, 118);
}
function drawRoomBack(c, r) {
  drawRoomShell(c, r);
  if (r.id === 0) backCandy(c);
  else if (r.id === 1) backToys(c, r);
  else if (r.id === 2) backClothes(c);
  else backTech(c, r);
  drawSideDoor(c, 'L', ROOM_DEFS[(r.id + 3) % 4].short);
  drawSideDoor(c, 'R', ROOM_DEFS[(r.id + 1) % 4].short);
}

// --- Bodenobjekte (werden mit den Menschen nach Tiefe sortiert) ---
function drawBin(c, x, y) {
  const s = scaleAt(y), w = 120 * s, h = 42 * s;
  c.fillStyle = '#2d2d2d'; c.fillRect(x - w / 2, y - h, w, h);
  c.fillStyle = '#5e5e5e'; c.fillRect(x - w / 2, y - h - 4 * s, w, 5 * s);
  for (let i = 0; i < 16; i++) {
    const cx = x - w / 2 + 10 * s + ((i * 37) % 100) / 100 * (w - 20 * s);
    const cy = y - h - 6 * s - ((i * 53) % 10) * 0.7 * s;
    c.fillStyle = i % 2 ? '#d2d2d2' : '#8f8f8f'; dot(c, cx, cy, 5 * s);
  }
}
function drawLolly(c, x, y) {
  const s = scaleAt(y);
  c.fillStyle = '#cfcfcf'; c.fillRect(x - 2 * s, y - 115 * s, 4 * s, 115 * s);
  c.fillStyle = '#e6e6e6'; dot(c, x, y - 140 * s, 30 * s);
  c.strokeStyle = '#555'; c.lineWidth = 4 * s; c.beginPath();
  for (let a = 0; a < 5 * Math.PI; a += 0.2) { const rr2 = a * 1.8 * s; c.lineTo(x + Math.cos(a) * rr2, y - 140 * s + Math.sin(a) * rr2); }
  c.stroke();
}
function drawToyTable(c, x, y) {
  const s = scaleAt(y), w = 150 * s, h = 40 * s;
  c.fillStyle = '#2a2a2a'; c.fillRect(x - w / 2 + 6 * s, y - h, 6 * s, h); c.fillRect(x + w / 2 - 12 * s, y - h, 6 * s, h);
  c.fillStyle = '#6a6a6a'; c.fillRect(x - w / 2, y - h - 6 * s, w, 7 * s);
  const tones = ['#ddd', '#888', '#555', '#aaa'];
  for (let i = 0; i < 5; i++) { c.fillStyle = tones[i % 4]; c.fillRect(x - w / 2 + 12 * s + i * 24 * s, y - h - 20 * s, 16 * s, 14 * s); }
  // Springteufel-Kiste
  c.fillStyle = '#444'; c.fillRect(x + 30 * s, y - h - 30 * s, 22 * s, 24 * s);
}
function drawHorse(c, x, y, r) {
  const s = scaleAt(y);
  c.save(); c.translate(x, y); c.rotate(Math.sin(state.time * 2.4) * r.horseAmp);
  c.strokeStyle = '#3a3a3a'; c.lineWidth = 5 * s;
  c.beginPath(); c.arc(0, -60 * s, 60 * s, 0.3 * Math.PI, 0.7 * Math.PI); c.stroke();
  c.strokeStyle = '#555'; c.lineWidth = 4 * s;
  c.beginPath(); c.moveTo(-25 * s, -8 * s); c.lineTo(-18 * s, -40 * s); c.moveTo(25 * s, -8 * s); c.lineTo(18 * s, -40 * s); c.stroke();
  c.fillStyle = '#9a9a9a'; c.beginPath(); c.ellipse(0, -48 * s, 30 * s, 12 * s, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(18 * s, -55 * s); c.lineTo(32 * s, -85 * s); c.lineTo(46 * s, -80 * s); c.lineTo(30 * s, -50 * s); c.closePath(); c.fill();
  c.fillStyle = '#111'; dot(c, 38 * s, -80 * s, 2 * s);
  c.restore();
}
function drawRoundRack(c, x, y) {
  const s = scaleAt(y);
  c.fillStyle = '#333'; c.fillRect(x - 2 * s, y - 85 * s, 4 * s, 85 * s);
  const tones = ['#cfcfcf', '#3a3a3a', '#8d8d8d', '#5f5f5f'];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU;
    const gx = x + Math.cos(a) * 42 * s, gy = y - 80 * s + Math.sin(a) * 10 * s;
    c.fillStyle = tones[i % 4];
    c.fillRect(gx - 7 * s, gy, 14 * s, 46 * s);
  }
  c.strokeStyle = '#222'; c.lineWidth = 2 * s;
  c.beginPath(); c.ellipse(x, y - 80 * s, 44 * s, 11 * s, 0, 0, TAU); c.stroke();
}
function drawTechTable(c, x, y) {
  const s = scaleAt(y), w = 160 * s, h = 42 * s;
  c.fillStyle = '#222'; c.fillRect(x - w / 2, y - h, w, h);
  c.fillStyle = '#5a5a5a'; c.fillRect(x - w / 2, y - h - 5 * s, w, 6 * s);
  for (const dx of [-45, 0, 45]) {
    c.fillStyle = '#111'; c.fillRect(x + dx * s - 16 * s, y - h - 30 * s, 32 * s, 24 * s);
    c.fillStyle = '#bdbdbd'; c.fillRect(x + dx * s - 13 * s, y - h - 27 * s, 26 * s, 18 * s);
  }
}
const PROPS = [
  [{ y: 392, draw: c => drawBin(c, 330, 392) }, { y: 392, draw: c => drawBin(c, 630, 392) }, { y: 512, draw: c => drawLolly(c, 885, 512) }],
  [{ y: 400, draw: c => drawToyTable(c, 480, 400) }, { y: 470, draw: (c, r) => drawHorse(c, 175, 470, r) }],
  [{ y: 380, draw: c => drawRoundRack(c, 300, 380) }, { y: 380, draw: c => drawRoundRack(c, 660, 380) }],
  [{ y: 395, draw: c => drawTechTable(c, 330, 395) }, { y: 395, draw: c => drawTechTable(c, 630, 395) }],
  [],
];

function hallWallDoor(c, side, z1, z2, label) {
  const s1 = hallSc(z1), s2 = hallSc(z2);
  const x1 = hallX(s1, side), x2 = hallX(s2, side);
  c.beginPath(); c.moveTo(x1, hallY(s1, 0)); c.lineTo(x2, hallY(s2, 0)); c.lineTo(x2, hallY(s2, 0.72)); c.lineTo(x1, hallY(s1, 0.72)); c.closePath();
  c.fillStyle = '#191919'; c.fill(); c.strokeStyle = '#777'; c.lineWidth = 2; c.stroke();
  const sm = (s1 + s2) / 2;
  c.fillStyle = '#cfcfcf'; c.font = `bold ${Math.max(7, Math.round(26 * sm))}px Arial`; c.textAlign = 'center';
  c.fillText(label, (x1 + x2) / 2, hallY(sm, 0.82));
}
function drawHall(c, r) {
  const s0 = hallSc(0);
  const fx1 = hallX(s0, -1), fx2 = hallX(s0, 1), fy1 = hallY(s0, 1), fy2 = hallY(s0, 0);
  poly(c, [0, 0, W, 0, fx2, fy1, fx1, fy1], '#1b1b1b');
  poly(c, [0, 0, fx1, fy1, fx1, fy2, 0, H], '#474747');
  poly(c, [W, 0, fx2, fy1, fx2, fy2, W, H], '#404040');
  poly(c, [fx1, fy2, fx2, fy2, W, H, 0, H], '#353535');
  c.fillStyle = '#575757'; c.fillRect(fx1, fy1, fx2 - fx1, fy2 - fy1);
  // Tür hinten (zur Elektronik)
  const dw = (fx2 - fx1) * 0.42, dh = (fy2 - fy1) * 0.74;
  c.fillStyle = '#151515'; c.fillRect(480 - dw / 2, fy2 - dh, dw, dh);
  c.fillStyle = '#8f8f8f'; c.fillRect(480 - dw * 0.2, fy2 - dh * 0.88, dw * 0.4, dh * 0.18);
  c.fillStyle = '#dcdcdc'; c.fillRect(480 - 24, fy1 + 3, 48, 9);
  c.fillStyle = '#111'; c.font = 'bold 7px Arial'; c.textAlign = 'center'; c.fillText('ELEKTRONIK', 480, fy1 + 10);
  // Bodenlinien
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.beginPath();
  for (let z = 0.1; z < 1; z += 0.1) { const s = hallSc(z), y = hallY(s, 0); c.moveTo(hallX(s, -1), y); c.lineTo(hallX(s, 1), y); }
  for (const k of [-0.33, 0.33]) { c.moveTo(480 + k * 480 * s0, fy2); c.lineTo(480 + k * 480, H); }
  c.stroke();
  // Handlauf
  c.strokeStyle = '#262626'; c.lineWidth = 3; c.beginPath();
  c.moveTo(fx1, hallY(s0, 0.35)); c.lineTo(0, hallY(1, 0.35));
  c.moveTo(fx2, hallY(s0, 0.35)); c.lineTo(W, hallY(1, 0.35)); c.stroke();
  hallWallDoor(c, -1, 0.36, 0.46, 'LAGER');
  hallWallDoor(c, 1, 0.6, 0.68, 'TECHNIK');
  // Feuerlöscher
  const sf = hallSc(0.3);
  c.fillStyle = '#6a6a6a'; c.fillRect(hallX(sf, 1) - 10 * sf, hallY(sf, 0.3), 8 * sf * 3, 26 * sf * 3);
  // Lampen
  for (const z of [0.18, 0.48, 0.78]) {
    const s = hallSc(z), y = hallY(s, 1) + 3 * s;
    c.fillStyle = r.light > 0.5 ? '#efefef' : '#555'; c.fillRect(480 - 70 * s, y, 140 * s, 10 * s);
  }
}

// =====================================================
//  Kamera-Rendering
// =====================================================
function drawStatic(c, id, isMain) {
  c.drawImage(noiseFrames[state.frame % noiseFrames.length], 0, 0, W, H);
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, W, H);
  const d = state.camDown[id];
  c.fillStyle = '#fff'; c.textAlign = 'center';
  c.font = `bold ${isMain ? 46 : 80}px "Courier New", monospace`;
  c.fillText(d.reboot > 0 ? 'NEUSTART … ' + Math.ceil(d.reboot) : 'KEIN SIGNAL', W / 2, H / 2 + 15);
  if (isMain) {
    c.font = 'bold 20px "Courier New", monospace'; c.textAlign = 'left';
    c.fillText(`CAM 0${id + 1}  ${ROOM_DEFS[id].name}`, 22, 36);
  }
}
function brackets(c, b, label, strong) {
  const { x, y, w, h } = b, L = Math.min(16, w * 0.3);
  c.strokeStyle = strong ? '#ffffff' : 'rgba(255,255,255,0.6)';
  c.lineWidth = strong ? 3 : 2;
  c.beginPath();
  c.moveTo(x, y + L); c.lineTo(x, y); c.lineTo(x + L, y);
  c.moveTo(x + w - L, y); c.lineTo(x + w, y); c.lineTo(x + w, y + L);
  c.moveTo(x + w, y + h - L); c.lineTo(x + w, y + h); c.lineTo(x + w - L, y + h);
  c.moveTo(x + L, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h - L);
  c.stroke();
  c.font = 'bold 15px "Courier New", monospace'; c.fillStyle = c.strokeStyle; c.textAlign = 'left';
  c.fillText(label, x, y - 7);
}
function renderCam(c, id, isMain) {
  if (state.camDown[id]) { drawStatic(c, id, isMain); return; }
  const r = state.rooms[id];
  const eyes = [];
  c.save();
  if (state.rattle && id === 4) c.translate(rand(-5, 5), rand(-4, 4));
  if (id === 4) drawHall(c, r); else drawRoomBack(c, r);

  const items = [];
  for (const pr of PROPS[id]) items.push({ y: pr.y, fn: () => pr.draw(c, r) });
  if (id === 2) for (const m of r.mannequins) items.push({ y: m.y, fn: () => drawMannequin(c, m, scaleAt(m.y)) });
  for (const p of state.people) {
    if (p.room !== id || p.mode === 'transit') continue;
    if (id === 4) {
      const hp = hallPos(p.z, p.lx);
      items.push({ y: hp.y, fn: () => { const bb = drawPerson(c, p, hp.x, hp.y, hp.scale, eyes); if (isMain) p.hit = bb; } });
    } else {
      items.push({ y: p.y + 0.5, fn: () => { const bb = drawPerson(c, p, p.x, p.y, scaleAt(p.y), eyes); if (isMain) p.hit = bb; } });
    }
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.fn();

  // Dunkelheit (flackerndes Licht)
  c.fillStyle = `rgba(0,0,0,${0.08 + (1 - r.light) * 0.88})`;
  c.fillRect(-20, -20, W + 40, H + 40);
  c.restore();

  // leuchtende Augen sieht man auch im Dunkeln
  if (eyes.length) {
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    for (const e of eyes) {
      c.fillStyle = 'rgba(255,255,255,0.22)'; dot(c, e.x, e.y, e.r * 3);
      c.fillStyle = '#ffffff'; dot(c, e.x, e.y, e.r);
    }
    c.restore();
  }

  if (isMain) {
    const sel = state.selected;
    if (state.hover && state.hover !== sel && state.hover.room === id && state.hover.hit) brackets(c, state.hover.hit, '#' + state.hover.id, false);
    if (sel && sel.room === id && sel.mode !== 'transit' && sel.hit) brackets(c, sel.hit, 'ZIEL #' + sel.id, true);
  }

  // Kamera-Effekte
  const fx = fxFor(c);
  c.globalAlpha = isMain ? 0.1 : 0.14;
  c.drawImage(noiseFrames[(state.frame + id) % noiseFrames.length], 0, 0, W, H);
  c.globalAlpha = 1;
  c.fillStyle = fx.scan; c.fillRect(0, 0, W, H);
  c.fillStyle = fx.vig; c.fillRect(0, 0, W, H);

  if (isMain) {
    c.font = 'bold 20px "Courier New", monospace'; c.fillStyle = '#f2f2f2'; c.textAlign = 'left';
    c.shadowColor = '#000'; c.shadowBlur = 4;
    c.fillText(`CAM 0${id + 1}  ${ROOM_DEFS[id].name}`, 22, 36);
    if (Math.floor(state.time * 1.5) % 2 === 0) dot(c, W - 96, 29, 7);
    c.fillText('REC', W - 82, 36);
    c.fillText('06.12.2026', 22, H - 22);
    c.textAlign = 'right'; c.fillText(clockStr(), W - 22, H - 22);
    c.shadowBlur = 0;
  }
}

function renderMain() {
  for (const p of state.people) p.hit = null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderCam(ctx, state.view, true);

  // Bildstörung: verschobener Streifen
  if (!state.tear && Math.random() < 0.006) state.tear = { t: rand(0.08, 0.25), y: rand(0, H - 60), h: rand(10, 60), dx: rand(-30, 30) };
  if (state.tear) {
    const T = state.tear;
    ctx.drawImage(camCv, 0, T.y, W, T.h, T.dx, T.y, W, T.h);
  }
  if (state.switchFx > 0) {
    ctx.globalAlpha = Math.min(1, state.switchFx * 4);
    ctx.drawImage(noiseFrames[state.frame % noiseFrames.length], 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (state.arrest) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, H / 2 - 50, W, 100);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 30px "Courier New", monospace';
    const dots = '.'.repeat(1 + Math.floor(state.time * 3) % 3);
    ctx.fillText(`SICHERHEITSDIENST GREIFT ZU${dots}`, W / 2, H / 2 - 5);
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText(`Ziel: Person #${state.arrest.p.id}`, W / 2, H / 2 + 28);
  }
  if (state.toast) {
    ctx.globalAlpha = Math.min(1, state.toast.t * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(W / 2 - 260, H - 100, 520, 44);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 22px "Courier New", monospace';
    ctx.fillText(state.toast.text, W / 2, H - 71);
    ctx.globalAlpha = 1;
  }
  if (state.rattle && Math.floor(state.time * 4) % 2 === 0) {
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 40px "Courier New", monospace';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
    ctx.fillText('!!! DIE BÜROTÜR !!!', W / 2, 90);
    ctx.shadowBlur = 0;
  }
}
function renderThumbs() {
  for (let i = 0; i < 5; i++) {
    const c = thumbCtxs[i];
    c.setTransform(0.25, 0, 0, 0.25, 0, 0);
    renderCam(c, i, false);
  }
}
function drawPortrait(c, p, w, h) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#1b1b1b'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#262626'; c.fillRect(0, h - 22, w, 22);
  const proxy = { app: p.app, beh: new Set(), moving: false, twitch: 0, mode: '', phase: 0, isStaff: p.isStaff, id: p.id, bags: p.bags };
  const s = (h - 20) / (175 * HMUL.tall);
  drawPerson(c, proxy, w * 0.28, h - 12, s, null, { facing: 'front' });
  drawPerson(c, proxy, w * 0.72, h - 12, s, null, { facing: 'back' });
  c.fillStyle = '#888'; c.font = 'bold 11px "Courier New", monospace'; c.textAlign = 'center';
  c.fillText('VORNE', w * 0.28, 14); c.fillText('HINTEN', w * 0.72, 14);
}
function renderZoom() {
  const p = state.selected;
  const w = zoomCv.width, h = zoomCv.height;
  if (!p || !state.people.includes(p)) {
    zctx.setTransform(1, 0, 0, 1, 0, 0);
    zctx.drawImage(noiseFrames[state.frame % noiseFrames.length], 0, 0, w, h);
    zctx.fillStyle = 'rgba(0,0,0,0.6)'; zctx.fillRect(0, 0, w, h);
    zctx.fillStyle = '#ccc'; zctx.font = 'bold 16px "Courier New", monospace'; zctx.textAlign = 'center';
    zctx.fillText('KEIN ZIEL', w / 2, h / 2 + 5);
    return;
  }
  drawPortrait(zctx, p, w, h);
  zctx.globalAlpha = 0.08;
  zctx.drawImage(noiseFrames[state.frame % noiseFrames.length], 0, 0, w, h);
  zctx.globalAlpha = 1;
}

// --- Schreckmoment ---
function resizeScare() { scareCv.width = window.innerWidth; scareCv.height = window.innerHeight; }
function drawScare() {
  const w = scareCv.width, h = scareCv.height, t = state.scareT;
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, w, h);
  const open = Math.min(1, t / 0.45);
  const cx = w / 2, dw = Math.min(w * 0.6, h * 0.55), dh = h * 0.92, top = h * 0.04;
  // Licht aus dem Flur
  sctx.fillStyle = '#3a3a3a'; sctx.fillRect(cx - dw / 2, top, dw, dh);
  // Gestalt
  const grow = 0.55 + Math.pow(t, 1.6) * 0.9;
  sctx.save(); sctx.translate(cx + rand(-4, 4), top + dh); sctx.scale(grow, grow);
  sctx.fillStyle = '#050505';
  sctx.beginPath(); sctx.ellipse(0, -dh * 0.62, dh * 0.11, dh * 0.14, 0, 0, TAU); sctx.fill();
  sctx.beginPath(); sctx.moveTo(-dh * 0.3, 0); sctx.quadraticCurveTo(-dh * 0.28, -dh * 0.45, 0, -dh * 0.47);
  sctx.quadraticCurveTo(dh * 0.28, -dh * 0.45, dh * 0.3, 0); sctx.closePath(); sctx.fill();
  for (const ex of [-1, 1]) {
    sctx.fillStyle = 'rgba(255,255,255,0.25)'; dot(sctx, ex * dh * 0.04, -dh * 0.63, dh * 0.03);
    sctx.fillStyle = '#fff'; dot(sctx, ex * dh * 0.04, -dh * 0.63, dh * 0.011);
  }
  sctx.restore();
  // Türflügel, die aufschwingen
  sctx.fillStyle = '#1a1a1a';
  const leaf = dw / 2 * (1 - open);
  sctx.fillRect(cx - dw / 2, top, leaf, dh);
  sctx.fillRect(cx + dw / 2 - leaf, top, leaf, dh);
  sctx.strokeStyle = '#555'; sctx.lineWidth = 8; sctx.strokeRect(cx - dw / 2, top, dw, dh);
  // Rauschen + Blitz
  sctx.globalAlpha = 0.25;
  sctx.drawImage(noiseFrames[state.frame % noiseFrames.length], 0, 0, w, h);
  sctx.globalAlpha = 1;
  if (t > 1.2) { sctx.fillStyle = `rgba(255,255,255,${Math.min(1, (t - 1.2) * 2)})`; sctx.fillRect(0, 0, w, h); }
}

// =====================================================
//  DOM-Anzeigen
// =====================================================
let lastDoor = '';
function updateDom() {
  el.clock.textContent = clockStr();
  thumbBtns.forEach((b, i) => {
    b.classList.toggle('active', i === state.view);
    b.classList.toggle('down', !!state.camDown[i]);
  });
  const inHall = state.people.filter(p => p.room === 4 && p.mode !== 'transit');
  thumbBtns[4].classList.toggle('motion', inHall.length > 0);
  const M = state.murderer;
  const approaching = state.phase === 'play' && M && M.room === 4 && M.goal && M.goal.purpose === 'final';
  thumbBtns[4].classList.toggle('alert', !!approaching && state.view !== 4);

  let door = 'ok';
  if (state.rattle) door = 'danger';
  else if (inHall.some(p => p.z > 0.5)) door = 'warn';
  if (door !== lastDoor) {
    lastDoor = door;
    el.doorPanel.classList.toggle('warn', door === 'warn');
    el.doorPanel.classList.toggle('danger', door === 'danger');
    el.door.textContent = door === 'danger' ? 'DIE KLINKE BEWEGT SICH!' : door === 'warn' ? 'Schritte vor der Tür …' : 'Verschlossen';
  }
  el.monitor.classList.toggle('shake', !!state.rattle);

  const sel = state.selected;
  if (sel && state.people.includes(sel)) {
    const where = sel.mode === 'transit' ? 'unterwegs' : 'CAM 0' + (sel.room + 1);
    el.target.innerHTML = `<b>Person #${sel.id}</b> · ${where}${sel.isStaff ? ' · Mitarbeiter' : ''}`;
  } else {
    el.target.textContent = 'Klicke im Kamerabild auf eine Person.';
  }
  el.btnArrest.disabled = !(sel && state.people.includes(sel) && state.phase === 'play' && !state.arrest);
  const d = state.camDown[state.view];
  el.btnReboot.hidden = !(d && d.reboot <= 0 && state.phase === 'play');
}

// =====================================================
//  Hauptschleife
// =====================================================
function update(dt) {
  state.time += dt;
  state.frame++;
  if (state.phase === 'play') state.t += dt;
  if (state.switchFx > 0) state.switchFx -= dt;
  if (state.tear) { state.tear.t -= dt; if (state.tear.t <= 0) state.tear = null; }
  if (state.toast) { state.toast.t -= dt; if (state.toast.t <= 0) state.toast = null; }

  if (state.phase === 'scare') {
    state.scareT += dt;
    if (state.scareT > 1.9) endScare();
    return;
  }
  updateLights(dt);
  for (const p of state.people) updatePerson(p, dt);

  if (state.phase === 'play') {
    updateMessages();
    updateMurderer();
    updateCams(dt);
    if (state.arrest) { state.arrest.t -= dt; if (state.arrest.t <= 0) resolveArrest(); }
    updateRattle(dt);
    const M = state.murderer;
    if (state.phase === 'play' && M.room === 4 && M.goal && M.goal.purpose === 'final' && M.mode === 'hall') {
      state.hbT -= dt;
      if (state.hbT <= 0) { SFX.heart(0.35 + M.z * 0.5); state.hbT = 1.15 - M.z * 0.7; }
    }
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  if (state.phase === 'scare') drawScare();
  renderMain();
  state.thumbT -= dt;
  if (state.thumbT <= 0) { state.thumbT = 0.12; renderThumbs(); renderZoom(); }
  state.domT -= dt;
  if (state.domT <= 0) { state.domT = 0.1; updateDom(); }
  requestAnimationFrame(loop);
}

// =====================================================
//  Eingaben
// =====================================================
function switchCam(i) {
  if (i === state.view) return;
  state.view = i;
  state.switchFx = 0.25;
  SFX.switch();
  updateDom();
}
thumbBtns.forEach((b, i) => b.addEventListener('click', () => { initAudio(); switchCam(i); }));

function personAt(e) {
  const r = camCv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
  let best = null;
  for (const p of state.people) {
    const b = p.hit;
    if (!b || p.room !== state.view || p.mode === 'transit') continue;
    if (mx >= b.x - 4 && mx <= b.x + b.w + 4 && my >= b.y - 4 && my <= b.y + b.h + 4) {
      const depth = p.room === 4 ? p.z : p.y;
      if (!best || depth > best.d) best = { p, d: depth };
    }
  }
  return best ? best.p : null;
}
camCv.addEventListener('click', e => {
  initAudio();
  if (state.camDown[state.view]) return;
  const p = personAt(e);
  if (p) { state.selected = p; SFX.click(); renderZoom(); updateDom(); return; }
  // Klick auf eine Schaufensterpuppe?
  if (state.view === 2) {
    const r = camCv.getBoundingClientRect();
    const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
    for (const m of state.rooms[2].mannequins) {
      const b = mannequinBox(m);
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
        state.toast = { text: 'Nur eine Schaufensterpuppe … oder?', t: 2 };
        SFX.click();
        return;
      }
    }
  }
});
camCv.addEventListener('mousemove', e => {
  state.hover = personAt(e);
  camCv.style.cursor = state.hover ? 'pointer' : 'crosshair';
});
camCv.addEventListener('mouseleave', () => { state.hover = null; });

el.btnArrest.addEventListener('click', startArrest);
el.btnReboot.addEventListener('click', () => {
  const d = state.camDown[state.view];
  if (d && d.reboot <= 0) { d.reboot = 3; SFX.click(); updateDom(); }
});
el.btnMute.addEventListener('click', () => {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.7;
  el.btnMute.textContent = audio.muted ? '🔇' : '🔊';
});
document.addEventListener('keydown', e => {
  if (e.key >= '1' && e.key <= '5') switchCam(Number(e.key) - 1);
});
window.addEventListener('resize', () => { if (state.phase === 'scare') resizeScare(); });

function startGame() {
  initAudio();
  setupWorld();
  state.phase = 'play';
  state.view = 0;
  lastDoor = '';
  el.ovStart.classList.add('hidden');
  el.ovWin.classList.add('hidden');
  el.ovLose.classList.add('hidden');
  updateDom();
}
el.btnStart.addEventListener('click', startGame);
el.btnRestartWin.addEventListener('click', startGame);
el.btnRestartLose.addEventListener('click', startGame);

// Im Menü läuft das Kaufhaus schon im Hintergrund
setupWorld();
updateDom();
requestAnimationFrame(loop);
