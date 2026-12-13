const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function harness(saved) {
  const elements = new Map(), frames = new Map(), urls = new Map();
  let nextId = 0, rejectPlay = false;
  const document = new EventTarget(), window = new EventTarget(), player = new EventTarget();
  document.body = {dataset: {}};
  document.hidden = false;
  document.getElementById = id => {
    if (id === 'metroAudio') return player;
    if (!elements.has(id)) elements.set(id, {checked: false, setAttribute() {}});
    return elements.get(id);
  };
  Object.assign(player, {
    paused: true, seeking: false, readyState: 4, currentTime: 0,
    async play() {
      if (rejectPlay) throw new DOMException('Gesture required', 'NotAllowedError');
      this.paused = false;
      this.dispatchEvent(new Event('playing'));
    },
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
    },
    removeAttribute() { delete this.url; },
    load() {},
    set src(url) { this.url = url; this.currentTime = 0; },
    get src() { return this.url; },
  });
  const env = {
    document, window, Blob, setTimeout, clearTimeout,
    URL: {
      createObjectURL(blob) { const url = 'blob:' + ++nextId; urls.set(url, blob); return url; },
      revokeObjectURL(url) { urls.delete(url); },
    },
    requestAnimationFrame(fn) { frames.set(++nextId, fn); return nextId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    localStorage: {getItem: () => saved, setItem(_, value) { saved = value; }},
  };
  vm.runInNewContext(fs.readFileSync('docs/metronome.js', 'utf8'), env);
  return {
    ...env, player, frames, urls, el: document.getElementById,
    visibility(hidden) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); },
    blockPlayback(blocked) { rejectPlay = blocked; },
    frame(time) {
      player.currentTime = time;
      for (const [id, fn] of [...frames]) {
        frames.delete(id);
        fn();
      }
    },
    saved: () => saved,
  };
}

function strokePeak(wav, seconds) {
  const offset = Math.round(seconds * wav.getUint32(24, true));
  let peak = 0;
  for (let i = 0; i < 1600; i++) peak = Math.max(peak, Math.abs(wav.getInt16(44 + 2 * (offset + i), true)));
  return peak;
}

const flush = () => new Promise(resolve => setImmediate(resolve));

async function run() {
  const h = harness();
  for (const bpm of [30, 79, 300]) {
    for (const meter of [1, 2, 3, 4, 6]) {
      const track = h.metronomeTrack(bpm, meter, 80);
      assert.equal(track.type, 'audio/wav');
      const wav = new DataView(await track.arrayBuffer());
      const beat = 60 / bpm;
      const duration = wav.getUint32(40, true) / 2 / wav.getUint32(24, true);
      const samplesPerBar = beat * meter * wav.getUint32(24, true);
      assert.ok(Math.abs(Math.round(duration / (beat * meter)) * samplesPerBar - wav.getUint32(40, true) / 2) <= .5);
      assert.ok(strokePeak(wav, 0) > 8000, 'default stroke has an audible peak');
      assert.ok(strokePeak(wav, beat / 2) === 0, 'the space between beats is silent');
      if (meter > 1) assert.ok(strokePeak(wav, 0) > strokePeak(wav, beat));
      else assert.equal(strokePeak(wav, 0), strokePeak(wav, beat));
    }
  }
  assert.equal(strokePeak(new DataView(await h.metronomeTrack(80, 4, 0).arrayBuffer()), 0), 0);
  assert.ok(strokePeak(new DataView(await h.metronomeTrack(80, 4, 25).arrayBuffer()), 0) <
    strokePeak(new DataView(await h.metronomeTrack(80, 4, 80).arrayBuffer()), 0));

  h.initMetronome();
  const play = h.el('metroPlay'), visual = h.el('metroVisual'), volume = h.el('metroVolume');
  const pulse = () => h.document.body.dataset.metroBeat;
  assert.equal(visual.checked, false);
  assert.equal(volume.value, 80);
  await play.onclick();
  assert.equal(h.player.paused, false);
  assert.equal(h.frames.size, 0, 'no drawing loop without a visual pulse');
  visual.checked = true;
  visual.onchange();
  assert.equal(pulse(), 'accent');
  h.frame(.76);
  assert.equal(pulse(), 'tick');
  h.frame(.92);
  assert.equal(pulse(), undefined);
  const playingURL = h.player.src;
  h.visibility(true);
  assert.equal(h.player.paused, false, 'hide leaves the native player running');
  assert.equal(h.frames.size, 0);
  h.frame(3.01);
  h.visibility(false);
  assert.equal(h.player.src, playingURL, 'return leaves the same audio track running');
  assert.equal(pulse(), 'accent');

  h.player.pause();
  h.blockPlayback(true);
  h.visibility(true);
  h.visibility(false);
  await flush();
  assert.equal(play.title, 'Reanudar metrónomo');
  h.blockPlayback(false);
  await play.onclick();
  assert.equal(h.player.paused, false, 'a gesture retries autoplay restrictions');

  h.frame(3.76);
  h.el('metroPlus').onclick();
  await flush();
  assert.equal(h.urls.has(playingURL), false);
  assert.ok(Math.abs(h.player.currentTime - (.76 * 80 / 81)) < 1e-8, 'tempo keeps the bar position');
  volume.value = 25;
  volume.oninput();
  volume.onchange();
  await flush();
  assert.equal(h.urls.size, 1, 'only the current track is retained');
  await play.onclick();
  assert.equal(pulse(), undefined);
  assert.equal(h.player.paused, true);
  assert.equal(h.urls.size, 0);

  const reloaded = harness(h.saved());
  reloaded.initMetronome();
  assert.equal(reloaded.el('metroVolume').value, 25);
  assert.equal(reloaded.el('metroVisual').checked, true);
  await reloaded.el('metroPlay').onclick();
  reloaded.window.dispatchEvent(new Event('pagehide'));
  assert.equal(reloaded.player.paused, true, 'navigation tears down playback');
}

run().then(() => console.log('Passed: PCM track, tempo, accents, volume, visibility, interruption recovery and preferences.'))
  .catch(error => { console.error(error); process.exitCode = 1; });
