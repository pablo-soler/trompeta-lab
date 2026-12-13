function metronomeTrack(bpm, meter, volume) {
  const sampleRate = 24000;
  const samplesPerBeat = sampleRate * 60 / bpm;
  const bars = Math.max(1, Math.floor(24 * sampleRate / (samplesPerBeat * meter)));
  const samples = Math.round(samplesPerBeat * bars * meter);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const wav = new DataView(buffer);
  wav.setUint32(0, 0x52494646); // RIFF
  wav.setUint32(4, buffer.byteLength - 8, true);
  wav.setUint32(8, 0x57415645); // WAVE
  wav.setUint32(12, 0x666d7420); // fmt
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true); // PCM
  wav.setUint16(22, 1, true);
  wav.setUint32(24, sampleRate, true);
  wav.setUint32(28, sampleRate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  wav.setUint32(36, 0x64617461); // data
  wav.setUint32(40, samples * 2, true);

  const strokes = [false, true].map(accent => {
    const frequency = accent ? 1600 : 1120;
    const tail = accent ? .021 : .016;
    const peak = (accent ? .96 : .74) * volume / 100;
    return Int16Array.from({length: Math.round(.065 * sampleRate)}, (_, i) => {
      const t = i / sampleRate;
      const attack = Math.min(1, t / .0008);
      const release = Math.min(1, (.065 - t) / .008);
      const body = .73 * Math.sin(2 * Math.PI * frequency * t) * Math.exp(-t / tail);
      const strike = .27 * Math.sin(2 * Math.PI * frequency * 1.65 * t) * Math.exp(-t / .005);
      return Math.round(32767 * peak * attack * release * (body + strike));
    });
  });
  for (let beat = 0; beat < bars * meter; beat++) {
    const start = Math.round(beat * samplesPerBeat);
    const stroke = strokes[Number(meter > 1 && beat % meter === 0)];
    for (let i = 0; i < stroke.length; i++) wav.setInt16(44 + (start + i) * 2, stroke[i], true);
  }
  return new Blob([buffer], {type: 'audio/wav'});
}

function initMetronome() {
  const el = id => document.getElementById(id);
  const widget = el('metronome'), toggle = el('metroPlay'), settings = el('metroSettings');
  const panel = el('metroPanel'), input = el('metroBpm'), slider = el('metroSlider');
  const player = el('metroAudio'), visualToggle = el('metroVisual'), volumeInput = el('metroVolume');
  const volumeValue = el('metroVolumeValue'), status = el('metroStatus');
  let bpm = 80, meter = 4, volume = 80, running = false, starting = false, generation = 0;
  let track, frame, updateTimer, taps = [];

  try {
    const saved = JSON.parse(localStorage.getItem('trompeta-metronome') || '{}');
    if (Number.isInteger(saved.bpm) && saved.bpm >= 30 && saved.bpm <= 300) bpm = saved.bpm;
    if ([1,2,3,4,6].includes(saved.meter)) meter = saved.meter;
    if (Number.isInteger(saved.volume) && saved.volume >= 0 && saved.volume <= 100) volume = saved.volume;
    visualToggle.checked = saved.visualPulse === true;
  } catch {}

  function save() {
    try { localStorage.setItem('trompeta-metronome', JSON.stringify({bpm, meter, volume, visualPulse: visualToggle.checked})); } catch {}
  }
  function render() {
    input.value = slider.value = bpm;
    el('metroValue').textContent = bpm;
    el('metroMeter').value = meter;
    volumeInput.value = volume;
    volumeValue.textContent = volume + ' %';
    const playing = running && (starting || !player.paused);
    const label = playing ? 'Parar metrónomo' : running ? 'Reanudar metrónomo' : 'Iniciar metrónomo';
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    settings.setAttribute('aria-label', 'Ajustar metrónomo, ' + bpm + ' BPM');
    el('metroMinus').disabled = bpm === 30;
    el('metroPlus').disabled = bpm === 300;
  }
  function setTempo(value, defer = false) {
    bpm = Math.max(30, Math.min(300, Math.round(Number(value)) || bpm));
    render();
    save();
    updateTrack(defer);
  }
  function showPanel(open, restoreFocus = false) {
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
    if (restoreFocus) settings.focus();
  }

  function clearPulse() {
    cancelAnimationFrame(frame);
    frame = undefined;
    delete document.body.dataset.metroBeat;
  }
  function showPulse() {
    frame = undefined;
    if (!running || document.hidden || !visualToggle.checked || player.paused || player.seeking || player.readyState < 2) {
      clearPulse();
      return;
    }
    const beat = player.currentTime * track.bpm / 60;
    const whole = Math.floor(beat);
    if ((beat - whole) * 60 / track.bpm < .1) {
      document.body.dataset.metroBeat = track.meter > 1 && whole % track.meter === 0 ? 'accent' : 'tick';
    } else {
      delete document.body.dataset.metroBeat;
    }
    frame = requestAnimationFrame(showPulse);
  }
  function watchPulse() {
    if (frame === undefined) showPulse();
  }
  function stop() {
    generation++;
    running = starting = false;
    clearTimeout(updateTimer);
    clearPulse();
    player.pause();
    player.removeAttribute('src');
    player.load();
    if (track) URL.revokeObjectURL(track.url);
    track = undefined;
    render();
  }
  async function playTrack() {
    const ticket = ++generation;
    starting = true;
    status.hidden = true;
    render();
    try {
      await player.play();
    } catch (error) {
      if (ticket !== generation) return;
      if (error.name === 'NotAllowedError') {
        status.textContent = 'Pulsa Reanudar metrónomo para seguir.';
      } else {
        stop();
        status.textContent = 'No se pudo reproducir el metrónomo.';
      }
      status.hidden = false;
    } finally {
      if (ticket === generation) {
        starting = false;
        render();
        watchPulse();
      }
    }
  }
  function updateTrack(defer = false) {
    clearTimeout(updateTimer);
    if (!running) return;
    if (defer) {
      updateTimer = setTimeout(() => {
        if (!document.hidden) updateTrack();
      }, 120);
      return;
    }
    if (track?.bpm === bpm && track.meter === meter && track.volume === volume) return;
    const barPosition = track?.meter === meter ? (player.currentTime * track.bpm / 60) % meter : 0;
    const url = URL.createObjectURL(metronomeTrack(bpm, meter, volume));
    const oldTrack = track;
    clearPulse();
    track = {url, bpm, meter, volume};
    player.src = url;
    if (oldTrack) URL.revokeObjectURL(oldTrack.url);
    if (barPosition) player.currentTime = barPosition * 60 / bpm;
    return playTrack();
  }
  function recoverPlayback() {
    if (document.hidden || !running) return;
    if (track.bpm !== bpm || track.meter !== meter || track.volume !== volume) updateTrack();
    else if (player.paused && !starting) playTrack();
    else watchPulse();
  }
  toggle.onclick = () => {
    if (running && (starting || !player.paused)) {
      status.hidden = true;
      stop();
      return;
    }
    if (running) return playTrack();
    running = true;
    return updateTrack();
  };
  settings.onclick = () => showPanel(panel.hidden);
  el('metroMinus').onclick = () => setTempo(bpm - 1);
  el('metroPlus').onclick = () => setTempo(bpm + 1);
  slider.oninput = () => setTempo(slider.value, true);
  slider.onchange = () => setTempo(slider.value);
  input.onchange = () => setTempo(input.value);
  input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
  visualToggle.onchange = () => {
    if (visualToggle.checked) watchPulse();
    else clearPulse();
    save();
  };
  volumeInput.oninput = () => {
    volume = Number(volumeInput.value);
    volumeValue.textContent = volume + ' %';
    save();
    updateTrack(true);
  };
  volumeInput.onchange = () => updateTrack();
  el('metroMeter').onchange = e => {
    meter = Number(e.target.value);
    save();
    updateTrack();
  };
  el('metroTap').onclick = () => {
    const now = performance.now();
    if (taps.length && now - taps.at(-1) > 2100) taps = [];
    taps.push(now);
    taps = taps.slice(-5);
    if (taps.length > 1) setTempo(60000 * (taps.length-1) / (now-taps[0]));
    el('metroTap').textContent = taps.length > 1 ? 'Marcar a toques' : 'Toca otra vez';
  };
  player.addEventListener('playing', () => { render(); watchPulse(); });
  player.addEventListener('pause', () => { render(); clearPulse(); });
  player.addEventListener('waiting', clearPulse);
  player.addEventListener('seeked', watchPulse);
  player.addEventListener('error', () => {
    if (!running || starting) return;
    stop();
    status.textContent = 'No se pudo reproducir el metrónomo.';
    status.hidden = false;
  });
  document.addEventListener('pointerdown', e => {
    if (!panel.hidden && !widget.contains(e.target)) showPanel(false);
  });
  document.addEventListener('focusin', e => {
    if (!panel.hidden && !widget.contains(e.target)) showPanel(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) {
      e.preventDefault();
      showPanel(false, true);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearPulse();
    else recoverPlayback();
  });
  window.addEventListener('pagehide', stop);
  render();
  return dock => { showPanel(false); dock.append(widget); };
}
