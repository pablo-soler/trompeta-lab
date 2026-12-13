(function (root) {
  'use strict';
  // Each bar is in concert pitch and quarter-note beats. A tie continues the
  // previous attack, even across a barline. Phrases share the same timeline
  // for listening, practice targets and notation.
  const rest = beats => [null, beats];
  const tie = (pitch, beats) => [pitch, beats, 'tie'];
  const eighths = (...notes) => notes.map(note => [note, .5]);
  const short = pitch => [pitch, 1, 'short'];
  const brassAnswer = [[64, 1], rest(.5), [64, .5], tie(64, 2)];
  const mambo = last => [
    [rest(.5), ...eighths(60, 62, 64, 65, 64, 62, last)],
    [tie(last, 4)]
  ];
  const gardeniasTheme = [[69, 1], ...eighths(64, 65, 68, 69, 68, 69)];
  // El manisero: first eight bars in concert F (written G), followed by
  // a four-bar brass response composed for this exercise.
  const call = [rest(1), [65,1], [60,1], [62,1]];
  const answer = [[64,.5], [62,.5], tie(62,.5), [62,.5], [60,1]];
  const streetCry = [rest(1), [69,1], [72,2]];
  const songs = {
    manisero: {
      title: 'El manisero', artist: 'Moisés Simons', section: 'Pregón y respuesta de metales',
      bpm: 120, video: 'WTveDmyftXU',
      source: 'https://media.virtualsheetmusic.com/dwnflpr/HL-18611.pdf',
      groups: [
        ['Entrada', call, [rest(1), ...answer]],
        ['Repite el motivo', call, [rest(1), ...answer]],
        ['Pregón', streetCry, [tie(72,1), ...answer]],
        ['Eco del pregón', streetCry, [tie(72,1), ...answer]],
        ['Metales · síncopa', [rest(.5), ...eighths(65,69,72), tie(72,1), [69,1]],
          [rest(.5), ...eighths(67,69,67), [64,1], [60,1]]],
        ['Metales · cierre', [rest(.5), ...eighths(65,69,72), tie(72,.5), ...eighths(69,67,64)],
          [[65,1], rest(.5), [60,.5], [65,2]]]
      ]
    },
    lloraras: {
      title: 'Llorarás', artist: 'Dimensión Latina', section: 'Entrada de metales y mambo',
      bpm: 200, video: 'sGiyEZicciQ',
      source: 'https://es.scribd.com/document/881054440/Llorara-s-Trombone',
      groups: [
        ['Llamada', [short(57), short(60), short(59), short(62)], brassAnswer],
        ['Respuesta', [[62,1],[64,1],[65,1],[69,1]], [[68,1.5],[64,.5],tie(64,1),rest(1)]],
        ['Variación', [[60,1],...eighths(64,62,60,59),rest(1)], brassAnswer],
        ['Cierre de la entrada', [[62,1],[64,1],[65,1],[62,1]], [[64,1.5],[59,.5],tie(59,1),rest(1)]],
        ['Mambo · llamada', ...mambo(64)], ['Mambo · respuesta', ...mambo(56)],
        ['Mambo · repetición', ...mambo(64)], ['Cierre del mambo', ...mambo(56)]
      ]
    },
    gardenias: {
      title: 'Dos gardenias', artist: 'Isolina Carrillo', section: 'Melodía de la primera sección',
      bpm: 88, video: 'YxWM3bB5j9M',
      source: 'https://www.todoacordeon.com/app/download/10691703/DOS%2BGARDENIAS.pdf',
      groups: [
        ['Entrada', gardeniasTheme, [[65,2],rest(1),[61,1]]],
        ['Continuación', [[64,1],[62,2],rest(.5),[61,.5]], [[64,1],[62,1],rest(1),[65,1]]],
        ['Primera respuesta', [[70,2],[69,2]], [tie(69,.5),rest(.5),...eighths(64,65,64,62,64,65)]],
        ['Reposo', [[68,1],...eighths(65,67,65,64,65,67)], [[70,3],rest(.5),[69,.5]]],
        ['Enlace', [[67,2],[65,2]], [tie(65,.5),rest(.5),...eighths(68,69,73,74,73,74)]],
        ['Vuelta del tema', gardeniasTheme, [[72,3],[70,1]]],
        ['Segunda respuesta', [[69,2],[67,2]], [tie(67,.5),rest(.5),...eighths(70,73,74,73,70,69)]],
        ['Descenso', eighths(74,69,72,70,69,67,65,64)],
        ['Cadencia', eighths(70,69,67,65,64,62,61,64), [[62,4]]]
      ]
    }
  };

  for (const song of Object.values(songs)) {
    let barCount = 0, songBeat = 0;
    song.phrases = song.groups.map(([name, ...bars]) => {
      const notes = [], events = [];
      const startBeat = songBeat;
      const measures = bars.map(entries => {
        let beat = 0;
        const symbols = entries.map(([midi, beats, mark]) => {
          let event;
          if (mark === 'tie') {
            event = events.at(-1);
            if (!event || event.midi !== midi) throw Error('Ligadura sin nota inicial');
            event.beats += beats;
          } else {
            const position = midi === null ? null : notes.length;
            event = { midi, beats, position, start: songBeat, short: mark === 'short' };
            events.push(event);
            if (midi !== null) notes.push(midi);
          }
          const symbol = { midi, beats, beat, mark, position: event.position };
          beat += beats;
          songBeat += beats;
          return symbol;
        });
        if (beat !== 4) throw Error('Compás incompleto en ' + song.title);
        return { number: ++barCount, symbols };
      });
      const symbols = measures.flatMap(measure => measure.symbols);
      symbols.forEach((symbol, i) => { symbol.tiesForward = symbols[i + 1]?.mark === 'tie'; });
      return { name, measures, events, notes, startBeat, endBeat: songBeat };
    });
    song.beats = songBeat;
    song.barCount = barCount;
  }

  function get(id) { return Object.hasOwn(songs, id) ? songs[id] : null; }
  function writtenName(midi, music) {
    if (midi % 12 === 8) return 'La♯';
    if (midi % 12 === 1) return 'Re♯';
    return music.name(midi + 2);
  }

  function concertName(midi, music) {
    return midi % 12 === 8 ? 'Sol♯' : music.name(midi);
  }

  function draw(svg, measure, highlighted, isTuned, music, create, {expanded, concert, clef}) {
    svg.replaceChildren();
    const letters = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
    const symbols = measure.symbols;
    const first = clef ? 34 : 17;
    const pitchOffset = concert ? 0 : 2;
    const noteName = midi => concert ? concertName(midi,music) : writtenName(midi,music);
    const width = Math.max(expanded ? 290 : 145, first + 18 + symbols.length * 30);
    // Reserve a readable note column, then spread longer values in the time left.
    const weight = symbols.reduce((sum, s) => sum + Math.sqrt(s.beats), 0);
    let offset = 0;
    const xs = symbols.map(s => {
      const x = first + offset;
      offset += 18 + (width - first - 8 - symbols.length * 18) * Math.sqrt(s.beats) / weight;
      return x;
    });
    const ink = '#293b33', muted = '#65746a';
    function add(tag, attrs, content) {
      const element = create(tag, attrs);
      if (content !== undefined) element.textContent = content;
      svg.append(element);
    }
    const line = (x1,y1,x2,y2,color,weight=1) => add('line',{x1,y1,x2,y2,stroke:color,'stroke-width':weight});
    const label = (x,y,content,attrs={}) => add('text',{x,y,'text-anchor':'middle',...attrs},content);
    const labelOffset = concert ? 14 : 0;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + (111+labelOffset));
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','Compás ' + measure.number + '. ' + symbols.map(s => s.midi === null ? 'silencio' : noteName(s.midi) + (s.mark === 'tie' ? ' ligada' : ', pistones ' + (music.fingers[s.midi+2] || 'al aire'))).join(', '));
    label(7,11,measure.number,{'font-size':9,fill:muted});
    for (let i=0; i<5; i++) line(2,25+i*8,width-3,25+i*8,'#b8beb3');
    if (clef) label(15,57,'𝄞',{'font-size':39,'font-family':'serif',fill:ink});
    line(width-3,25,width-3,57,'#8e9a90');
    const accidentals = new Map();
    const staffHeight = midi => {
      const letter = noteName(midi).replace(/[♯♭]/g,'');
      return 65 - ((music.octave(midi+pitchOffset)-4)*7 + letters.indexOf(letter))*4;
    };
    // Beam eighths by half-measure so the pulse is visible even at slow tempos.
    const beams = new Map();
    for (let start=0; start<symbols.length;) {
      const firstNote = symbols[start];
      let end = start+1;
      if (firstNote.beats===.5 && firstNote.midi!==null && firstNote.mark!=='tie') {
        while (end<symbols.length && symbols[end].beats===.5 && symbols[end].midi!==null
          && symbols[end].mark!=='tie' && Math.floor(symbols[end].beat/2)===Math.floor(firstNote.beat/2)) end++;
        if (end-start>1) {
          const ys=symbols.slice(start,end).map(s=>staffHeight(s.midi));
          const down=ys.reduce((a,b)=>a+b,0)/ys.length<=41;
          const level=down?Math.max(...ys)+18:Math.min(...ys)-18;
          for (let k=start;k<end;k++) beams.set(k,{down,level,start,end});
        }
      }
      start=end;
    }
    symbols.forEach((symbol,i) => {
      const {midi,beats,position,mark} = symbol, x = xs[i];
      if (midi === null) {
        if (beats === .5) {
          add('circle',{cx:x-2,cy:38,r:2.4,fill:muted});
          add('path',{d:`M${x-2} 39q4 2 7-2l-5 12`,stroke:muted,'stroke-width':1.6,fill:'none'});
        } else add('path',{d:`M${x-1} 31l4 6-5 7 4 4q-7-2-3 4`,stroke:muted,'stroke-width':2,fill:'none'});
        return;
      }
      const name = noteName(midi), letter = name.replace(/[♯♭]/g,'');
      const degree = (music.octave(midi+pitchOffset)-4)*7 + letters.indexOf(letter);
      const y = 65-degree*4, current = highlighted === position;
      const color = current ? '#aa3f23' : isTuned(position) ? '#207151' : ink;
      if (current) add('rect',{x:x-13,y:14,width:26,height:93+labelOffset,rx:6,fill:'#f1a57c','fill-opacity':.26});
      for (let k=65;k<=y;k+=8) line(x-7,k,x+7,k,color);
      for (let k=17;k>=y;k-=8) line(x-7,k,x+7,k,color);
      const alter = name.slice(letter.length);
      if (mark !== 'tie' && (accidentals.get(degree)||'') !== alter) label(x-9,y+3,alter||'♮',{'font-size':13,fill:color});
      if (mark !== 'tie') accidentals.set(degree,alter);
      add('ellipse',{cx:x,cy:y,rx:4.5,ry:3.1,transform:`rotate(-16 ${x} ${y})`,fill:beats>=2?'#fffef9':color,stroke:color,'stroke-width':1.5});
      const beam=beams.get(i), down=beam ? beam.down : y<=41, stemX=x+(down?-4:4), end=beam ? beam.level : y+(down?21:-21);
      if (beam && i===beam.start) line(stemX,end,xs[beam.end-1]+(down?-4:4),end,ink,3);
      if (beats<4) line(stemX,y,stemX,end,color,1.4);
      if (beats===.5 && !beam) add('path',{d:down?`M${stemX} ${end}q7-5 6-12q-2 6-6 8Z`:`M${stemX} ${end}q7 6 6 13q-2-6-6-8Z`,fill:color});
      if (beats===1.5 || beats===3) add('circle',{cx:x+8,cy:y-2,r:1.5,fill:color});
      if (mark==='short') add('path',{d:`M${x-3} ${y-8}l3 -4 3 4`,fill:'none',stroke:color,'stroke-width':1.4});
      function arc(left,right){add('path',{d:`M${left} ${y+6}Q${(left+right)/2} ${y+15} ${right} ${y+6}`,fill:'none',stroke:color,'stroke-width':1.3});}
      if (symbol.tiesForward) arc(x+2,i+1<xs.length?xs[i+1]-2:width-4);
      if (!i && mark==='tie') arc(clef ? 21 : 2,x-2);
      if (mark==='tie') return;
      label(x,84+labelOffset,name,{'font-size':12,'font-weight':600,fill:color});
      label(x,101+labelOffset,[...music.fingers[midi+2]].join('·')||'0',{'font-size':11,fill:muted});
    });
  }
  root.Songs = { get, writtenName, concertName, draw };
})(typeof window === 'undefined' ? globalThis : window);
