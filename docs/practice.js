(function(root){'use strict';
const groups={'':[60,67,72,76,79],'2':[59,66,71,75,78],'1':[58,65,70,74,77],'12':[57,64,69,73],'23':[56,63,68],'13':[55,62],'123':[54,61]};
const cMajor = [60, 62, 64, 65, 67, 69, 71, 72];
const fiveNotes = cMajor.slice(0, 5);
const guided=type=>!!root.Songs?.get(type)||['pairs-up','pairs-down','chromatic-up','chromatic-down','whole-tone-round-trip','chromatic-round-trip','five-note-round-trip','major-round-trip','major-arpeggio','major-thirds','long-tones','cumulative-chromatic','harmonics'].includes(type);
const longToneHoldMs = 3000;
function upAndBack(notes) {
  return [...notes, ...notes.slice(0, -1).reverse()];
}
function octaveUp(step) {
  return Array.from({length: 12 / step + 1}, (_, i) => 67 + i * step);
}
function randomChromaticRound(random) {
  // Written pitches from middle C to the next C on a B-flat trumpet.
  const pool = Array.from({length: 13}, (_, i) => 60 + i);
  const pick = pitches => pitches[Math.floor(random() * pitches.length)];
  const notes = [
    pick([61, 66]),      // Written Do♯ or Fa♯.
    pick([63, 68]),      // Written Mi♭ or La♭, displayed as a sharp in concert pitch.
    pick([60, 65, 72]),  // A written natural displayed as a flat in concert pitch.
  ];
  while (notes.length < 5) notes.push(pick(pool.filter(midi => !notes.includes(midi))));
  for (let i = notes.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [notes[i], notes[j]] = [notes[j], notes[i]];
  }
  return notes.map(midi => [midi - 2]);
}
function build(type,group='',random=Math.random){let notes;
if(type==='random-chromatic')return randomChromaticRound(random);
const song=root.Songs?.get(type);
if(song)return song.phrases.map(phrase=>phrase.notes.slice());
if(type==='pairs-up')notes=[67,69,71,72,74,76,77,79];
else if(type==='pairs-down')notes=[67,65,64,62,60,59,57,55];
else if(type==='chromatic-up')notes=octaveUp(1);
else if(type==='chromatic-down')notes=Array.from({length:8},(_,i)=>67-i);
else if(type==='whole-tone-round-trip')notes=upAndBack(octaveUp(2));
else if(type==='chromatic-round-trip')notes=upAndBack(octaveUp(1));
else if(type==='five-note-round-trip')notes=upAndBack(fiveNotes);
else if(type==='major-round-trip')notes=upAndBack(cMajor);
else if(type==='major-arpeggio')notes=upAndBack([60, 64, 67, 72]);
else if(type==='major-thirds')return cMajor.slice(0, -2).map((note, i) => [note - 2, cMajor[i + 2] - 2]);
else if(type==='long-tones')return fiveNotes.map(note => [note - 2]);
else if(type==='cumulative-chromatic') {
  const concertNotes = octaveUp(1).map(note => note - 2);
  return concertNotes.map((_, i) => concertNotes.slice(0, i + 1));
}
else if(type==='harmonics')notes=upAndBack(groups[group]||groups['']);
else{notes=type==='scale'?cMajor:type==='random'?Array.from({length:5},()=>cMajor[Math.min(7,Math.floor(random()*8))]):fiveNotes;return notes.map(n=>[n-2]);}
return [[notes[0]-2],...notes.slice(1).map((n,i)=>[notes[i]-2,n-2])];}
root.Practice={build,guided,groups,longToneHoldMs};
})(typeof window==='undefined'?globalThis:window);
