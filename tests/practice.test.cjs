const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
require('../docs/music.js');require('../docs/songs.js');require('../docs/practice.js');const {Music:M,Practice:P,Songs:S}=globalThis;
const written=type=>P.build(type).map(p=>p.map(m=>m+2));
assert.deepEqual(written('pairs-up'),[[67],[67,69],[69,71],[71,72],[72,74],[74,76],[76,77],[77,79]]);
assert.deepEqual(written('pairs-down'),[[67],[67,65],[65,64],[64,62],[62,60],[60,59],[59,57],[57,55]]);
for(const [mode,dir,end] of [['chromatic-up',1,79],['chromatic-down',-1,60]]){const seq=written(mode);assert.deepEqual(seq[0],[67]);assert.equal(seq.at(-1).at(-1),end);for(const pair of seq.slice(1))assert.equal(pair[1]-pair[0],dir)}
const practicePage = fs.readFileSync('docs/index.html', 'utf8');
for (const [mode, step] of [['whole-tone-round-trip', 2], ['chromatic-round-trip', 1]]) {
  assert.match(practicePage, new RegExp(`<option value="${mode}"[ >]`));
  assert.ok(P.guided(mode));
  const seq = written(mode);
  const peak = 12 / step;
  assert.equal(seq.length, 2 * peak + 1);
  assert.deepEqual(seq[0], [67]);
  assert.equal(seq[peak].at(-1), 79);
  assert.equal(seq.at(-1).at(-1), 67);
  for (let i = 1; i < seq.length; i++) {
    const [from, to] = seq[i];
    assert.equal(from, seq[i - 1].at(-1));
    assert.equal(to - from, i <= peak ? step : -step);
  }
}
for (const [mode, notes] of [
  ['five-note-round-trip', [60, 62, 64, 65, 67, 65, 64, 62, 60]],
  ['major-round-trip', [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]],
  ['major-arpeggio', [60, 64, 67, 72, 67, 64, 60]],
]) {
  assert.ok(P.guided(mode));
  assert.deepEqual(written(mode).map(phrase => phrase.at(-1)), notes);
}
assert.deepEqual(written('major-thirds'), [[60,64],[62,65],[64,67],[65,69],[67,71],[69,72]]);
assert.deepEqual(written('long-tones'), [[60],[62],[64],[65],[67]]);
const cumulativeSequence = written('cumulative-chromatic');
assert.deepEqual(cumulativeSequence.slice(0, 4), [[67], [67,68], [67,68,69], [67,68,69,70]]);
assert.deepEqual(cumulativeSequence.at(-1), Array.from({length: 13}, (_, i) => 67 + i));
assert.ok(P.guided('cumulative-chromatic'));
for(const [group,notes] of Object.entries(P.groups)){for(const n of notes)assert.equal(M.fingers[n],group);const seq=P.build('harmonics',group);assert.deepEqual(seq[0],[notes[0]-2]);assert.equal(seq.at(-1).at(-1),notes[0]-2);for(const phrase of seq)for(const n of phrase)assert.equal(M.fingers[n+2],group)}
// Check both readings and both ends of the random index range.
for (const random of [() => 0, () => 0.999999, Math.random]) {
 const round = P.build('random-chromatic', '', random);
 assert.equal(round.length, 5);
 assert.ok(round.every(step => step.length === 1));
 const notes = round.flat();
 assert.equal(new Set(notes).size, 5);
 for (const midi of notes) assert.ok(Object.hasOwn(M.fingers, midi + 2));
 for (const offset of [0, 2]) {
   const names = notes.map(midi => M.name(midi + offset));
   assert.ok(names.some(name => name.includes('♯')));
   assert.ok(names.some(name => name.includes('♭')));
   assert.ok(names.some(name => !/[♯♭]/.test(name)));
 }
 assert.ok(P.build('random', '', random).flat().every(midi => !/[♯♭]/.test(M.name(midi + 2))));
}
assert.deepEqual(P.build('harmonics')[1],[58,65]);
assert.deepEqual(P.build('lloraras').slice(0,2),[[57,60,59,62,64,64],[62,64,65,69,68,64]]);
assert.deepEqual(P.build('gardenias')[0],[69,64,65,68,69,68,69,65,61]);
for(const id of ['lloraras','gardenias','manisero'])for(const phrase of S.get(id).phrases){
 assert.ok(phrase.notes.length>2);
 for(const note of phrase.notes)assert.ok(Object.hasOwn(M.fingers,note+2));
}
assert.equal(S.get('lloraras').phrases[0].events.at(-1).beats,2.5);
assert.equal(S.get('lloraras').barCount,16);
assert.equal(S.get('gardenias').barCount,17);
assert.ok(P.guided('manisero'));
assert.equal(S.get('manisero').barCount,12);
assert.equal(P.build('manisero').length,6);
assert.deepEqual(P.build('manisero')[2],[69,72,64,62,62,60]);
assert.equal(S.get('manisero').phrases[2].events[2].beats,3);
for(const id of ['lloraras','gardenias','manisero']){
 const song=S.get(id);
 let beat=0;
 for(const phrase of song.phrases){
   assert.equal(phrase.startBeat,beat);
   assert.deepEqual(phrase.events.filter(event=>event.midi!==null).map(event=>event.midi),phrase.notes);
   for(const event of phrase.events){assert.equal(event.start,beat);beat+=event.beats}
   assert.equal(phrase.endBeat,beat);
 }
 assert.equal(beat,song.barCount*4);
}
function harness(micAvailable=true, {session = new Map(), wakeLock} = {}){
 let now=1000,nextId=1;const timers=new Map(),events={},pageEvents={},windowEvents={};
 let currentTrack, context, micRequests=0, micStops=0;
 class El{constructor(id){this.id=id;this.value='';this.disabled=false;this.hidden=false;this.style={};this.dataset={};this.children=[];this.tagName='SELECT';this.textContent='';this.classList={toggle(){},add(){},remove(){}};this.options=[{value:''}]}append(n){this.children.push(n)}replaceChildren(){this.children=[]}setAttribute(){}addEventListener(type,cb){(events[this.id+type]||=[]).push(cb)}}
 const ids=[...fs.readFileSync('docs/index.html','utf8').matchAll(/id="([^"]+)"/g)].map(x=>x[1]),els=Object.fromEntries(ids.map(id=>[id,new El(id)]));
 Object.entries({exercise:'pairs-up',response:'trumpet',valveGroup:'',sound:'soft',volume:'60',reference:'440',tolerance:'25'}).forEach(([k,v])=>els[k].value=v);
 const audioNode=()=>({gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){}},frequency:{},connect(){return this},disconnect(){},start(){},stop(){}});
 class AudioContext{constructor(){this.state='running';this.currentTime=0;this.sampleRate=48000;context=this}addEventListener(){}async resume(){this.state='running'}createGain(){return audioNode()}createOscillator(){return audioNode()}createMediaStreamSource(){return audioNode()}createAnalyser(){return {...audioNode(),getFloatTimeDomainData(){}}}}
 class Track extends EventTarget {
   readyState = 'live';
   muted = false;
   stop() { this.readyState = 'ended'; micStops++; }
 }
 const c={console,Float32Array,Math,performance:{now:()=>now},AudioContext,Music:M,Practice:P,Songs:S,document:{getElementById:id=>els[id],createElement:()=>new El(''),createElementNS:()=>new El(''),querySelectorAll:()=>[],addEventListener(type, cb){pageEvents[type]=cb},activeElement:{tagName:'BODY'}},navigator:{wakeLock,mediaDevices:{getUserMedia:async()=>{if(!micAvailable){const e=Error();e.name='NotAllowedError';throw e}micRequests++; const track = currentTrack = new Track();return {getTracks:()=>[track],getAudioTracks:()=>[track]}}}},localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:key=>session.get(key),setItem:(key,value)=>session.set(key,value),removeItem:key=>session.delete(key)},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout:(fn,ms)=>{const id=nextId++;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),addEventListener(type, cb){windowEvents[type]=cb}};
 c.initMetronome = () => () => {};
 c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('docs/app.js','utf8').replace(/\}\)\(\);\s*$/,`window.test={keyboardMap,pianoKeys,pianoVoices,playPianoNote,releasePianoKey,stopPiano,begin,matched,readPitch,reference,idle,stopMic,startMic,registerRelease,get:()=>({active,phase,index,answerPos,selected,scored:scoredNotes.size,sequence,strict,micOn,awaitingAttack})};})();`),c);
 return {els,t:c.test,async flush(){await Promise.resolve();await Promise.resolve();await Promise.resolve()},async timer(){const [id,v]=timers.entries().next().value||[];assert.ok(v,'expected timer');timers.delete(id);now+=v.ms;v.fn();await this.flush()},feed(midi,cents=0,frames=14){for(let i=0;i<frames;i++){now+=75;c.test.readPitch(M.frequency(midi)*2**(cents/1200),now)}},visibility(hidden){c.document.hidden=hidden;pageEvents.visibilitychange()},pagehide(){windowEvents.pagehide()},get track(){return currentTrack},get context(){return context},
 get micRequests(){return micRequests},get micStops(){return micStops},get now(){return now},set now(v){now=v}};
}
(async()=>{
 const piano = harness();
 const {t,els} = piano;
 els.pianoLayout.value = 'es';
 const keys = t.keyboardMap();
 assert.equal(keys.size,32);
 assert.deepEqual([...Array(32)].map((_,i)=>keys.get(i+48)).join(''),"zsxdcvgbhnjmq2w3er5t6y7ui9o0p`¡+");
 els.pianoLayout.value = 'us';
 assert.equal(t.keyboardMap().get(79),']');
 els.pianoLayout.value = 'classic';
 assert.equal(t.keyboardMap().get(60),'a');
 assert.equal(t.keyboardMap().get(72),'k');
 els.pianoSound.value = 'sine';
 els.pianoDuration.value = 'hold';
 for (const midi of [60,64,67]) t.pianoKeys.set(midi, new els.start.constructor('key'));
 await Promise.all([t.playPianoNote(60,'a'),t.playPianoNote(64,'d'),t.playPianoNote(67,'g')]);
 assert.equal(t.pianoVoices.size,3);
 t.releasePianoKey('g');
 assert.equal(t.get().selected,64);
 assert.deepEqual([...t.pianoVoices.keys()],['a','d']);
 t.stopPiano();
 assert.equal(t.pianoVoices.size,0);
 for (const timbre of ['soft','brass','organ','sine']) {
   els.pianoSound.value = timbre;
   await t.playPianoNote(60,'a');
   const note = t.pianoVoices.get('a');
   assert.equal(note.seconds,0);
   assert.equal(note.timer,undefined);
   const stops = [];
   for (const osc of note.oscillators) osc.stop = time => stops.push(time);
   piano.context.currentTime += 3;
   t.releasePianoKey('a');
   assert.equal(stops.length,note.oscillators.length);
   assert.ok(stops.every(time => time > piano.context.currentTime && time < piano.context.currentTime + .25));
   assert.equal(t.pianoVoices.size,0);
 }
 els.pianoDuration.value = '2';
 await t.playPianoNote(60,'a');
 t.releasePianoKey('a');
 assert.equal(t.pianoVoices.size,1);
 const startTime = piano.now;
 await piano.timer();
 assert.equal(piano.now-startTime,2000);
 assert.equal(t.pianoVoices.size,0);
 console.log('Passed: ES/US and classic piano mappings, polyphony, independent release and fixed duration.');
 const cumulative = harness();
 cumulative.els.exercise.value = 'cumulative-chromatic';
 cumulative.els.exercise.onchange();
 await cumulative.t.begin(); await cumulative.flush(); await cumulative.timer();
 assert.match(cumulative.els.phaseSub.textContent, /0,22 s/);
 cumulative.feed(65, 50);
 assert.equal(cumulative.t.get().scored, 0, 'a neighboring semitone stays out of range');
 cumulative.feed(65, 40, 4);
 assert.equal(cumulative.t.get().scored, 0, 'a quick pitch change still needs stable frames');
 cumulative.feed(65, 40, 1);
 assert.equal(cumulative.t.get().scored, 1, 'a short note at 40 cents passes digitación');

 let requests = 0, releases = 0;
 const wakeLock = {async request(type) {
   assert.equal(type, 'screen');
   requests++;
   return {released: false, addEventListener() {}, async release() { releases++; }};
 }};
 const session = new Map();
 const interrupted = harness(true, {session, wakeLock});
 await interrupted.t.begin(); await interrupted.flush(); await interrupted.timer();
 assert.equal(interrupted.els.screenAwake.hidden, false);
 interrupted.feed(65);
 await interrupted.timer(); await interrupted.timer(); await interrupted.timer();
 interrupted.feed(65);
 assert.equal(interrupted.t.get().answerPos, 1);
 const track = interrupted.track;
 interrupted.visibility(true);
 assert.equal(interrupted.t.get().phase, 'answer');
 assert.equal(interrupted.t.get().micOn, true);
 assert.equal(interrupted.micStops, 0);
 assert.equal(interrupted.els.screenAwake.hidden, true);
 assert.equal(releases, 1);
 interrupted.context.state = 'interrupted';
 track.muted = true;
 track.dispatchEvent(new Event('mute'));
 assert.equal(interrupted.els.micStatusText.textContent, 'Micrófono en pausa');
 interrupted.visibility(false);
 await interrupted.flush();
 assert.equal(interrupted.context.state, 'running');
 track.muted = false;
 track.dispatchEvent(new Event('unmute'));
 assert.equal(interrupted.els.micStatusText.textContent, 'Escuchando');
 assert.equal(interrupted.track, track, 'the same mic returns without a permission request');
 assert.equal(interrupted.micRequests, 1);
 assert.equal(interrupted.t.get().answerPos, 1);
 assert.equal(interrupted.t.get().scored, 2);
 assert.equal(interrupted.els.screenAwake.hidden, false);

 interrupted.visibility(true);
 track.readyState = 'ended';
 track.dispatchEvent(new Event('ended'));
 assert.equal(interrupted.t.get().micOn, false);
 interrupted.visibility(false);
 await interrupted.flush();
 assert.equal(interrupted.micRequests, 2, 'return reacquires a track ended by the browser');
 assert.equal(interrupted.t.get().micOn, true);
 assert.equal(interrupted.t.get().answerPos, 1);
 interrupted.pagehide();
 assert.equal(interrupted.t.get().phase, 'paused', 'leaving the page still saves progress and releases the mic');
 assert.equal(interrupted.t.get().micOn, false);

 const restored = harness(true, {session, wakeLock});
 assert.equal(restored.t.get().phase, 'paused');
 assert.equal(restored.els.start.textContent, 'Continuar');
 assert.equal(restored.t.get().scored, 2);
 assert.equal(restored.t.get().selected, 67);
 await restored.els.start.onclick(); await restored.flush(); await restored.timer();
 assert.equal(restored.t.get().phase, 'answer');
 assert.equal(restored.t.get().index, 1);
 assert.equal(restored.t.get().answerPos, 1);
 assert.equal(restored.t.get().micOn, true);
 assert.equal(requests, 4);
 restored.t.idle();
 assert.equal(releases, 4);
 assert.equal(session.size, 0);
 const longTones = harness();
 longTones.els.exercise.value = 'long-tones';
 longTones.els.exercise.onchange();
 await longTones.t.begin(); await longTones.flush(); await longTones.timer();
 assert.equal(longTones.els.openExercises.disabled, true);
 assert.match(longTones.els.phaseSub.textContent, /3 s/);
 assert.equal(longTones.els.holdProgress.hidden, false);
 longTones.feed(58); longTones.feed(58);
 assert.equal(longTones.t.get().scored, 0, 'two seconds do not pass a long tone');
 assert.ok(longTones.els.holdProgress.value > 0);
 longTones.feed(59);
 assert.equal(longTones.els.holdProgress.value, 0, 'detuning clears the hold timer');
 longTones.feed(58); longTones.feed(58); longTones.feed(58);
 assert.equal(longTones.t.get().scored, 1);
 assert.equal(longTones.els.holdProgress.hidden, true);
 longTones.t.idle();
 assert.equal(longTones.els.openExercises.disabled, false);
 const chromatic = harness();
 chromatic.els.exercise.value = 'random-chromatic';
 chromatic.els.exercise.onchange();
 const firstTarget = chromatic.t.get().selected;
 await chromatic.t.begin(); await chromatic.flush();
 assert.equal(chromatic.t.get().selected, firstTarget, 'the preview and first reference agree');
 await chromatic.timer();
 chromatic.els.nextNote.onclick(); await chromatic.flush(); await chromatic.timer();
 chromatic.els.previousNote.onclick(); await chromatic.flush(); await chromatic.timer();
 assert.equal(chromatic.t.get().selected, firstTarget, 'going back retains the same random target');
 chromatic.t.idle();
 for (const sign of [-1,1]) {
   const beginner = harness();
   beginner.els.tolerance.value = '40';
   await beginner.t.begin(); await beginner.flush(); await beginner.timer();
   beginner.feed(65,sign * 41);
   assert.equal(beginner.t.get().scored,0);
   beginner.feed(65,sign * 39);
   assert.equal(beginner.t.get().scored,1);
   beginner.t.idle();
 }
 const notation=harness();
 await notation.t.begin();await notation.flush();await notation.timer();
 const fingering=notation.els.fingering.textContent;
 notation.els.notationC.onclick();
 assert.match(notation.els.writtenNote.innerHTML,/^Fa/);
 assert.match(notation.els.phaseSub.textContent,/Fa4/);
 assert.equal(notation.els.fingering.textContent,fingering);
 assert.equal(notation.t.get().selected,65);
 notation.feed(65);
 assert.equal(notation.t.get().scored,1,'concert pitch uses the original audio target');
 notation.els.notationBb.onclick();
 assert.match(notation.els.writtenNote.innerHTML,/^Sol/);
 notation.t.idle();
 const h=harness();await h.t.begin();await h.flush();assert.equal(h.t.get().phase,'reference');assert.equal(h.t.get().selected,65);h.feed(65);assert.equal(h.t.get().scored,0,'reference audio must not pass');await h.timer();assert.equal(h.t.get().phase,'answer');assert.equal(h.els.previousNote.disabled,true,'cannot go before first note');assert.equal(h.els.nextNote.disabled,false,'manual progression is available');
 h.feed(66);h.feed(77);h.feed(65,40);assert.equal(h.t.get().index,0,'wrong note, wrong octave, or detuning must wait');
 h.feed(65);assert.equal(h.t.get().phase,'success');await h.timer();await h.timer();await h.timer();assert.equal(h.t.get().index,1);assert.equal(h.t.get().phase,'answer');
 h.feed(67);assert.equal(h.t.get().answerPos,0,'second note played first must not advance');h.feed(65);assert.equal(h.t.get().answerPos,1);assert.equal(h.t.get().selected,67);assert.equal(h.t.get().phase,'answer');h.feed(65);assert.equal(h.t.get().answerPos,1);h.feed(67);assert.equal(h.t.get().phase,'success');
 await h.timer();await h.timer();await h.timer();h.feed(67);assert.equal(h.t.get().answerPos,1);await h.t.reference();await h.timer();await h.timer();assert.equal(h.t.get().answerPos,0,'replay restarts entire pair');
 h.t.stopMic();assert.equal(h.els.nextNote.disabled,false);assert.equal(h.t.get().index,2);await h.t.startMic();
 // Complete the remaining exercise automatically with correct ordered answers.
 while(h.t.get().active){if(h.t.get().phase==='answer'){const pos=h.t.get().answerPos,target=h.t.get().selected;h.feed(target);assert.ok(h.t.get().answerPos!==pos||h.t.get().phase==='success')}else await h.timer()}
 assert.equal(h.t.get().phase,'complete');assert.equal(h.t.get().scored,15);
 const canceled=harness();const request=canceled.t.begin();canceled.t.idle();await request;await canceled.flush();assert.equal(canceled.t.get().active,false,'cancel pending mic must not begin playback');assert.equal(canceled.t.get().micOn,false);
 const denied=harness(false);
 await denied.t.begin();await denied.flush();await denied.timer();
 assert.equal(denied.t.get().phase,'answer','permission denial still allows practice');
 assert.match(denied.els.message.textContent,/Permite/);
 denied.els.nextNote.onclick();await denied.flush();
 assert.equal(denied.t.get().index,1);
 denied.els.nextNote.onclick();await denied.flush();await denied.timer();
 assert.equal(denied.t.get().answerPos,1,'manual next moves to the second note of the pair');
 assert.equal(denied.t.get().selected,67);
 denied.els.previousNote.onclick();await denied.flush();await denied.timer();
 assert.equal(denied.t.get().answerPos,0);
 assert.equal(denied.t.get().selected,65);
 denied.els.previousNote.onclick();await denied.flush();await denied.timer();
 assert.equal(denied.t.get().index,0);
 assert.equal(denied.els.previousNote.disabled,true);
 while(denied.t.get().active) denied.els.nextNote.onclick();
 await denied.flush();
 assert.equal(denied.t.get().phase,'complete');
 assert.equal(denied.t.get().scored,0,'manual movement does not score as tuning');
 assert.equal(denied.els.phaseSub.textContent,'0 de 15 notas afinadas');
 const race=harness();await race.t.begin();await race.flush();await race.timer();
 race.feed(65);
 assert.equal(race.t.get().phase,'success');
 race.els.nextNote.onclick();await race.flush();await race.timer();await race.timer();
 assert.equal(race.t.get().index,1,'manual navigation cancels the pending automatic move');
 assert.equal(race.t.get().answerPos,0);

 const legacy=harness();legacy.els.exercise.value='first';await legacy.t.begin();await legacy.flush();await legacy.timer();assert.equal(legacy.els.nextNote.disabled,false,'old manual modes preserved');legacy.els.nextNote.onclick();await legacy.flush();await legacy.timer();legacy.els.previousNote.onclick();await legacy.flush();await legacy.timer();assert.equal(legacy.t.get().selected,58);legacy.t.idle();
 const song=harness();song.els.exercise.value='lloraras';song.els.exercise.onchange();
 await song.t.begin();await song.flush();
 assert.equal(song.t.get().phase,'reference');song.feed(57);assert.equal(song.t.get().scored,0);
 while(song.t.get().phase==='reference')await song.timer();
 song.feed(57,46);assert.equal(song.t.get().answerPos,0);
 song.feed(57,35);assert.equal(song.t.get().answerPos,1,'song is more tolerant than the scale');
 song.feed(60);song.feed(59);song.feed(62);song.feed(64);
 assert.equal(song.t.get().answerPos,5);assert.equal(song.t.get().awaitingAttack,true);
 song.feed(64);assert.equal(song.t.get().scored,5,'sustaining cannot score both repeated targets');
 song.t.registerRelease();song.t.registerRelease();song.feed(64);
 assert.equal(song.t.get().phase,'success');assert.equal(song.t.get().scored,6);
 await song.timer();while(song.t.get().phase==='reference')await song.timer();
 song.els.nextNote.onclick();await song.flush();await song.timer();assert.equal(song.t.get().answerPos,1);
 song.els.previousNote.onclick();await song.flush();await song.timer();assert.equal(song.t.get().answerPos,0);
 console.log('Passed: scale/chromatic phrases, all valve groups, ordered pitch validation, octave/tolerance rejection, complete auto-progression, replay, manual note navigation, timers, microphone recovery/denial/cancel, legacy manual mode, song excerpts, wider pitch tolerance and repeated notes.');
})().catch(e=>{console.error(e);process.exitCode=1});
