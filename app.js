const qualityButtons = [...document.querySelectorAll('.quality-btn')];
const noteButtons = [...document.querySelectorAll('.note-btn')];
const instrumentSelect = document.querySelector('#instrumentSelect');
const audioStatus = document.querySelector('#audioStatus');
const intervals = {
    major: [0, 4, 7],
    minor: [0, 3, 7],
    dim: [0, 3, 6]
};
const noteOffsets = {
    C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5,
    'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11
};

let selectedQuality = qualityButtons.find(button => button.classList.contains('active'))?.dataset.quality ?? 'major';
let selectedNote = null;
let layers = [];
let audioReadyPromise = null;
let audioReady = false;
let activeChordKey = '';
const pressed = new Map();

function updateStatus(message) {
    audioStatus.textContent = message;
}

function setSelection(buttons, selectedButton) {
    buttons.forEach(button => {
        const isSelected = button === selectedButton;
        button.classList.toggle('active', isSelected);
        button.setAttribute('aria-pressed', String(isSelected));
    });
}

function updateStatusForSelection() {
    if (!selectedNote) {
        updateStatus('Select a key, then hold either button to play.');
        return;
    }

    const qualityName = selectedQuality === 'dim' ? 'diminished' : selectedQuality;
    updateStatus(`Hold a button to play ${selectedNote} ${qualityName}.`);
}

function selectButton(button) {
    if (button.classList.contains('quality-btn')) {
        selectedQuality = button.dataset.quality;
        setSelection(qualityButtons, button);
    } else {
        selectedNote = button.dataset.note;
        setSelection(noteButtons, button);
    }

    updateStatusForSelection();
    updatePlayback();
}

function createLayer(config) {
    const player = new Tone.PolySynth(config.voice, config.options);
    player.volume.value = config.volume;
    const effects = [];

    if (config.chorus) {
        const chorus = new Tone.Chorus(2.5, 2.5, 0.35).start();
        player.connect(chorus);
        chorus.toDestination();
        effects.push(chorus);
    } else {
        player.toDestination();
    }

    return {
        player,
        effects,
        octave: config.octave ?? 0,
        bassOnly: config.bassOnly ?? false,
        activeNotes: []
    };
}

function createLayers() {
    if (!window.Tone) {
        updateStatus('Audio library failed to load. Check your connection and reload.');
        return [];
    }

    const presets = {
        synth: [
            { voice: Tone.Synth, options: { oscillator: { type: 'triangle' } }, volume: -8 }
        ],
        amSynth: [
            { voice: Tone.AMSynth, options: {}, volume: -8 }
        ],
        fmSynth: [
            { voice: Tone.FMSynth, options: {}, volume: -8 }
        ],
        piano: [
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'sine' },
                    envelope: { attack: 0.005, decay: 0.35, sustain: 0.18, release: 0.55 }
                },
                volume: -4
            }
        ],
        strings: [
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
                    envelope: { attack: 0.28, decay: 0.35, sustain: 0.7, release: 1.15 }
                },
                volume: -17,
                chorus: true
            }
        ],
        orchestra: [
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'fatsawtooth', count: 3, spread: 14 },
                    envelope: { attack: 0.24, decay: 0.4, sustain: 0.68, release: 1.1 }
                },
                volume: -19,
                chorus: true
            },
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'square' },
                    envelope: { attack: 0.08, decay: 0.32, sustain: 0.48, release: 0.6 }
                },
                volume: -27,
                octave: 12
            },
            {
                voice: Tone.AMSynth,
                options: { harmonicity: 2.5 },
                volume: -25,
                octave: 12
            }
        ],
        orchestraBass: [
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'fatsawtooth', count: 3, spread: 14 },
                    envelope: { attack: 0.24, decay: 0.4, sustain: 0.68, release: 1.1 }
                },
                volume: -19,
                chorus: true
            },
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'square' },
                    envelope: { attack: 0.08, decay: 0.32, sustain: 0.48, release: 0.6 }
                },
                volume: -27,
                octave: 12
            },
            {
                voice: Tone.AMSynth,
                options: { harmonicity: 2.5 },
                volume: -25,
                octave: 12
            },
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'sawtooth' },
                    envelope: { attack: 0.015, decay: 0.3, sustain: 0.72, release: 0.45 }
                },
                volume: -7,
                octave: -24,
                bassOnly: true
            }
        ],
        bassBoost: [
            {
                voice: Tone.Synth,
                options: { oscillator: { type: 'triangle' } },
                volume: -10
            },
            {
                voice: Tone.Synth,
                options: {
                    oscillator: { type: 'sawtooth' },
                    envelope: { attack: 0.015, decay: 0.3, sustain: 0.72, release: 0.45 }
                },
                volume: -7,
                octave: -24,
                bassOnly: true
            }
        ]
    };

    const preset = presets[instrumentSelect.value];
    if (!preset) throw new Error(`Unknown instrument preset: ${instrumentSelect.value}`);
    return preset.map(createLayer);
}

function releaseChord() {
    const now = Tone.now();
    layers.forEach(layer => {
        if (layer.activeNotes.length) {
            layer.player.triggerRelease(layer.activeNotes, now);
            layer.activeNotes = [];
        }
    });
    activeChordKey = '';
}

function updatePlayback() {
    if (!audioReady || pressed.size === 0 || !selectedNote || layers.length === 0) {
        releaseChord();
        return;
    }

    const chordKey = `${selectedNote}:${selectedQuality}`;
    if (chordKey === activeChordKey) return;

    releaseChord();
    const rootMidi = 60 + noteOffsets[selectedNote];
    const chordIntervals = intervals[selectedQuality];
    const now = Tone.now();

    layers.forEach(layer => {
        const midiNotes = layer.bassOnly
            ? [rootMidi + layer.octave]
            : chordIntervals.map(interval => rootMidi + interval + layer.octave);
        layer.activeNotes = midiNotes.map(note => Tone.Frequency(note, 'midi').toNote());
        layer.player.triggerAttack(layer.activeNotes, now);
    });
    activeChordKey = chordKey;
}

function ensureAudioReady() {
    if (audioReady) return Promise.resolve();
    if (!window.Tone) return Promise.reject(new Error('Tone.js is unavailable.'));
    if (!audioReadyPromise) {
        audioReadyPromise = Tone.start().then(() => {
            audioReady = true;
        }).catch(error => {
            audioReadyPromise = null;
            throw error;
        });
    }
    return audioReadyPromise;
}

function beginPress(button, pointerId) {
    selectButton(button);
    pressed.set(pointerId, button);
    button.classList.add('playing');

    if (!selectedNote) return;
    ensureAudioReady()
        .then(updatePlayback)
        .catch(error => {
            console.error('Unable to start chord audio:', error);
            updateStatus('Audio could not start. Tap a button again to retry.');
        });
}

function endPress(pointerId) {
    const button = pressed.get(pointerId);
    if (!button) return;

    pressed.delete(pointerId);
    if (![...pressed.values()].includes(button)) button.classList.remove('playing');
    updatePlayback();
}

function bindButton(button) {
    button.addEventListener('pointerdown', event => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        beginPress(button, event.pointerId);
    });
    button.addEventListener('pointerup', event => endPress(event.pointerId));
    button.addEventListener('pointercancel', event => endPress(event.pointerId));
    button.addEventListener('lostpointercapture', event => endPress(event.pointerId));

    button.addEventListener('keydown', event => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
            event.preventDefault();
            beginPress(button, 'keyboard');
        }
    });
    button.addEventListener('keyup', event => {
        if (event.key === ' ' || event.key === 'Enter') endPress('keyboard');
    });
    button.addEventListener('blur', () => endPress('keyboard'));
}

qualityButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.quality === selectedQuality));
    bindButton(button);
});
noteButtons.forEach(bindButton);
setSelection(qualityButtons, qualityButtons.find(button => button.dataset.quality === selectedQuality));

if (window.Tone) layers = createLayers();
else updateStatus('Audio library failed to load. Check your connection and reload.');

instrumentSelect.addEventListener('change', () => {
    releaseChord();
    layers.forEach(layer => {
        layer.player.dispose();
        layer.effects.forEach(effect => effect.dispose());
    });
    layers = createLayers();
    updatePlayback();
});

window.addEventListener('blur', () => {
    for (const pointerId of pressed.keys()) endPress(pointerId);
});
