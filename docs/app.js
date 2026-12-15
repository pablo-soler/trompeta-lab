(()=>{'use strict';
const $=id=>document.getElementById(id),M=window.Music,P=window.Practice,S=window.Songs;
let mode='practice',selected=58,a=440,ctx,soundGeneration=0,voices=[],muteUntil=0,stream,source,analyser,data,raf=0,micOn=false,pending=false,micGeneration=0,lastFrame=0,lastGood=0,history=[],active=false,sequence=[],index=0,phase='idle',referenceGeneration=0,timers=[],goodSince=0,goodFrames=0,answerPos=0,strict=false,scoredNotes=new Set();
let concertView = false, lastHeard = null, referenceNotes = [], phraseHighlight = -1;
const checkpointKey = 'trompeta-paused-practice';
let resumeMic = false, reconnectMic = false, micTrack, micTimer, screenLock, screenLockPending = false;
const freq=m=>M.frequency(m,a),full=m=>M.name(m)+M.octave(m),svgNS='http://www.w3.org/2000/svg';
function timer(fn,ms){const id=setTimeout(fn,ms);timers.push(id);return id}function clearTimers(){timers.forEach(clearTimeout);timers=[]}
function node(tag,attrs){const n=document.createElementNS(svgNS,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n}
function staff(m, writtenName = m === null ? '' : M.name(m)){const s=$('staff');s.replaceChildren();for(let i=0;i<5;i++)s.append(node('line',{x1:12,x2:298,y1:27+i*10,y2:27+i*10,stroke:'#c3c8be','stroke-width':1}));const clef=node('text',{x:24,y:66,'font-size':53,fill:'#7a847a','font-family':'serif'});clef.textContent='𝄞';s.append(clef);
if (m === null) {
  s.setAttribute('viewBox','0 0 310 92');
  s.setAttribute('aria-label','Esperando una nota');
  return;
}
const letter=['Do','Re','Mi','Fa','Sol','La','Si'].indexOf(writtenName.replace(/[♯♭]/g,'')),diatonic=(M.octave(m)-4)*7+letter,y=77-diatonic*5;
for(let yy=77;yy<=y;yy+=10)s.append(node('line',{x1:148,x2:180,y1:yy,y2:yy,stroke:'#7a847a','stroke-width':1}));for(let yy=17;yy>=y;yy-=10)s.append(node('line',{x1:148,x2:180,y1:yy,y2:yy,stroke:'#7a847a','stroke-width':1}));
s.append(node('ellipse',{cx:164,cy:y,rx:8,ry:5.5,fill:'#d75835',transform:'rotate(-18 164 '+y+')'}));const stemDown=y<47;s.append(node('line',{x1:stemDown?157:171,x2:stemDown?157:171,y1:y,y2:y+(stemDown?29:-29),stroke:'#d75835','stroke-width':2}));s.setAttribute('viewBox','0 '+Math.min(0,y-10)+' 310 '+(Math.max(92,y+12)-Math.min(0,y-10)));if(/[♯♭]/.test(writtenName)){const t=node('text',{x:135,y:y+5,fill:'#d75835','font-size':22});t.textContent=writtenName.includes('♯')?'♯':'♭';s.append(t)}s.setAttribute('aria-label',writtenName+M.octave(m)+' en clave de sol')}
function setNote(m) {
  selected = m;
  const hasNote = Number.isInteger(m);
  const written = hasNote ? writtenNoteName(m) + '<small>' + M.octave(m+2) + '</small>' : '—';
  const concert = hasNote ? concertNoteName(m) + '<small>' + M.octave(m) + '</small>' : '—';
  $('writtenNote').innerHTML = concertView ? concert : written;
  $('concertNote').innerHTML = concertView ? written : concert;
  const fingers = hasNote ? M.fingers[m + 2] : undefined;
  for (let n = 1; n <= 3; n++) $('v' + n).classList.toggle('down', !!fingers?.includes(String(n)));
  $('fingering').textContent = fingers === undefined ? (hasNote ? 'Fuera de registro' : '—') : fingers ? fingers.split('').join(' + ') : 'Al aire';
  $('valves').setAttribute('aria-label', fingers === undefined ? (hasNote ? 'Fuera del registro incluido' : 'Esperando una nota') : fingers ? 'Pulsa ' + fingers.split('').join(', ') : 'Sin pulsar pistones');
  if (hasNote) staff(displayMidi(m), displayName(m));
  else staff(null);
  for (const [midi, key] of pianoKeys) {
    key.classList.toggle('selected', midi === m);
    key.setAttribute('aria-pressed', String(midi === m));
  }
}
const pianoStart = 48, pianoEnd = 84;
const pianoZoomLevels = [1, 1.25, 1.6, 2, 2.5];
const pianoKeys = new Map(), whiteNotes = [];
let pianoSelected = 58, pianoZoom = 2, pianoWidth = 0, whiteWidth = 0;

function buildKeyboard() {
  const board = $('keyboard');
  const blackPitches = new Set([1, 3, 6, 8, 10]);
  const blackKeys = [];
  for (let midi = pianoStart; midi <= pianoEnd; midi++) {
    const black = blackPitches.has(midi % 12);
    const key = document.createElement('button');
    key.type = 'button';
    key.className = 'key ' + (black ? 'black' : 'white');
    key.setAttribute('aria-label', full(midi) + ' en piano, ' + full(midi + 2) + ' en trompeta');
    if (black) blackKeys.push({ key, left: whiteNotes.length });
    else whiteNotes.push(midi);
    bindKey(key,midi);
    pianoKeys.set(midi, key);
    board.append(key);
  }
  for (const { key, left } of blackKeys) {
    key.style.left = left / whiteNotes.length * 100 + '%';
    key.style.width = 58 / whiteNotes.length + '%';
  }
}
function labelKeyboard() {
  const shortcuts = keyboardMap();
  updatePlayingNotes();
  for (const [midi,key] of pianoKeys) {
    const pitch = displayMidi(midi);
    const letter = shortcuts.get(midi);
    key.textContent = '';
    if (letter) {
      const shortcut = document.createElement('kbd');
      shortcut.textContent = letter.toUpperCase();
      key.append(shortcut);
      key.setAttribute('aria-keyshortcuts',shortcut.textContent);
    } else key.removeAttribute('aria-keyshortcuts');
    key.append(M.name(pitch));
    if (pitch % 12 === 0) {
      const label = document.createElement('span');
      label.className = 'key-octave';
      label.textContent = M.octave(pitch);
      key.append(label);
    }
  }
}
function updateVisibleRange() {
  const viewport = $('pianoScroll');
  if (!whiteWidth || !viewport.clientWidth) return;
  const first = Math.min(whiteNotes.length - 1, Math.floor((viewport.scrollLeft + 1) / whiteWidth));
  const last = Math.min(whiteNotes.length - 1, Math.max(first, Math.ceil((viewport.scrollLeft + viewport.clientWidth - 1) / whiteWidth) - 1));
  $('range').textContent = displayFull(whiteNotes[first]) + '–' + displayFull(whiteNotes[last]);
  $('octave').textContent = extendedKeys()
    ? 'Octavas ' + (M.octave(shortcutBase)-1) + '–' + M.octave(shortcutBase)
    : 'Octava ' + M.octave(shortcutBase);
  $('lower').disabled = shortcutBase === minBase() && viewport.scrollLeft <= 1;
  $('higher').disabled = shortcutBase === pianoEnd - 12 && viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 1;
  $('zoomOut').disabled = pianoZoom === 0;
  $('zoomIn').disabled = pianoZoom === pianoZoomLevels.length - 1;
}
function sizeKeyboard() {
  const viewport = $('pianoScroll');
  const width = viewport.clientWidth;
  if (!width || !whiteNotes.length) return;
  const firstLayout = !whiteWidth;
  const selectedWhite = whiteNotes.findIndex(note => note >= pianoSelected);
  const center = firstLayout ? selectedWhite + .5 : (viewport.scrollLeft + pianoWidth / 2) / whiteWidth;
  pianoWidth = width;
  whiteWidth = Math.max(24, width / whiteNotes.length) * pianoZoomLevels[pianoZoom];
  const keyboard = $('keyboard');
  keyboard.style.setProperty('--piano-width', whiteWidth * whiteNotes.length + 'px');
  keyboard.classList.toggle('condensed', whiteWidth < 32);
  viewport.scrollLeft = center * whiteWidth - width / 2;
  updateVisibleRange();
}
function zoomKeyboard(delta) {
  const nextZoom = pianoZoom + delta;
  if (nextZoom < 0 || nextZoom >= pianoZoomLevels.length) return;
  pianoZoom = nextZoom;
  sizeKeyboard();
}
// Map the printed characters of a Spanish or US keyboard onto piano keys.
const extendedKeys = () => $('pianoLayout').value !== 'classic';
const minBase = () => extendedKeys() ? 60 : pianoStart;
function keyboardMap() {
  const keys = new Map();
  const row = (letters,offsets) => [...letters].forEach((letter,i) => {
    const midi = shortcutBase + offsets[i];
    if (midi <= pianoEnd) keys.set(midi,letter);
  });
  if (extendedKeys()) {
    row('zxcvbnm',[-12,-10,-8,-7,-5,-3,-1]);
    row('sdghj',[-11,-9,-6,-4,-2]);
    const es = $('pianoLayout').value === 'es';
    row(es ? 'qwertyuiop`+' : 'qwertyuiop[]',[0,2,4,5,7,9,11,12,14,16,17,19]);
    row(es ? '2356790¡' : '2356790=',[1,3,6,8,10,13,15,18]);
  } else row('awsedftgyhujk',[0,1,2,3,4,5,6,7,8,9,10,11,12]);
  return keys;
}
function shortcutHint() {
  if (!extendedKeys()) return 'Teclado del ordenador · A S D F G H J K  /  W E T Y U';
  return shortcutBase === 60
    ? 'Teclado del ordenador · Z–M y Q–P · Negras en S D G H J y números'
    : 'Teclado del ordenador · Z–M y Q–I · Negras en S D G H J y números';
}
let shortcutBase = 60;
const pianoVoices = new Map();

function updatePlayingNotes() {
  const sounding = [...new Set([...pianoVoices.values()].map(voice => voice.midi))];
  $('keyTip').textContent = sounding.length > 1
    ? sounding.sort((a,b) => a-b).map(displayFull).join('  ·  ')
    : shortcutHint();
  $('keyTip').classList.toggle('chord',sounding.length > 1);
}
function panKeyboard(direction) {
  shortcutBase = Math.max(minBase(), Math.min(72, shortcutBase + 12 * direction));
  labelKeyboard();
  const viewport = $('pianoScroll');
  const start = whiteNotes.indexOf(shortcutBase - (extendedKeys() ? 12 : 0)) * whiteWidth;
  viewport.scrollLeft = direction
    ? viewport.scrollLeft + direction * 7 * whiteWidth
    : start - Math.max(0, viewport.clientWidth - 8 * whiteWidth) / 2;
  updateVisibleRange();
}

function bindKey(key, midi) {
  key.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    key.setPointerCapture(e.pointerId);
    playPianoNote(midi,'pointer-' + e.pointerId + '-' + midi);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    key.addEventListener(type, e => releasePianoKey('pointer-' + e.pointerId + '-' + midi, type === 'pointercancel'));
  }
  key.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) playPianoNote(midi,e.code || e.key);
  });
  // Assistive activation without a key or pointer event.
  key.addEventListener('click', e => { if (!e.detail) playPianoNote(midi); });
}

function releasePianoKey(id, force = false) {
  const voice = pianoVoices.get(id);
  if (!voice || (!force && voice.seconds)) return;
  pianoVoices.delete(id);
  clearTimeout(voice.timer);
  if (voice.out && !voice.finished) {
    // Let even a quick tap reach its attack, then damp the released note.
    const release = force ? ctx.currentTime : Math.max(ctx.currentTime, voice.attackEnd);
    const tail = force ? .012 : voice.tail;
    voice.out.gain.setTargetAtTime(0, release, tail);
    for (const osc of voice.oscillators) osc.stop(release + 7 * tail);
  }
  if (![...pianoVoices.values()].some(other => other.midi === voice.midi)) {
    pianoKeys.get(voice.midi).classList.remove('playing');
  }
  updatePlayingNotes();
  if (pianoVoices.size && pianoSelected === voice.midi) {
    pianoSelected = [...pianoVoices.values()].at(-1).midi;
    setNote(pianoSelected);
  }
  if (!pianoVoices.size) muteUntil = performance.now() + 350;
}
function stopPiano() {
  for (const id of pianoVoices.keys()) releasePianoKey(id,true);
}
async function playPianoNote(midi, id = 'repeat') {
  releasePianoKey(id,true);
  const seconds = Number($('pianoDuration').value) || (id === 'repeat' ? 1 : 0);
  const voice = {midi, seconds, oscillators:[]};
  pianoVoices.set(id,voice);
  updatePlayingNotes();
  pianoSelected = midi;
  setNote(midi);
  pianoKeys.get(midi).classList.add('playing');
  muteUntil = Infinity;
  clearReadout();
  const ac = await audio();
  if (pianoVoices.get(id) !== voice) return;
  if (!ac) { releasePianoKey(id,true); return; }
  const timbre = $('pianoSound').value;
  const harmonics = {
    soft: [.72,.18,.07,.03], brass: [.43,.25,.16,.09,.05,.02],
    organ: [.48,.27,.03,.17,0,.05], sine: [1]
  }[timbre];
  const now = ac.currentTime;
  const attack = timbre === 'brass' ? .035 : timbre === 'soft' ? .006 : .015;
  voice.attackEnd = now + Math.max(.03, attack);
  voice.tail = {soft:.032, brass:.018, organ:.012, sine:.01}[timbre];
  const out = voice.out = ac.createGain();
  out.gain.value = Number($('volume').value) * .0018;
  out.connect(ac.destination);
  let live = 0;
  harmonics.forEach((amp,i) => {
    if (!amp) return;
    const oscillator = ac.createOscillator(), gain = ac.createGain();
    oscillator.frequency.value = freq(midi) * (i+1);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(amp,now + attack);
    if (timbre === 'soft') {
      // The hammer attack fades first. Bass strings ring longer than treble
      // strings, and upper partials die away faster than the fundamental.
      const decay = 1.12 * 2 ** ((60 - midi) / 30) / (1 + i * .65);
      gain.gain.setTargetAtTime(amp * .46, now + attack, .11 / (i + 1));
      gain.gain.setTargetAtTime(0, now + attack + .21, decay);
    }
    oscillator.connect(gain).connect(out);
    oscillator.start(now);
    voice.oscillators.push(oscillator);
    live++;
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      if (--live === 0) out.disconnect();
    };
  });
  if (seconds) {
    // Use the audio clock for duration, even if a repaint is delayed.
    out.gain.setTargetAtTime(0, now + seconds - .055, .012);
    for (const osc of voice.oscillators) osc.stop(now + seconds + .025);
    voice.timer = setTimeout(() => { voice.finished = true; releasePianoKey(id,true); }, seconds * 1000);
  }
}
function updateSoundSummary() {
  const name = {soft:'Piano',brass:'Trompeta',organ:'Órgano',sine:'Tono puro'}[$('pianoSound').value];
  const duration = Number($('pianoDuration').value);
  $('soundSummary').textContent = name + ' · ' + (duration ? duration.toLocaleString('es-ES') + ' s' : 'Hasta soltar');
}
$('soundOptions').onclick = () => {
  const panel = $('pianoOptions');
  panel.hidden = !panel.hidden;
  $('soundOptions').setAttribute('aria-expanded',String(!panel.hidden));
};
$('pianoLayout').addEventListener('change', () => {
  stopPiano();
  shortcutBase = 60;
  if (pianoKeys.size) panKeyboard(0);
});
for (const id of ['pianoDuration','pianoSound','pianoLayout','pianoVolume']) {
  $(id).addEventListener('change', () => {
    updateSoundSummary();
    if (mode === 'piano') $('soundOptions').focus({preventScroll:true});
  });
}
$('pianoDuration').addEventListener('change',stopPiano);
$('pianoSound').addEventListener('change',stopPiano);
window.addEventListener('blur',stopPiano);
function letterOf(e) {
  // The key immediately after P is a dead accent on Spanish layouts.
  if (e.key === 'Dead' && e.code === 'BracketLeft') return '`';
  return e.key.toLowerCase();
}
document.addEventListener('keyup', e => releasePianoKey(e.code || letterOf(e)));

function revealPianoKey(midi) {
  const viewport = $('pianoScroll');
  const key = pianoKeys.get(midi);
  const isBlack = key.classList.contains('black');
  const left = key.offsetLeft - (isBlack ? key.offsetWidth / 2 : 0);
  const right = left + key.offsetWidth;
  if (left < viewport.scrollLeft) viewport.scrollLeft = left;
  else if (right > viewport.scrollLeft + viewport.clientWidth) viewport.scrollLeft = right - viewport.clientWidth;
  updateVisibleRange();
}
async function audio() {
  try {
    if (!ctx || ctx.state === 'closed') {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.addEventListener('statechange', micSignalChanged);
    }
    if (ctx.state !== 'running') await ctx.resume();
    return ctx;
  } catch {
    $('message').textContent = 'Este navegador no permite reproducir audio.';
    return null;
  }
}
function silence(){muteUntil=0;soundGeneration++;for(const v of voices){try{v.stop()}catch{}}voices=[]}
async function play(m, duration = 1, lockout = 500) {
  const generation = ++soundGeneration;
  const ac = await audio();
  if (!ac || generation !== soundGeneration) return false;
  silence();
  const now = ac.currentTime + .015;
  muteUntil = performance.now() + duration * 1000 + lockout;
  goodSince = 0;
  goodFrames = 0;
  history = [];
  scheduleTone(ac,m,now,duration);
  return true;
}
function scheduleTone(ac,m,now,duration) {
  const out = ac.createGain();
  out.gain.value = .24 * Number($('volume').value) / 100;
  out.connect(ac.destination);
  const brass = $('sound').value === 'brass';
  const parts = brass ? [.55, .22, .11, .06] : [.8, .16, .04];
  let left = parts.length;
  parts.forEach((amp, i) => {
    const oscillation = ac.createOscillator(), gain = ac.createGain();
    oscillation.type = 'sine';
    oscillation.frequency.value = freq(m) * (i + 1);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(amp, now + Math.min(duration * .23, brass ? .06 : .012));
    gain.gain.setValueAtTime(brass ? amp : amp * .28, now + duration * .65);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillation.connect(gain).connect(out);
    oscillation.start(now);
    oscillation.stop(now + duration + .02);
    voices.push(oscillation);
    oscillation.onended = () => {
      const index = voices.indexOf(oscillation);
      if (index >= 0) voices.splice(index,1);
      oscillation.disconnect();
      gain.disconnect();
      if (--left === 0) out.disconnect();
    };
  });
}
const songTolerance = 40;
const songHoldMs = 350;
let previewingSong = false, previewPhrase = 0, awaitingAttack = false, releaseFrames = 0;
const selectedSong = () => S.get($('exercise').value);
const writtenNoteName = midi => mode === 'practice' && selectedSong() ? S.writtenName(midi, M) : M.name(midi + 2);
const concertNoteName = midi => mode === 'practice' && selectedSong() ? S.concertName(midi, M) : M.name(midi);
const displayMidi = midi => concertView ? midi : midi + 2;
const displayName = midi => concertView ? concertNoteName(midi) : writtenNoteName(midi);
const displayFull = midi => displayName(midi) + M.octave(displayMidi(midi));
const notationTitle = () => concertView ? 'Sonido real' : 'Trompeta en Si♭';
function syncNotation() {
  for (const prefix of ['notation','reader']) {
    $(prefix+'Bb').setAttribute('aria-pressed',String(!concertView));
    $(prefix+'C').setAttribute('aria-pressed',String(concertView));
  }
  $('mainPitchLabel').textContent = concertView ? 'Piano · suena' : 'Trompeta · escrita';
  $('otherPitchLabel').textContent = concertView ? 'Trompeta · escrita' : 'Piano · suena';
  document.querySelectorAll('option[data-concert]').forEach(option => {
    option.textContent = concertView ? option.dataset.concert : option.dataset.trumpet;
  });
}
function setNotation(concert) {
  if (concertView === concert) return;
  concertView = concert;
  syncNotation();
  savePreferences();
  setNote(selected);
  if (lastHeard !== null) {
    $('feedbackNote').textContent = displayFull(lastHeard);
    if ($('scorePitch').textContent) $('scorePitch').textContent = displayFull(lastHeard) + ' · ' + $('cents').textContent;
  }
  if (mode === 'piano') { labelKeyboard(); updateVisibleRange(); }
  if (mode !== 'practice') return;
  const song = selectedSong();
  if (active && phase === 'answer') displayAnswer();
  if (active && phase === 'reference' && referenceNotes.length && !isCumulative()) $('phaseSub').textContent = referenceNotes.map(displayFull).join(' → ');
  if (song && phase === 'idle' && !previewingSong) songReady();
  if ($('scoreDialog').open) {
    updateScoreMeta(song);
    scoreRows.forEach((row, part) => drawBars(row.bars,part,-1,true));
  }
  phrases(phraseHighlight);
}
function updateScoreMeta(song) {
  $('scoreMeta').textContent = song.section + ' · ' + notationTitle() + ' · 0 = al aire';
}


let phraseChoice = 0, phraseMenuSong, lastScorePhrase = -1;
const speed = () => Number($('songSpeed').value) || 1;
function songReady() {
  state('Elige una frase para practicar', notationTitle() + ' · afinación ±' + songTolerance + ' cents');
  $('practice').dataset.songReady = '';
}
function updateSongTools() {
  const song = selectedSong();
  $('songTools').hidden = $('songSources').hidden = !song;
  $('previewSong').hidden = !song || active;
  if (!song) {
    delete $('practice').dataset.song;
    return;
  }
  $('practice').dataset.song = '';
  $('songTitle').textContent = song.artist;
  $('sourceArtist').textContent = song.artist + ' · ' + song.section;
  $('tempoLabel').textContent = '♩ ' + Math.round(song.bpm * speed());
  $('songSection').textContent = song.section + ' · ' + song.barCount + ' compases · ♩ ' + Math.round(song.bpm * speed());
  $('songOriginal').href = 'https://www.youtube.com/watch?v=' + song.video;
  $('songSource').href = song.source;
  if (phraseMenuSong !== song) {
    phraseMenuSong = song;
    $('songPhrase').replaceChildren();
    song.phrases.forEach((phrase, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = (i+1) + '. ' + phrase.name;
      $('songPhrase').append(option);
    });
  }
  $('songSpeed').disabled = previewingSong || (active && phase === 'reference');
  $('songPhrase').disabled = previewingSong || (active && ['microphone', 'paused'].includes(phase));
  $('previewSong').textContent = previewingSong ? 'Detener escucha' : 'Escuchar melodía';
}
function stopSongPreview() {
  if (!previewingSong) return;
  previewingSong = false;
  referenceGeneration++;
  clearTimers();
  silence();
  const song = selectedSong();
  if (song && !active && song === phraseMenuSong) {
    const phrase = song.phrases[phraseChoice] || song.phrases[0];
    setNote(phrase.notes[0]);
    songReady();
    updateSongTools();
    phrases();
  }
}
// Schedule sound on the Web Audio clock. Only the visual cursor and completion
// use DOM timers, so a late repaint never changes the rhythm of the next note.
async function playSongRange(song, first, last, ticket, highlight, finished) {
  const ac = await audio();
  if (ticket !== referenceGeneration) return;
  if (!ac) { finished(false); return; }
  const unit = 60 / (song.bpm * speed());
  const origin = song.phrases[first].startBeat;
  const start = ac.currentTime + .04;
  const length = (song.phrases[last].endBeat - origin) * unit;
  muteUntil = performance.now() + (length+.3)*1000;
  for (let part=first; part<=last; part++) {
    for (const event of song.phrases[part].events) {
      const offset = (event.start-origin)*unit;
      if (event.midi !== null) {
        const length = event.beats * unit;
        scheduleTone(ac, event.midi, start+offset, length*(event.short ? .56 : .95));
      }
      timer(() => {
        if (ticket === referenceGeneration) highlight(part,event.position,event.midi);
      }, Math.max(0,(start+offset-ac.currentTime)*1000));
    }
  }
  timer(() => { if (ticket === referenceGeneration) finished(true); }, Math.max(0,(start+length-ac.currentTime)*1000));
}
function previewSong() {
  const song = selectedSong();
  if (!song || active) return;
  if (previewingSong) { stopSongPreview(); return; }
  previewingSong = true;
  previewPhrase = 0;
  const ticket = ++referenceGeneration;
  updateSongTools();
  state('Escuchando la melodía', song.section);
  phrases(-1);
  playSongRange(song,0,song.phrases.length-1,ticket,(part,position,midi) => {
    previewPhrase = part;
    if (midi !== null) setNote(midi);
    phrases(position ?? -1);
  },stopSongPreview);
}
function drawBars(container, phraseIndex, highlight, expanded = false) {
  const phrase = selectedSong().phrases[phraseIndex];
  container.replaceChildren();
  for (const measure of phrase.measures) {
    const svg = node('svg',{class:measure.symbols.length>=6?'dense':''});
    S.draw(svg,measure,highlight,p => noteWasTuned(phraseIndex,p),M,node,{expanded,concert:concertView,clef:expanded ? measure.number === 1 : measure === phrase.measures[0]});
    container.append(svg);
  }
}
let scoreRows = [];
let scoreZoom = 0;
const zoomSteps = [.4,.5,.625,.8,1,1.25,1.6,2,2.5];
function fitScore() {
  if (!$('scoreDialog').open) return;
  const body = $('scoreBody');
  const style = getComputedStyle(body);
  const width = body.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  if (width <= 0) return;
  const gap = parseFloat(style.columnGap);
  const preferred = Math.min(width * .8, 350);
  const min = Math.min(150, width / 2);
  const max = Math.min(width, 630);
  // After rotation, skip steps that would produce the same clamped size.
  while (scoreZoom > 0 && preferred * zoomSteps[3 + scoreZoom] >= max - .1) scoreZoom--;
  while (scoreZoom < 0 && preferred * zoomSteps[5 + scoreZoom] <= min + .1) scoreZoom++;
  const measure = Math.max(min, Math.min(max, preferred * zoomSteps[4 + scoreZoom]));
  const columns = Math.max(1, Math.floor((width + gap) / (2 * measure + gap)));
  const current = scoreRows[lastScorePhrase]?.section;
  const top = body.getBoundingClientRect().top;
  const bottom = top + body.clientHeight;
  const visible = el => el.getBoundingClientRect().bottom > top && el.getBoundingClientRect().top < bottom;
  const anchor = current && visible(current) ? current : scoreRows.find(row => visible(row.section))?.section;
  const offset = anchor ? anchor.getBoundingClientRect().top - top : 0;
  body.style.setProperty('--measure',measure + 'px');
  body.style.setProperty('--columns',columns);
  if (anchor) {
    body.scrollTop += anchor.getBoundingClientRect().top - top - Math.max(0,offset);
    if (anchor === current && (active || previewingSong)) {
      current.querySelector('rect')?.closest('svg').scrollIntoView({block:'nearest'});
    }
  }
  $('scoreSmaller').disabled = scoreZoom <= -4 || measure <= min + .1;
  $('scoreLarger').disabled = scoreZoom >= 4 || measure >= max - .1;
  $('scoreFit').setAttribute('aria-pressed',String(scoreZoom === 0));
}
$('scoreSmaller').onclick = () => { scoreZoom--; fitScore(); };
$('scoreLarger').onclick = () => { scoreZoom++; fitScore(); };
$('scoreFit').onclick = () => { scoreZoom = 0; fitScore(); };
if (window.ResizeObserver) new ResizeObserver(fitScore).observe($('scoreBody'));
function refreshReader(part, note) {
  if (!$('scoreDialog').open) return;
  if (lastScorePhrase !== part && scoreRows[lastScorePhrase]) {
    const old = scoreRows[lastScorePhrase];
    old.section.classList.remove('current');
    drawBars(old.bars,lastScorePhrase,-1,true);
  }
  const row = scoreRows[part];
  row.section.classList.add('current');
  drawBars(row.bars,part,note,true);
  if (lastScorePhrase !== part) row.section.scrollIntoView({block:'nearest'});
  if (note >= 0 && row.bars.clientHeight > $('scoreBody').clientHeight) {
    row.bars.querySelector('rect')?.closest('svg').scrollIntoView({block:'nearest'});
  }
  lastScorePhrase = part;
  $('scoreReadout').hidden = !active;
  $('scoreStatus').textContent = $('phase').textContent;
  const paused = phase === 'paused';
  $('scoreListen').hidden = active;
  $('scorePractice').hidden = active && !paused;
  $('scorePractice').textContent = paused ? 'Continuar' : 'Practicar';
  $('scorePrev').hidden = $('scoreNext').hidden = !active || paused || phase === 'microphone';
  $('scoreStop').hidden = !active;
  $('scoreListen').textContent = $('previewSong').textContent;
  $('scorePrev').disabled = $('previousNote').disabled;
  $('scoreNext').textContent = $('nextNote').textContent;
}
function openScore() {
  const song = selectedSong();
  if (!song) return;
  $('scoreTitle').textContent = song.title;
  updateScoreMeta(song);
  $('scoreBody').replaceChildren();
  scoreRows = song.phrases.map((phrase,i) => {
    const section = document.createElement('section'), title = document.createElement('h3'), bars = document.createElement('div');
    section.className = 'score-line';
    title.textContent = (i+1) + '. ' + phrase.name;
    bars.className = 'bars';
    drawBars(bars,i,-1,true);
    section.append(title,bars);
    $('scoreBody').append(section);
    return {section,bars};
  });
  lastScorePhrase = -1;
  dockMetronome($('metroReader'));
  $('scoreDialog').showModal();
  fitScore();
  phrases(lastSongHighlight);
}
let lastSongHighlight = -1;
let nextRound;
function planned() {
  const exercise = $('exercise').value;
  const group = $('valveGroup').value;
  if (!nextRound || nextRound.exercise !== exercise || nextRound.group !== group) {
    nextRound = {exercise, group, notes: P.build(exercise, group)};
  }
  return nextRound.notes;
}
function noteWasTuned(step, position) {
  return scoredNotes.has(step + ':' + position);
}
function stepWasTuned(step) {
  return sequence[step]?.every((_, position) => noteWasTuned(step, position));
}
function phrases(highlight = answerPos) {
  phraseHighlight = highlight;
  const el = $('phraseNotes');
  el.replaceChildren();
  const song = selectedSong();
  $('songSheet').hidden = !song;
  el.hidden = !!song || !strict || phase === 'complete';
  if (song) {
    const phraseIndex = previewingSong ? previewPhrase : active ? index : phase === 'complete' ? song.phrases.length-1 : Math.min(phraseChoice,song.phrases.length-1);
    const current = active || previewingSong ? highlight : -1;
    lastSongHighlight = current;
    $('songPhrase').value = String(phraseIndex);
    drawBars($('songStaff'),phraseIndex,current);
    refreshReader(phraseIndex,current);
    return;
  }
  if (el.hidden) return;
  const phrase = sequence[index] || planned()[0];
  el.classList.toggle('phrase-compact', phrase.length > 2);
  phrase.forEach((m, position) => {
    if (position && phrase.length === 2) {
      const arrow = document.createElement('span');
      arrow.className = 'phrase-arrow';
      arrow.textContent = '→';
      arrow.setAttribute('aria-hidden', 'true');
      el.append(arrow);
    }
    const note = document.createElement('span');
    const current = active && position === highlight;
    const tuned = noteWasTuned(index, position);
    note.className = 'phrase-note' + (current ? ' current' : tuned ? ' done' : '');
    note.innerHTML = displayName(m) + '<small>' + M.octave(displayMidi(m)) + '</small>';
    note.setAttribute('aria-label', displayFull(m) + (current ? ' actual' : tuned ? ' afinada' : ''));
    el.append(note);
  });
}
function dots() {
  const el = $('dots');
  el.replaceChildren();
  const count = sequence.length || planned().length;
  let tuned = 0;
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    const done = stepWasTuned(i);
    if (done) tuned++;
    dot.className = 'dot' + (active && i === index ? ' current' : done ? ' done' : '');
    el.append(dot);
  }
  el.setAttribute('aria-label', tuned + ' de ' + count + ' pasos afinados');
  phrases();
}
function state(text,sub,icon='♪',kind=''){ delete $('practice').dataset.songReady; $('holdProgress').hidden=true; $('scoreStatus').textContent=text; $('phase').textContent=text;$('phaseSub').textContent=sub;$('phaseIcon').textContent=icon;$('phaseIcon').className='phase-ring '+kind}
function enableSettings(enabled){for(const id of ['exercise','openExercises','response','valveGroup'])$(id).disabled=!enabled}
const isLongTone = () => $('exercise').value === 'long-tones';
const isCumulative = () => $('exercise').value === 'cumulative-chromatic';
const cumulativeTolerance = 45;

const needsScreenLock = () => active && phase !== 'paused' && !document.hidden;
async function keepScreenAwake() {
  if (!needsScreenLock() || screenLock || screenLockPending || !navigator.wakeLock) return;
  screenLockPending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!needsScreenLock()) {
      await lock.release();
      return;
    }
    if (lock.released) return;
    screenLock = lock;
    $('screenAwake').hidden = false;
    lock.addEventListener('release', () => {
      if (screenLock !== lock) return;
      screenLock = null;
      $('screenAwake').hidden = true;
    }, {once: true});
  } catch {} finally {
    screenLockPending = false;
  }
}
function releaseScreen() {
  screenLock?.release().catch(() => {});
  screenLock = null;
  $('screenAwake').hidden = true;
}
function clearCheckpoint() {
  try { window.sessionStorage.removeItem(checkpointKey); } catch {}
}
function showPausedPractice() {
  phase = 'paused';
  enableSettings(false);
  $('step').textContent = (index + 1) + ' / ' + sequence.length;
  $('start').textContent = 'Continuar';
  $('start').disabled = false;
  $('start').hidden = false;
  $('stop').hidden = false;
  $('noteNavigation').hidden = $('replay').hidden = true;
  state('Práctica en pausa', 'Pulsa Continuar para retomar la última nota.');
  setNote(sequence[index][answerPos]);
  updateSongTools();
  dots();
}
function pausePractice() {
  if (!active || phase === 'paused') return;
  resumeMic = micOn || pending || reconnectMic;
  if (phase === 'success') {
    index++;
    answerPos = 0;
    if (index >= sequence.length) { complete(); return; }
  }
  referenceGeneration++;
  clearTimers();
  releaseScreen();
  showPausedPractice();
  saveCheckpoint();
}
function saveCheckpoint() {
  if (!active) return;
  const step = phase === 'success' ? index + 1 : index;
  const position = phase === 'success' ? 0 : answerPos;
  if (!Number.isInteger(sequence[step]?.[position])) { clearCheckpoint(); return; }
  try {
    window.sessionStorage.setItem(checkpointKey, JSON.stringify({
      exercise: $('exercise').value, group: $('valveGroup').value,
      sequence, index: step, answerPos: position,
      resumeMic: phase === 'paused' ? resumeMic : micOn || pending || reconnectMic,
      scored: [...scoredNotes],
    }));
  } catch {}
}
function restorePausedPractice() {
  let saved;
  try { saved = JSON.parse(window.sessionStorage.getItem(checkpointKey)); } catch {}
  if (!saved) return;
  if (saved.exercise !== $('exercise').value || saved.group !== $('valveGroup').value ||
      !Number.isInteger(saved.sequence?.[saved.index]?.[saved.answerPos]) || !Array.isArray(saved.scored)) {
    clearCheckpoint();
    return;
  }
  ({sequence, index, answerPos, resumeMic} = saved);
  scoredNotes = new Set(saved.scored);
  strict = P.guided(saved.exercise);
  active = true;
  showPausedPractice();
}
function idle(resetCheckpoint = true) {
  stopSongPreview();
  if (pending) stopMic();
  referenceGeneration++;
  clearTimers();
  silence();
  active = false;
  phase = 'idle';
  releaseScreen();
  if (resetCheckpoint) clearCheckpoint();
  phraseChoice = 0;
  index = 0;
  answerPos = 0;
  sequence = [];
  nextRound = null;
  scoredNotes.clear();
  strict = P.guided($('exercise').value);
  $('start').textContent = 'Empezar';
  $('start').disabled = false;
  $('start').hidden = false;
  $('noteNavigation').hidden = true;
  $('replay').hidden = true;
  $('stop').hidden = true;
  enableSettings(true);
  $('fingeringChoice').hidden = $('exercise').value !== 'harmonics';
  const song = selectedSong();
  const steps = planned().length;
  $('step').textContent = steps + (song ? (steps === 1 ? ' frase' : ' frases') : strict ? ' pasos' : ' notas');
  updateSongTools();
  if (song) { songReady(); $('start').textContent = 'Practicar frase'; }
  else if (isLongTone()) state('Vamos con la primera', 'Sostén cada nota afinada durante 3 segundos.');
  else if (isCumulative()) state('Vamos con la primera', 'Añade una nota en cada paso. Afinación ±' + cumulativeTolerance + ' cents.');
  else state('Vamos con la primera', $('exercise').selectedOptions?.[0]?.dataset.summary || 'Con micrófono o a tu ritmo.');
  setNote(planned()[0][0]);
  dots();
}
function complete() {
  referenceGeneration++;
  clearTimers();
  silence();
  active = false;
  phase = 'complete';
  releaseScreen();
  clearCheckpoint();
  enableSettings(true);
  updateSongTools();
  const total = sequence.flat().length;
  $('step').textContent = sequence.length + ' / ' + sequence.length;
  state('Práctica completada', scoredNotes.size + ' de ' + total + ' notas afinadas', '✓', 'good');
  $('start').textContent = 'Volver a practicar';
  $('start').disabled = false;
  $('start').hidden = false;
  $('noteNavigation').hidden = true;
  $('replay').hidden = true;
  $('stop').hidden = true;
  dots();
}
function updateNavigation(position = answerPos) {
  $('previousNote').disabled = index === 0 && position === 0;
  const isLast = index === sequence.length - 1 && position === sequence[index].length - 1;
  $('nextNote').textContent = isLast ? 'Terminar' : 'Siguiente';
}
function holdTime(song) {
  if (song) return songHoldMs;
  if (isLongTone()) return P.longToneHoldMs;
  return isCumulative() ? 220 : 700;
}
function answerHint() {
  const song = selectedSong();
  const target = displayFull(selected);
  if (awaitingAttack) return 'Separa las dos notas con un pequeño silencio.';
  if (!micOn) return isLongTone() ? 'Sostén ' + target + ' durante 3 s y avanza cuando estés listo.' : 'Toca ' + target + ' y avanza a tu ritmo.';
  const seconds = (holdTime(song) / 1000).toLocaleString('es-ES');
  return 'Mantén ' + target + ' afinado durante ' + seconds + ' s.';
}
function displayAnswer() {
  const title = selectedSong() || isCumulative() ? 'Nota ' + (answerPos + 1) + ' de ' + sequence[index].length : answerPos === 0 ? 'Ahora tú' : 'Segunda nota';
  state(title, answerHint(), '♩');
  $('holdProgress').hidden = !micOn || !isLongTone();
}
function waitForAnswer(position, newAttack = false) {
  phase = 'answer';
  if (selectedSong()) updateSongTools();
  answerPos = position;
  awaitingAttack = newAttack;
  releaseFrames = 0;
  setNote(sequence[index][position]);
  clearReadout();
  updateNavigation();
  displayAnswer();
  dots();
  if (document.hidden) saveCheckpoint();
}
async function reference(position = 0, wholePhrase = true) {
  const ticket = ++referenceGeneration;
  clearTimers();
  silence();
  phase = 'reference';
  referenceNotes = [];
  if (selectedSong()) updateSongTools();
  awaitingAttack = false;
  releaseFrames = 0;
  clearReadout();
  const phrase = sequence[index];
  const shortNotes = isCumulative();
  updateNavigation(position);
  // Keep the response target fixed while the notes of the example play.
  function showReference(notePosition) {
    setNote(phrase[notePosition]);
    phrases(notePosition);
    referenceNotes = wholePhrase ? phrase : [phrase[notePosition]];
    const hint = shortNotes ? 'Nota ' + (notePosition + 1) + ' de ' + phrase.length : referenceNotes.map(displayFull).join(' → ');
    state('Escucha', hint, '♪', 'active');
  }
  async function soundAt(notePosition) {
    if (!active || ticket !== referenceGeneration) return;
    showReference(notePosition);
    const ok = await play(phrase[notePosition], shortNotes ? .25 : 1);
    if (!active || ticket !== referenceGeneration) return;
    if (!ok) {
      waitForAnswer(position);
      return;
    }
    const more = wholePhrase && notePosition + 1 < phrase.length;
    timer(() => {
      if (more) soundAt(notePosition + 1);
      else waitForAnswer(position);
    }, shortNotes ? (more ? 400 : 800) : 1550);
  }
  answerPos = position;
  dots();
  const song = selectedSong();
  if (song && wholePhrase) {
    state('Escucha la frase', song.title, '♪', 'active');
    playSongRange(song, index, index, ticket, (part, notePosition, midi) => {
      if (midi !== null) setNote(midi);
      phrases(notePosition ?? -1);
    }, ok => {
      if (ok === false) waitForAnswer(position);
      else timer(() => waitForAnswer(position), 350);
    });
    return;
  }
  await soundAt(position);
}
function next(position = 0, wholePhrase = true) {
  if (index >= sequence.length) {
    complete();
    return;
  }
  $('step').textContent = (index + 1) + ' / ' + sequence.length;
  $('start').hidden = true;
  $('noteNavigation').hidden = false;
  $('replay').hidden = false;
  $('stop').hidden = false;
  reference(position, wholePhrase);
}
function moveNote(direction) {
  if (!active || phase === 'microphone' || phase === 'paused') return;
  // During confirmation, the current target is the last note of this step.
  const position = Math.min(answerPos, sequence[index].length - 1) + direction;
  if (position < 0) {
    if (index === 0) return;
    index--;
    next(sequence[index].length - 1, false);
  } else if (position >= sequence[index].length) {
    index++;
    next();
  } else {
    next(position, false);
  }
}
async function begin() {
  stopSongPreview();
  audio();
  scoredNotes.clear();
  index = selectedSong() ? phraseChoice : 0;
  answerPos = 0;
  active = true;
  updateSongTools();
  strict = P.guided($('exercise').value);
  sequence = planned();
  nextRound = null;
  enableSettings(false);
  return continuePractice(0, strict);
}
async function continuePractice(position, useMic) {
  phase = 'reference';
  keepScreenAwake();
  if (useMic && !micOn) {
    phase = 'microphone';
    updateSongTools();
    phrases(-1);
    const ticket = ++referenceGeneration;
    $('start').disabled = true;
    $('start').textContent = 'Activando micrófono…';
    $('stop').hidden = false;
    state('Activa el micrófono', 'Permite el acceso para verificar tus notas.');
    await startMic();
    if (!active || ticket !== referenceGeneration) return;
  }
  next(position, position === 0);
}
function startOrResume() {
  if (phase === 'paused') {
    audio();
    return continuePractice(answerPos, resumeMic);
  }
  if (!active) return begin();
}
function clearReadout(){$('holdProgress').value=0;lastHeard = null;$('scorePitch').textContent='';history=[];goodSince=0;goodFrames=0;$('feedbackNote').textContent='—';$('needle').style.opacity=0;$('cents').textContent='0 cents';$('tunerDetail').textContent = mode === 'tuner'
    ? (micOn ? 'Toca una nota larga y observa la aguja.' : 'Activa el micrófono y toca una nota larga.') : '';
  if (mode === 'tuner' && selected !== null) setNote(null);
  document.querySelectorAll('.key.heard').forEach(k=>k.classList.remove('heard'))}
function registerRelease() {
  if (!awaitingAttack || ++releaseFrames < 2) return;
  awaitingAttack = false;
  displayAnswer();
}
function matched(m, ts) {
  if (!active || phase !== 'answer' || !micOn) return;
  const song = selectedSong();
  const cumulative = isCumulative();
  const tolerance = song ? songTolerance : cumulative ? cumulativeTolerance : Number($('tolerance').value);
  const yes = M.match(m, selected, $('response').value === 'voice', tolerance);
  if (awaitingAttack) {
    if (yes) releaseFrames = 0;
    else registerRelease();
    return;
  }
  if (!yes) {
    goodSince = 0;
    goodFrames = 0;
    $('holdProgress').value = 0;
    return;
  }
  if (!goodSince) goodSince = ts;
  goodFrames++;
  const held = ts - goodSince;
  if (isLongTone()) $('holdProgress').value = held;
  if (held < holdTime(song) || goodFrames < (song || cumulative ? 4 : 6)) return;
  scoredNotes.add(index + ':' + answerPos);
  if (answerPos + 1 < sequence[index].length) {
    const repeated = !!song && sequence[index][answerPos + 1] === selected;
    waitForAnswer(answerPos + 1, repeated);
    return;
  }
  phase = 'success';
  answerPos++;
  dots();
  const allTuned = sequence[index].length > 1 && stepWasTuned(index);
  const label = allTuned ? (song || cumulative ? 'Frase afinada' : 'Pareja afinada') : 'Nota afinada';
  state(label, '', '✓', 'good');
  if (document.hidden) saveCheckpoint();
  timer(() => {
    if (phase === 'success') moveNote(1);
  }, 850);
}
function readPitch(hz,ts){const raw=69+12*Math.log2(hz/a);history.push(raw);if(history.length>3)history.shift();const m=history.slice().sort((x,y)=>x-y)[Math.floor(history.length/2)],rounded=Math.round(m),c=(m-rounded)*100;lastHeard=rounded;lastGood=ts;if($('scoreDialog').open && active && phase==='answer') $('scorePitch').textContent=displayFull(rounded)+' · '+(c>0?'+':'')+Math.round(c)+' cents';if(mode==='piano')$('feedbackTitle').textContent=M.match(m,selected,false,Number($('tolerance').value))?'Coincide con tu nota':'Tu nota: '+displayFull(selected);$('feedbackNote').textContent=displayFull(rounded);$('cents').textContent=(c>0?'+':'')+Math.round(c)+' cents';$('needle').style.left=(50+Math.max(-50,Math.min(50,c))*.95)+'%';$('needle').style.opacity=1;$('tunerDetail').textContent=hz.toFixed(1)+' Hz · piano '+full(rounded)+' · '+(Math.abs(c)<=Number($('tolerance').value)?'Afinada':c<0?'Sube un poco':'Baja un poco');for (const [midi, key] of pianoKeys) key.classList.toggle('heard', midi === rounded);if(mode==='tuner' && selected !== rounded)setNote(rounded);matched(m,ts)}
function micHasSignal() {
  return micOn && !micTrack?.muted && ctx?.state === 'running';
}
function micSignalChanged() {
  if (!micOn) return;
  const listening = micHasSignal();
  $('micStatus').classList.toggle('on', listening);
  $('micStatusText').textContent = listening ? 'Escuchando' : 'Micrófono en pausa';
  if (!listening) {
    clearReadout();
    releaseFrames = 0;
  }
}
function cancelMicPoll() {
  cancelAnimationFrame(raf);
  clearTimeout(micTimer);
}
function pollMic() {
  if (!micOn) return;
  if (document.hidden) micTimer = setTimeout(() => tick(performance.now()), 75);
  else raf = requestAnimationFrame(tick);
}
function tick(ts) {
  pollMic();
  if (!micHasSignal() || ts - lastFrame < 70) return;
  if (lastFrame && ts - lastFrame > 250) {
    clearReadout();
    releaseFrames = 0;
  }
  lastFrame = ts;
  if (ts < muteUntil) {
    clearReadout();
    $('feedbackTitle').textContent = 'Escuchando la referencia…';
    return;
  }
  $('feedbackTitle').textContent = 'Afinación en directo';
  analyser.getFloatTimeDomainData(data);
  const hz = M.pitch(data, ctx.sampleRate);
  if (hz) readPitch(hz, ts);
  else {
    goodSince = 0;
    goodFrames = 0;
    history = [];
    $('holdProgress').value = 0;
    if (active && phase === 'answer') registerRelease();
    if (ts - lastGood > 450) clearReadout();
  }
}
function stopMic() {
  micGeneration++;
  pending = micOn = reconnectMic = false;
  cancelMicPoll();
  source?.disconnect();
  analyser?.disconnect();
  stream?.getTracks().forEach(track => track.stop());
  stream = micTrack = source = analyser = null;
  $('mic').disabled = false;
  $('mic').textContent = 'Activar micrófono';
  $('mic').setAttribute('aria-pressed', 'false');
  $('micStatus').classList.remove('on');
  $('micStatusText').textContent = 'Micrófono apagado';
  $('feedbackTitle').textContent = 'Afinación en directo';
  clearReadout();
  if (active && phase === 'answer') {
    awaitingAttack = false;
    displayAnswer();
  }
}
function micEnded() {
  // Browser or hardware interruptions can end an already granted audio track.
  stopMic();
  reconnectMic = document.hidden;
  $('message').textContent = 'Se interrumpió el micrófono.';
}
async function startMic() {
  if (pending || micOn) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    $('message').textContent = 'Abre la web en una pestaña con HTTPS para usar el micrófono.';
    return;
  }
  const acPromise = audio(), token = ++micGeneration;
  pending = true;
  $('mic').disabled = true;
  $('mic').textContent = 'Permitiendo…';
  $('message').textContent = '';
  try {
    const newStream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if (token !== micGeneration) {
      newStream.getTracks().forEach(track => track.stop());
      return;
    }
    stream = newStream;
    const ac = await acPromise;
    if (token !== micGeneration) return;
    if (!ac) throw Error('audio');
    micTrack = stream.getAudioTracks()[0];
    if (!micTrack || micTrack.readyState === 'ended') throw Error('microphone');
    source = ac.createMediaStreamSource(stream);
    analyser = ac.createAnalyser();
    analyser.fftSize = 4096;
    source.connect(analyser);
    data = new Float32Array(analyser.fftSize);
    micOn = true;
    lastFrame = 0;
    $('mic').textContent = 'Apagar micrófono';
    $('mic').setAttribute('aria-pressed', 'true');
    for (const event of ['mute', 'unmute']) micTrack.addEventListener(event, micSignalChanged);
    micTrack.addEventListener('ended', () => {
      if (token === micGeneration) micEnded();
    }, {once: true});
    micSignalChanged();
    clearReadout();
    pollMic();
    if (active && phase === 'answer') {
      awaitingAttack = false;
      displayAnswer();
    }
  } catch (error) {
    if (token !== micGeneration) return;
    stopMic();
    $('message').textContent = error.name === 'NotAllowedError' ? 'Permite el micrófono para verificar la afinación.'
      : error.name === 'NotFoundError' ? 'No se ha encontrado un micrófono.' : 'No se pudo iniciar el micrófono.';
  } finally {
    if (token === micGeneration) {
      pending = false;
      $('mic').disabled = false;
    }
  }
}
function changeMode(nextMode) {
  if (mode === nextMode) return;
  stopSongPreview();
  if (active) idle();
  silence();
  stopPiano();
  if (!$('pianoOptions').hidden) $('soundOptions').click();
  mode = nextMode;
  $('app').dataset.view = mode;
  document.querySelectorAll('[data-mode]').forEach(tab => {
    const on = tab.dataset.mode === mode;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  for (const name of ['practice', 'piano', 'tuner']) $(name).hidden = name !== mode;
  const tuner = mode === 'tuner';
  $('tunerDetail').hidden = !tuner;
  const target = tuner ? $('tunerMeter') : $('notePanel');
  target.append($('feedback'),$('tunerDetail'),$('message'));
  if (tuner) {
    $('tunerReference').textContent = 'La4 = ' + a + ' Hz';
    setNote(null);
  } else {
    if (mode === 'piano') {
      if (!pianoKeys.size) buildKeyboard();
      labelKeyboard();
      sizeKeyboard();
      setNote(pianoSelected);
    } else {
      const song = selectedSong();
      const firstNote = song ? song.phrases[phraseChoice].notes[0] : planned()[0][0];
      setNote(sequence.at(-1)?.at(-1) ?? firstNote);
      if (song && phase === 'idle') songReady();
      phrases();
    }
  }
  $('feedbackTitle').textContent = 'Afinación en directo';
  $('message').textContent = '';
  clearReadout();
}
$('start').onclick = startOrResume;
$('previewSong').onclick = previewSong;
const dockMetronome = initMetronome();
$('scoreDialog').addEventListener('close', () => dockMetronome($('metroHome')));
$('expandScore').onclick = openScore;
$('closeScore').onclick = () => $('scoreDialog').close();
$('scoreListen').onclick = previewSong;
$('scorePractice').onclick = startOrResume;
$('scoreNext').onclick = () => moveNote(1);
$('scorePrev').onclick = () => moveNote(-1);
$('scoreStop').onclick = idle;
$('songSpeed').onchange = updateSongTools;
$('songPhrase').onchange = () => {
  phraseChoice = Number($('songPhrase').value);
  if (active) { index = phraseChoice; next(); }
  else {
    phase = 'idle';
    setNote(selectedSong().phrases[phraseChoice].notes[0]);
    songReady();
    phrases();
  }
};
$('previousNote').onclick = () => moveNote(-1);
$('nextNote').onclick = () => moveNote(1);
$('stop').onclick=idle;$('replay').onclick=()=>{if(active)reference()};$('repeatNote').onclick=()=>playPianoNote(pianoSelected);$('mic').onclick=()=>micOn?stopMic():startMic();$('exercise').onchange=idle;$('valveGroup').onchange=idle;
$('lower').onclick = () => panKeyboard(-1);
$('higher').onclick = () => panKeyboard(1);
$('zoomOut').onclick = () => zoomKeyboard(-1);
$('zoomIn').onclick = () => zoomKeyboard(1);
$('pianoScroll').addEventListener('scroll', updateVisibleRange);
window.addEventListener('resize', () => { if (mode === 'piano') sizeKeyboard(); });
$('reference').onchange=()=>{const v=Number($('reference').value);a=Number.isFinite(v)?Math.min(450,Math.max(430,v||440)):440;$('reference').value=a;$('tunerReference').textContent='La4 = '+a+' Hz';history=[];goodSince=0;goodFrames=0};$('tolerance').onchange=()=>{goodSince=0;goodFrames=0};
document.querySelectorAll('[data-mode]').forEach((t,i)=>{t.onclick=()=>changeMode(t.dataset.mode);t.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=[...document.querySelectorAll('[data-mode]')],j=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowRight'?1:2))%3;changeMode(tabs[j].dataset.mode);tabs[j].focus()}});
document.addEventListener('keydown', e => {
  if (mode !== 'piano' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  const letter = letterOf(e);
  const entry = [...keyboardMap()].find(([,key]) => key === letter);
  if (!entry || e.isComposing) return;
  const [midi] = entry;
  e.preventDefault();
  playPianoNote(midi,e.code || letter);
  revealPianoKey(midi);
});
function suspendPractice() {
  stopPiano();
  stopSongPreview();
  pausePractice();
  silence();
  if (micOn || pending || reconnectMic) stopMic();
}
document.addEventListener('visibilitychange', () => {
  cancelMicPoll();
  clearReadout();
  lastFrame = 0;
  releaseFrames = 0;
  if (document.hidden) {
    stopPiano();
    saveCheckpoint();
    releaseScreen();
  } else {
    if (phase !== 'paused') clearCheckpoint();
    keepScreenAwake();
    if (reconnectMic || (micOn && (micTrack.readyState === 'ended' || ctx.state === 'closed'))) {
      stopMic();
      startMic();
      return;
    }
    if ((micOn || pending || active) && ctx && ctx.state !== 'running') audio();
  }
  pollMic();
});
window.addEventListener('pagehide', suspendPractice);
function syncSoundSwitch() {
  const brass = $('sound').value === 'brass';
  const button = $('soundToggle');
  const label = brass ? 'Sonido de trompeta. Cambiar a piano' : 'Sonido de piano. Cambiar a trompeta';
  button.setAttribute('aria-checked',String(brass));
  button.setAttribute('aria-label',label);
  button.title = label;
  button.innerHTML = '<span class="switch-option'+(brass?' chosen':'')+'" aria-hidden="true">🎺</span><span class="switch-track" aria-hidden="true"><i></i></span><span class="switch-option'+(brass?'':' chosen')+'" aria-hidden="true">🎹</span>';
}
const preferenceIds=['sound','volume','reference','tolerance','exercise','response','valveGroup','pianoSound','pianoDuration','pianoLayout'];
function savePreferences(){try{localStorage.setItem('trompeta-preferences',JSON.stringify({...Object.fromEntries(preferenceIds.map(k=>[k,$(k).value])),concertView,switchDefaults:1,holdDefault:true}))}catch{}}
try{const saved=JSON.parse(localStorage.getItem('trompeta-preferences')||'{}');
  // The earlier app saved its one-second default even on visits to Practice.
  if (!saved.holdDefault && saved.pianoDuration === '1') saved.pianoDuration = 'hold';
  concertView=saved.concertView===true;for(const id of preferenceIds)if(saved[id]!==undefined){const el=$(id);el.value=String(saved[id]);if(!el.value)el.value=el.tagName==='SELECT'?el.options[0].value:id==='volume'?'60':'440'}if(saved.switchDefaults!==1){$('response').value='trumpet';$('sound').value='brass'}a=Math.min(450,Math.max(430,Number($('reference').value)||440));$('reference').value=a}catch{$('response').value='trumpet';$('sound').value='brass'}
$('response').addEventListener('change',()=>{goodSince=0;goodFrames=0;history=[]});
for(const id of preferenceIds)$(id).addEventListener('change',()=>{syncSoundSwitch();savePreferences()});
$('soundToggle').onclick = () => {
  $('sound').value = $('sound').value === 'brass' ? 'soft' : 'brass';
  $('sound').dispatchEvent(new Event('change',{bubbles:true}));
};
if (S.get(window.location?.hash.slice(1))) $('exercise').value = window.location.hash.slice(1);
for (const prefix of ['notation','reader']) {
  $(prefix+'Bb').onclick = () => setNotation(false);
  $(prefix+'C').onclick = () => setNotation(true);
}
$('holdProgress').max = P.longToneHoldMs;
syncNotation();syncSoundSwitch();savePreferences();idle(false);restorePausedPractice();
$('pianoVolume').value = $('volume').value;
for (const [source,other] of [['volume','pianoVolume'],['pianoVolume','volume']]) {
  $(source).addEventListener('input', () => {
    $(other).value = $(source).value;
    for (const voice of pianoVoices.values()) {
      if (voice.out) voice.out.gain.setTargetAtTime(Number($('volume').value)*.0018,ctx.currentTime,.01);
    }
    savePreferences();
  });
}

// Keep explanations available to keyboard and touch users as well as on hover.
const help = {
  bb: 'Si♭ muestra la nota escrita para tu trompeta. Cuando lees Do y lo tocas, en el piano suena Si♭.',
  concert: 'Do muestra el sonido real, como en el piano. Si aquí lees Do, en tu trompeta en Si♭ debes tocar Re.',
  notation: 'Elige Si♭ para leer la partitura de trompeta o Do para ver la nota que suena en el piano, un tono más baja. La digitación y el audio se mantienen.',
  valves: 'Pulsa solo los círculos oscuros. Usa el índice para el 1, el corazón para el 2 y el anular para el 3. «Al aire» o 0 significa que no pulsas ninguno.',
  cents: 'Un semitono tiene 100 cents. Apunta al centro, 0. Si la aguja está a la izquierda, sube un poco la nota. Si está a la derecha, bájala.',
  piano: 'En el ordenador, Z X C V B N M son las blancas graves y S D G H J las negras. Sigue con Q W E R T Y U y los números 2 3 5 6 7. Con «Hasta soltar», el piano se apaga poco a poco. La trompeta, el órgano y el tono puro se mantienen hasta que sueltes la tecla.',
  tempo: 'Los BPM son pulsos por minuto. A 60 BPM oyes un pulso por segundo. El acento marca el primer pulso de cada grupo.',
};
function explanation(key) {
  const song = selectedSong();
  if (key === 'piano' && !extendedKeys()) return 'Toca las blancas con A S D F G H J K y las negras con W E T Y U. Cambia a Ampliado para disponer de dos octavas. Las flechas cambian la octava y − o + ajustan el ancho.';
  if (key === 'pitch') {
    const pair = selected === null ? 'Do4 en la trompeta suena como Si♭3 en el piano.'
      : writtenNoteName(selected) + M.octave(selected+2) + ' en la trompeta suena como ' +
        concertNoteName(selected) + M.octave(selected) + ' en el piano.';
    return pair + ' Si♭ muestra la nota escrita y Do el sonido real. El número indica la octava. ♯ sube un semitono y ♭ lo baja.';
  }
  if (key === 'practice') return song
    ? 'Elige una frase y escucha cómo suena. Al practicar, repite las notas en orden. Los números bajo el pentagrama indican los pistones y el 0 significa al aire.'
    : P.guided($('exercise').value)
      ? 'Escucha cada paso y repítelo en orden. El micrófono comprueba la afinación. También puedes avanzar con Siguiente. Los pasos afinados se marcan en verde.'
      : 'Escucha la nota e imítala. Puedes avanzar con Siguiente o activar el micrófono para comprobar la afinación.';
  if (key === 'song') return ($('exercise').value === 'manisero'
    ? 'Son cubano de Moisés Simons. Ocho compases del tema en Fa de concierto y cuatro de respuesta creados para practicar. Escucha a Louis Armstrong en Referencias. '
    : (song?.artist || 'Escucha la melodía') + '. ') + 'Baja el tempo al 50 % para escuchar a media velocidad sin cambiar las notas.';
  return help[key];
}
function initHints() {
  let current, hideTimer;
  function hide() {
    clearTimeout(hideTimer);
    if (!current) return;
    current.tip.hidden = true;
    current = null;
  }
  function deferHide() { hideTimer = setTimeout(hide, 160); }
  function place() {
    if (!current) return;
    const {trigger,tip} = current;
    const rect = trigger.getBoundingClientRect();
    const x = Math.max(10, Math.min(document.documentElement.clientWidth - tip.offsetWidth - 10,
      rect.left + (rect.width - tip.offsetWidth)/2));
    const y = rect.bottom + 8 + tip.offsetHeight > window.innerHeight - 10
      ? rect.top - tip.offsetHeight - 8 : rect.bottom + 8;
    tip.style.left = x + 'px';
    tip.style.top = Math.max(8, y) + 'px';
  }
  document.querySelectorAll('[data-help]').forEach((trigger,i) => {
    const tip = document.createElement('div');
    tip.id = 'hint-' + i;
    tip.className = 'hint';
    tip.hidden = true;
    tip.setAttribute('role','tooltip');
    tip.textContent = explanation(trigger.dataset.help);
    trigger.setAttribute('aria-describedby',tip.id);
    document.body.append(tip);
    function show() {
      clearTimeout(hideTimer);
      if (current?.trigger !== trigger) {
        hide();
        (trigger.closest('dialog') || document.body).append(tip);
        current = {trigger,tip};
      }
      tip.textContent = explanation(trigger.dataset.help);
      tip.hidden = false;
      place();
    }
    trigger.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
    trigger.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') deferHide(); });
    trigger.addEventListener('focus', () => { if (trigger.matches(':focus-visible')) show(); });
    trigger.addEventListener('blur', () => { if (current?.trigger === trigger) hide(); });
    if (trigger.classList.contains('info')) {
      let closeOnClick = false;
      trigger.addEventListener('pointerdown', e => {
        closeOnClick = e.pointerType !== 'mouse' && current?.trigger === trigger;
      });
      trigger.addEventListener('click', e => {
        if (e.detail && closeOnClick) hide();
        else show();
      });
    }
    tip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
    tip.addEventListener('pointerleave',deferHide);
  });
  document.addEventListener('keydown', e => {
    if (current && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
  },true);
  document.addEventListener('pointerdown', e => {
    if (current && !current.trigger.contains(e.target) && !current.tip.contains(e.target)) hide();
  });
  document.addEventListener('close',hide,true);
  document.addEventListener('scroll',hide,true);
  window.addEventListener('resize',hide);
}

updateSoundSummary();
initHints();
})();
