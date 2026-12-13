# Trompeta Lab

Static beginner practice tool for B-flat trumpet. Serve `docs/` over HTTPS.

- Listen/repeat exercises, optional live microphone verification, and manual progression.
- Trumpet/concert-pitch transposition, recommended fingering and treble staff.
- Free piano, sustained pitch tuner, voice mode accepting octave equivalents.
- Synthesized references are excluded from microphone assessment until their playback and decay finish.
- Settings stay in the visitor's browser. Audio is analyzed locally and never uploaded.

Run `node tests/music.test.cjs` for the pitch and music tests.

## Verification — 2026-11-11

Browser: completed the five-note manual practice, piano key selection and physical-key shortcuts, octave navigation, tab switching during playback, settings persistence, tuner controls and unavailable-microphone handling.
Responsive iframe viewports: 320, 360, 390, 768 and 1280 CSS pixels, with no horizontal page overflow. Screenshots inspected on desktop and narrow layouts.
DSP: transposition, standard fingering samples, 48 synthesized fundamental-plus-harmonics cases at 44.1/48 kHz, silence, noise, pitch tolerance, and voice octave equivalence passed.
No physical microphone or trumpet was available in the test environment. Real instrument/room acoustics and physical iOS/Android devices remain unverified.

## Guided phrase practice — 2026-11-12

- Written trumpet G4 starts natural ascending (to G5), descending (to C4), and chromatic exercises in both directions. The first step is G4 alone, followed by overlapping adjacent pairs.
- Same-fingering practice selects one of seven valve groups and plays adjacent harmonics up and back down. Open valves start C4–G4.
- The full phrase plays first; the player then repeats its notes in order. Each target requires at least 700 ms of stable pitch within the selected tolerance. Trumpet mode requires the exact octave; voice accepts octave equivalents.
- Guided modes require microphone verification and cannot be skipped manually. Replay restarts the whole phrase without counting a note twice. Previous individual-note modes retain manual progression.
- Reference playback and its decay remain excluded from assessment. Microphone permission denial, device loss and stopping during a pending permission request are handled without advancing.

Validation: `node tests/music.test.cjs` and `node tests/practice.test.cjs` passed. New tests cover ordered phrase recognition, incorrect pitch/octave/tuning, all seven fingerings, replay scoring, full completion, microphone recovery/denial/cancel, and old manual exercises.
Browser QA: exercised new mode/group selection, missing-microphone feedback, old manual playback, and 320/390 px layouts without horizontal overflow. No physical microphone or trumpet was available, so live instrument/room behavior remains unverified.

## Instrument switches — 2026-11-12

Replaced the response dropdown with an accessible icon switch for trumpet/voice. Added a separate trumpet/piano sound switch in Settings. Both default to trumpet on migration and new visits, then retain the visitor's subsequent choices. Response switching remains disabled during an exercise. Browser checked both switches and persistence after reload; the 320 px layout has no horizontal overflow.

## Interface, polyphonic piano and song reader — 2026-12-13

- Checked header and menu alignment and page overflow in Chromium at 320, 360, 390, 600, 768, 980, 1100, 1280 and 1600 CSS pixels. Verified the full-width piano can scroll and change key size.
- Checked search, favorites, backdrop dismissal, keyboard and touch help, notation, the new song and switching exercises during playback. Tested score magnification and automatic fit in portrait, landscape and desktop layouts.
- Verified six simultaneous sine pitches using a Web Audio analyser, independent release of four pitches, silence after key-up, the four timbres, timed playback, layout switching, persistence and a simulated three-touch chord. Tested the tuner with a generated 440 Hz signal.
- Physical instruments, hardware keyboard rollover, mobile devices and Safari audio were not tested. The available Windows WebKit build lacked Web Audio.
