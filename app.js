const chordOptionButtons = [...document.querySelectorAll('.chord-option-btn')];
const noteButtons = [...document.querySelectorAll('.note-btn')];
const noteGrid = document.querySelector('.note-grid');
const instrumentSelect = document.querySelector('#instrumentSelect');
const octaveSelect = document.querySelector('#octaveSelect');
const arpeggioToggle = document.querySelector('#arpeggioToggle');
const keySelect = document.querySelector('#keySelect');
const modeSelect = document.querySelector('#modeSelect');
const matchKeyToggle = document.querySelector('#matchKeyToggle');
const audioStatus = document.querySelector('#audioStatus');
const chordNotesDisplay = document.querySelector('#chordNotes');
const pianoToggle = document.querySelector('#pianoToggle');
const guitarToggle = document.querySelector('#guitarToggle');
const pianoPanel = document.querySelector('#pianoPanel');
const guitarPanel = document.querySelector('#guitarPanel');
const pianoDiagram = document.querySelector('#pianoDiagram');
const guitarDiagram = document.querySelector('#guitarDiagram');
const guitarTabs = document.querySelector('#guitarTabs');
const intervals = {
    major: [0, 4, 7],
    majorV: [0, 4, 7],
    minor: [0, 3, 7],
    dim: [0, 3, 6],
    sus4: [0, 5, 7],
    sus2: [0, 2, 7]
};
const ARPEGGIO_BPM = 93;
const DEFAULT_INSTRUMENT_OCTAVE = 4;
const chordLetterSteps = {
    major: [0, 2, 4],
    majorV: [0, 2, 4],
    minor: [0, 2, 4],
    dim: [0, 2, 4],
    sus4: [0, 3, 4],
    sus2: [0, 1, 4]
};
const qualityNames = {
    major: 'major',
    majorV: 'major V',
    minor: 'minor',
    dim: 'diminished',
    sus4: 'sus4',
    sus2: 'sus2'
};
const chordOptionNames = {
    dom7: 'Dom 7',
    m7dim7: 'M7 / fully diminished 7th',
    sus2: 'Sus2',
    sus4: 'Sus4'
};
const noteOffsets = {
    C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5,
    'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11
};
const pitchNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const chromaticAliases = {
    1: 'C♯/D♭',
    3: 'D♯/E♭',
    6: 'F♯/G♭',
    8: 'G♯/A♭',
    10: 'A♯/B♭'
};
const keyPitchClasses = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const naturalPitchClasses = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const naturalNoteNames = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };
const letterNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const modes = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10]
};
const borrowedMajorChords = [
    { interval: 3, degree: 'b3', scaleDegreeIndex: 2 },
    { interval: 8, degree: 'b6', scaleDegreeIndex: 5 },
    { interval: 10, degree: 'b7', scaleDegreeIndex: 6 }
];
const guitarTuning = [64, 59, 55, 50, 45, 40];
const guitarStringLabels = ['e', 'B', 'G', 'D', 'A', 'E'];
const guitarFretLimit = 17;

let selectedQuality = 'major';
let selectedNote = null;
let selectedChordOption = null;
let playbackOctave = DEFAULT_INSTRUMENT_OCTAVE;
let sustained = false;
let layers = [];
let audioReadyPromise = null;
let audioReady = false;
let activeChordKey = '';
let arpeggioEventId = null;
let arpeggioStep = 0;
const pressed = new Map();
let activePianoNote = null;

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

function updateChordOptionButtons() {
    chordOptionButtons.forEach(button => {
        const isUnavailable = button.dataset.extension === 'm7dim7'
            && selectedNote
            && selectedQuality === 'minor';
        button.disabled = Boolean(isUnavailable);
        button.title = isUnavailable ? 'Available for major and diminished chords.' : '';
    });
}

function setSelectedChordOption(extension) {
    selectedChordOption = extension;
    const selectedButton = chordOptionButtons.find(button => button.dataset.extension === extension);
    setSelection(chordOptionButtons, selectedButton);
    updateChordOptionButtons();
}

function normalizeSelectedChordOption() {
    if (selectedChordOption === 'm7dim7' && selectedNote && selectedQuality === 'minor') {
        setSelectedChordOption(null);
    } else {
        updateChordOptionButtons();
    }
}

function getSelectedChordIntervals() {
    if (!selectedNote) return [];
    const baseIntervals = intervals[selectedQuality];
    if (!baseIntervals) return [];

    if (selectedChordOption === 'sus2' || selectedChordOption === 'sus4') {
        return intervals[selectedChordOption];
    }
    if (selectedChordOption === 'dom7') {
        return [...baseIntervals, 10];
    }
    if (selectedChordOption === 'm7dim7') {
        if (selectedQuality === 'dim') return [0, 3, 6, 9];
        if (selectedQuality === 'major' || selectedQuality === 'majorV') return [0, 4, 7, 11];
    }
    return baseIntervals;
}

function getSelectedChordName() {
    const rootName = getPitchName(noteOffsets[selectedNote]);
    if (selectedChordOption === 'sus2' || selectedChordOption === 'sus4') {
        return `${rootName} ${qualityNames[selectedChordOption]}`;
    }
    if (selectedChordOption === 'dom7') {
        if (selectedQuality === 'dim') return `${rootName} half-diminished 7`;
        if (selectedQuality === 'minor') return `${rootName} minor 7`;
        return `${rootName} dominant 7`;
    }
    if (selectedChordOption === 'm7dim7') {
        return selectedQuality === 'dim'
            ? `${rootName} fully diminished 7`
            : `${rootName} major 7`;
    }
    return `${rootName} ${qualityNames[selectedQuality]}`;
}

function createNoteQualitySegments(button) {
    const svgNamespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('viewBox', '0 0 72 72');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('note-quality-map');
    const defs = document.createElementNS(svgNamespace, 'defs');
    svg.append(defs);

    const definitions = [
        { quality: 'major', label: 'MAJ', start: 150, end: 270 },
        { quality: 'minor', label: 'MIN', start: 270, end: 390 },
        { quality: 'dim', label: 'DIM', start: 30, end: 150 }
    ];
    const center = 36;
    const radius = 34;
    const pointAt = (angle, pointRadius = radius) => {
        const radians = angle * Math.PI / 180;
        return {
            x: center + pointRadius * Math.cos(radians),
            y: center + pointRadius * Math.sin(radians)
        };
    };

    definitions.forEach(definition => {
        const start = pointAt(definition.start);
        const end = pointAt(definition.end);
        const path = document.createElementNS(svgNamespace, 'path');
        path.setAttribute('d', `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y} Z`);
        path.dataset.quality = definition.quality;
        path.classList.add('quality-segment', `segment-${definition.quality}`);
        svg.append(path);

        const label = document.createElementNS(svgNamespace, 'text');
        label.dataset.quality = definition.quality;
        label.classList.add('quality-label');

        if (definition.quality === 'major' || definition.quality === 'minor') {
            const labelRadius = 27;
            const labelStart = pointAt(definition.start, labelRadius);
            const labelEnd = pointAt(definition.end, labelRadius);
            const pathId = `quality-label-${button.dataset.note.replace(/[^a-zA-Z0-9_-]/g, '-')}-${definition.quality}`;
            const labelPath = document.createElementNS(svgNamespace, 'path');
            labelPath.setAttribute('id', pathId);
            labelPath.setAttribute('d', `M ${labelStart.x} ${labelStart.y} A ${labelRadius} ${labelRadius} 0 0 1 ${labelEnd.x} ${labelEnd.y}`);
            defs.append(labelPath);

            const textPath = document.createElementNS(svgNamespace, 'textPath');
            textPath.setAttribute('href', `#${pathId}`);
            textPath.setAttribute('startOffset', '50%');
            textPath.textContent = definition.label;
            label.classList.add('curved-quality-label');
            label.append(textPath);
        } else {
            const middle = pointAt((definition.start + definition.end) / 2);
            label.setAttribute('x', String(center + (middle.x - center) * 0.84));
            label.setAttribute('y', String(center + (middle.y - center) * 0.84));
            label.textContent = definition.label;
        }

        svg.append(label);
    });

    const centerCircle = document.createElementNS(svgNamespace, 'circle');
    centerCircle.setAttribute('cx', String(center));
    centerCircle.setAttribute('cy', String(center));
    centerCircle.setAttribute('r', '16.5');
    centerCircle.classList.add('note-center-background');
    svg.append(centerCircle);

    const name = button.querySelector('.note-name');
    const degree = button.querySelector('.note-degree');
    const centerLabel = document.createElement('span');
    centerLabel.className = 'note-center';
    centerLabel.append(name, degree);
    button.replaceChildren(svg, centerLabel);
}

function updateSelectedSegment(button = noteButtons.find(item => item.dataset.note === selectedNote)) {
    const selectedSegment = selectedQuality === 'majorV'
        ? 'major'
        : (['major', 'minor', 'dim'].includes(selectedQuality) ? selectedQuality : null);
    noteButtons.forEach(noteButton => {
        const isSelectedNote = noteButton === button;
        noteButton.querySelectorAll('.quality-segment').forEach(segment => {
            const isSelected = isSelectedNote && segment.dataset.quality === selectedSegment;
            const isMajorV = isSelected && selectedQuality === 'majorV';
            const isBorrowedChord = isSelected
                && selectedQuality === 'major'
                && noteButton.classList.contains('borrowed-root')
                && segment.dataset.quality === 'major';
            const isMajorVOption = isMajorV && segment.dataset.quality === 'major';
            segment.classList.toggle('selected', isSelected);
            segment.classList.toggle('major-v-playing', isMajorV);
            segment.classList.toggle('borrowed-chord', isBorrowedChord);
            segment.classList.toggle('major-v-option', isMajorVOption);
            const label = noteButton.querySelector(`.quality-label[data-quality="${segment.dataset.quality}"]`);
            label.classList.toggle('selected', isSelected);
            label.classList.toggle('major-v-playing', isMajorV);
            label.classList.toggle('borrowed-chord', isBorrowedChord);
            label.classList.toggle('major-v-option', isMajorVOption);
        });
    });
}

function getChordMidiNotes() {
    const chordIntervals = getSelectedChordIntervals();
    if (!chordIntervals.length) return [];
    const rootMidi = getSelectedRootMidi();
    return chordIntervals.map(interval => rootMidi + interval);
}

function getSelectedRootMidi() {
    return (playbackOctave + 1) * 12 + noteOffsets[selectedNote];
}

function setPlaybackOctave(value, refresh = true) {
    const nextOctave = Number(value);
    if (!Number.isInteger(nextOctave) || nextOctave < 1 || nextOctave > 6) {
        updateStatus('Choose a playback octave from 1 to 6.');
        return;
    }

    const semitoneShift = (nextOctave - playbackOctave) * 12;
    if (semitoneShift && activePianoNote !== null) activePianoNote += semitoneShift;
    playbackOctave = nextOctave;
    octaveSelect.value = String(nextOctave);
    if (!refresh) return;

    updateChordDisplay();
    updateStatusForSelection();
    updatePlayback();
}

function formatMidiNote(midiNote) {
    return `${getPitchName(midiNote % 12)}${Math.floor(midiNote / 12) - 1}`;
}

function getScaleContext() {
    const tonicName = keySelect.value;
    const tonicPitch = keyPitchClasses[tonicName];
    const scaleIntervals = modes[modeSelect.value];
    const startingLetter = letterNames.indexOf(tonicName[0]);
    const names = {};
    const degrees = {};
    const qualities = {};
    const scalePitches = [];
    const scaleLetterNotes = {};
    const borrowedPitches = modeSelect.value === 'major'
        ? borrowedMajorChords.map(chord => (tonicPitch + chord.interval) % 12)
        : [];
    function spellPitch(letter, pitch) {
        const semitones = (pitch - naturalPitchClasses[letter] + 12) % 12;
        const alteration = semitones > 6 ? semitones - 12 : semitones;
        if (Math.abs(alteration) > 1) return pitchNames[pitch];
        return `${letter}${alteration < 0 ? 'b'.repeat(-alteration) : '#'.repeat(alteration)}`;
    }

    scaleIntervals.forEach((interval, index) => {
        const pitch = (tonicPitch + interval) % 12;
        const letter = letterNames[(startingLetter + index) % letterNames.length];
        names[pitch] = naturalNoteNames[pitch] ?? spellPitch(letter, pitch);
        degrees[pitch] = String(index + 1);
        scalePitches.push(pitch);
        scaleLetterNotes[letter] = { pitch, degree: index + 1 };

        const thirdIndex = (index + 2) % scaleIntervals.length;
        const fifthIndex = (index + 4) % scaleIntervals.length;
        const thirdInterval = scaleIntervals[thirdIndex] + (thirdIndex <= index ? 12 : 0);
        const fifthInterval = scaleIntervals[fifthIndex] + (fifthIndex <= index ? 12 : 0);
        const thirdDistance = thirdInterval - interval;
        const fifthDistance = fifthInterval - interval;
        if (thirdDistance === 4 && fifthDistance === 7) qualities[pitch] = 'major';
        else if (thirdDistance === 3 && fifthDistance === 7) qualities[pitch] = 'minor';
        else if (thirdDistance === 3 && fifthDistance === 6) qualities[pitch] = 'dim';
    });

    for (let pitch = 0; pitch < 12; pitch++) {
        if (names[pitch]) continue;
        names[pitch] = pitchNames[pitch];
        const scaleNote = scaleLetterNotes[names[pitch][0]];
        if (!scaleNote) continue;
        const alteration = (pitch - scaleNote.pitch + 12) % 12;
        if (alteration === 1) degrees[pitch] = `#${scaleNote.degree}`;
        else if (alteration === 11) degrees[pitch] = `b${scaleNote.degree}`;
    }

    if (modeSelect.value === 'major') {
        borrowedMajorChords.forEach(chord => {
            const pitch = (tonicPitch + chord.interval) % 12;
            if (scalePitches.includes(pitch)) return;
            const letter = letterNames[(startingLetter + chord.scaleDegreeIndex) % letterNames.length];
            names[pitch] = naturalNoteNames[pitch] ?? spellPitch(letter, pitch);
            degrees[pitch] = chord.degree;
            qualities[pitch] = 'major';
        });
    }

    return { names, degrees, qualities, scalePitches, borrowedPitches, tonicPitch };
}

function matchSelectedQualityToKey() {
    if (!matchKeyToggle.checked || !selectedNote) return false;
    const quality = getScaleContext().qualities[noteOffsets[selectedNote]];
    if (!quality) return false;

    selectedQuality = quality;
    normalizeSelectedChordOption();
    updateSelectedSegment();
    return true;
}

function normalizeMajorVSelection() {
    const available = modeSelect.value === 'minor' && matchKeyToggle.checked;
    const isFifthDegree = selectedNote
        && getScaleContext().degrees[noteOffsets[selectedNote]] === '5';
    if ((!available || !isFifthDegree) && selectedQuality === 'majorV') {
        selectedQuality = 'major';
        updateSelectedSegment();
    }
    normalizeSelectedChordOption();
}

function getPitchName(pitch) {
    return getScaleContext().names[pitch % 12];
}

function getChordNoteName(midiNote, chordToneIndex) {
    const rootPitch = noteOffsets[selectedNote];
    const rootLetter = getPitchName(rootPitch)[0];
    const rootLetterIndex = letterNames.indexOf(rootLetter);
    const spellingQuality = selectedChordOption === 'sus2' || selectedChordOption === 'sus4'
        ? selectedChordOption
        : selectedQuality;
    const letterStep = chordLetterSteps[spellingQuality][chordToneIndex] ?? 6;
    const letter = letterNames[(rootLetterIndex + letterStep) % letterNames.length];
    const pitch = midiNote % 12;
    let alteration = (pitch - naturalPitchClasses[letter] + 12) % 12;
    if (alteration > 6) alteration -= 12;
    const spelledNote = Math.abs(alteration) > 1
        ? pitchNames[pitch]
        : `${letter}${alteration < 0 ? 'b'.repeat(-alteration) : '#'.repeat(alteration)}`;
    return spelledNote;
}

function updateNoteButtonLabels() {
    const { names, degrees, qualities, scalePitches, borrowedPitches, tonicPitch } = getScaleContext();
    const scalePitchSet = new Set(scalePitches);
    const buttonsByPitch = new Map(noteButtons.map(button => [noteOffsets[button.dataset.note], button]));
    noteButtons.forEach(button => {
        const pitch = noteOffsets[button.dataset.note];
        const name = names[pitch];
        const degree = degrees[pitch];
        const quality = qualities[pitch];
        const isInScale = scalePitchSet.has(pitch);
        const buttonName = isInScale
            ? `${quality && quality !== 'major' ? name[0].toLowerCase() : name[0]}${name.slice(1).replace(/#/g, '♯').replace(/b/g, '♭')}`
            : (chromaticAliases[pitch] ?? name);
        button.querySelector('.note-name').textContent = buttonName;
        button.querySelector('.note-degree').textContent = degree;
        button.classList.toggle('has-alias', !isInScale && Boolean(chromaticAliases[pitch]));
        const isBorrowedRoot = modeSelect.value === 'major'
            && borrowedPitches.includes(pitch)
            && !isInScale;
        button.classList.toggle('borrowed-root', isBorrowedRoot);
        const recommendedQuality = matchKeyToggle.checked && !isBorrowedRoot ? quality : null;
        button.querySelectorAll('.quality-segment').forEach(segment => {
            const isRecommended = segment.dataset.quality === recommendedQuality;
            segment.classList.toggle('key-match', isRecommended);
            const label = button.querySelector(`.quality-label[data-quality="${segment.dataset.quality}"]`);
            label.classList.toggle('key-match', isRecommended);
        });
        const qualityLabel = matchKeyToggle.checked && quality ? `, ${quality} is the key-matched chord` : '';
        button.setAttribute('aria-label', `${buttonName}, scale degree ${degree}. Tap the upper-left segment for major, upper-right for minor, or bottom segment for diminished${qualityLabel}. Keyboard: left or up for major, right for minor, down for diminished.`);
    });
    updateSelectedSegment();

    const chromaticPitches = Array.from({ length: 12 }, (_, offset) => (tonicPitch + offset) % 12)
        .filter(pitch => !scalePitchSet.has(pitch));
    const prioritizedPitches = borrowedPitches.filter(pitch => !scalePitchSet.has(pitch));
    const prioritizedPitchSet = new Set(prioritizedPitches);
    [...scalePitches, ...prioritizedPitches, ...chromaticPitches.filter(pitch => !prioritizedPitchSet.has(pitch))].forEach(pitch => {
        const button = buttonsByPitch.get(pitch);
        if (button) noteGrid.append(button);
    });
}

function updateChordDisplay() {
    const midiNotes = getChordMidiNotes();
    if (!midiNotes.length) {
        chordNotesDisplay.textContent = '';
        if (!pianoPanel.hidden) renderPiano();
        if (!guitarPanel.hidden) renderGuitar();
        return;
    }

    const chordNoteNames = midiNotes.map((midiNote, index) => getChordNoteName(midiNote, index));
    chordNotesDisplay.textContent = `${getSelectedChordName()}: ${chordNoteNames.join(' · ')}`;
    if (!pianoPanel.hidden) renderPiano();
    if (!guitarPanel.hidden) renderGuitar();
}

function renderPiano() {
    if (!selectedNote) {
        pianoDiagram.innerHTML = '<p class="diagram-caption">Choose a note to highlight its chord tones.</p>';
        return;
    }

    const chordNotes = getChordMidiNotes();
    const highlighted = new Set(chordNotes.map(note => note % 12));
    const exactChordNotes = new Set(chordNotes);
    const whiteNotes = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    const blackAfter = { C: 'C#', D: 'D#', F: 'F#', G: 'G#', A: 'A#' };
    const whiteWidth = 28;
    const blackWidth = 17;
    const keyboardHeight = 96;
    const whiteKeys = [];
    let whiteIndex = 0;

    for (let octave = playbackOctave - 1; octave <= playbackOctave; octave++) {
        whiteNotes.forEach(note => {
            whiteKeys.push({
                note,
                octave,
                x: whiteIndex * whiteWidth,
                midi: (octave + 1) * 12 + noteOffsets[note]
            });
            whiteIndex++;
        });
    }

    const whiteKeySvg = whiteKeys.map(key => {
        const noteName = formatMidiNote(key.midi);
        const isChordTone = highlighted.has(key.midi % 12);
        const isActivePianoNote = activePianoNote === key.midi;
        const fill = isChordTone ? '#ffb52e' : '#f6f4ee';
        const ariaLabel = isActivePianoNote
            ? `Sustaining piano note ${noteName}, tap to stop`
            : (exactChordNotes.has(key.midi) && activePianoNote === null
                ? `${noteName}, chord tone`
                : `${noteName}, tap to play this note by itself`);
        const isPressed = isActivePianoNote || (exactChordNotes.has(key.midi) && activePianoNote === null);
        return `<g class="piano-key white-key" role="button" tabindex="0" data-midi="${key.midi}" aria-pressed="${isPressed}" aria-label="${ariaLabel}"><title>${noteName}</title><rect x="${key.x}" y="0" width="${whiteWidth}" height="${keyboardHeight}" fill="${fill}" stroke="#333"/><text x="${key.x + whiteWidth / 2}" y="88" fill="#222" font-size="7" text-anchor="middle">${noteName}</text></g>`;
    }).join('');

    const blackKeySvg = whiteKeys.map(key => {
        const blackNote = blackAfter[key.note];
        if (!blackNote) return '';
        const midi = key.midi + 1;
        const noteName = formatMidiNote(midi);
        const isChordTone = highlighted.has(midi % 12);
        const isActivePianoNote = activePianoNote === midi;
        const fill = isChordTone ? '#ff9800' : '#171717';
        const ariaLabel = isActivePianoNote
            ? `Sustaining piano note ${noteName}, tap to stop`
            : (exactChordNotes.has(midi) && activePianoNote === null
                ? `${noteName}, chord tone`
                : `${noteName}, tap to play this note by itself`);
        const x = key.x + whiteWidth - blackWidth / 2;
        const isPressed = isActivePianoNote || (exactChordNotes.has(midi) && activePianoNote === null);
        return `<g class="piano-key black-key" role="button" tabindex="0" data-midi="${midi}" aria-pressed="${isPressed}" aria-label="${ariaLabel}"><title>${noteName}</title><rect x="${x}" y="0" width="${blackWidth}" height="58" rx="2" fill="${fill}" stroke="#111"/><text x="${x + blackWidth / 2}" y="51" fill="#fff" font-size="6" text-anchor="middle">${noteName}</text></g>`;
    }).join('');

    pianoDiagram.innerHTML = `<svg role="group" aria-label="Playable two-octave piano keyboard. Tap a key to sustain only that note." width="${whiteKeys.length * whiteWidth}" height="${keyboardHeight}" viewBox="0 0 ${whiteKeys.length * whiteWidth} ${keyboardHeight}">${whiteKeySvg}${blackKeySvg}</svg>`;
}

function togglePianoNote(midiNote, restoreFocus = false) {
    if (!selectedNote) return;
    if (activePianoNote === midiNote) {
        activePianoNote = null;
        sustained = false;
    } else {
        activePianoNote = midiNote;
        sustained = true;
    }

    updateChordDisplay();
    updateStatusForSelection();
    if (restoreFocus) pianoDiagram.querySelector(`[data-midi="${midiNote}"]`)?.focus();
    if (audioReady) {
        updatePlayback();
    } else {
        ensureAudioReady()
            .then(updatePlayback)
            .catch(error => {
                console.error('Unable to start piano note audio:', error);
                updateStatus('Piano note audio could not start. Tap a key again to retry.');
            });
    }
}

function handlePianoKeyActivation(event) {
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const key = target.closest('.piano-key');
    if (!key) return;
    event.preventDefault();
    togglePianoNote(Number(key.dataset.midi), event.type === 'keydown');
}

function findGuitarVoicing(rootMidi, chordIntervals, minFret, maxFret) {
    const targetNotes = chordIntervals.map(interval => rootMidi + interval);
    const choices = targetNotes.map(target => {
        const targetPitch = target % 12;
        const positions = [];
        guitarTuning.forEach((openMidi, stringIndex) => {
            for (let fret = minFret; fret <= maxFret; fret++) {
                const midi = openMidi + fret;
                if (midi % 12 === targetPitch) positions.push({ stringIndex, fret, midi });
            }
        });
        return positions;
    });

    let bestVoicing = null;
    let bestScore = Infinity;
    function search(toneIndex, selected, usedStrings) {
        if (toneIndex === choices.length) {
            const frets = selected.map(position => position.fret);
            const lowestNote = selected.reduce((lowest, position) => Math.min(lowest, position.midi), Infinity);
            const frettedPositions = frets.filter(fret => fret > 0);
            const minFret = frettedPositions.length ? Math.min(...frettedPositions) : 0;
            const maxFret = frettedPositions.length ? Math.max(...frettedPositions) : 0;
            const fretSpan = maxFret - minFret;
            const bassPenalty = lowestNote % 12 === rootMidi % 12 ? 0 : 14;
            const stretchPenalty = Math.max(0, fretSpan - 3) * 18;
            const score = fretSpan * 4 + frets.reduce((sum, fret) => sum + fret, 0)
                + bassPenalty + stretchPenalty;
            if (score < bestScore) {
                bestScore = score;
                bestVoicing = [...selected];
            }
            return;
        }

        choices[toneIndex].forEach(position => {
            if (usedStrings.has(position.stringIndex)) return;
            usedStrings.add(position.stringIndex);
            selected.push(position);
            search(toneIndex + 1, selected, usedStrings);
            selected.pop();
            usedStrings.delete(position.stringIndex);
        });
    }

    search(0, [], new Set());
    return bestVoicing;
}

function renderGuitar() {
    if (!selectedNote) {
        guitarDiagram.innerHTML = '<p class="diagram-caption">Choose a note to show its guitar voicings.</p>';
        guitarTabs.textContent = '';
        return;
    }

    const rootMidi = getSelectedRootMidi();
    const chordIntervals = getSelectedChordIntervals();
    const voicings = [
        { name: 'Lower voicing', minFret: 0, maxFret: 5, color: '#f5f5f5' },
        { name: 'Higher voicing', minFret: 7, maxFret: guitarFretLimit, color: '#ffca28' }
    ].map(range => ({
        ...range,
        positions: findGuitarVoicing(rootMidi, chordIntervals, range.minFret, range.maxFret)
    })).filter(voicing => voicing.positions);

    if (!voicings.length) {
        guitarDiagram.innerHTML = '<p class="diagram-caption">No guitar voicing found for this chord.</p>';
        guitarTabs.textContent = '';
        return;
    }
    const left = 40;
    const top = 18;
    const fretWidth = 29;
    const rowHeight = 25;
    const width = left + fretWidth * guitarFretLimit + 8;
    const height = top + rowHeight * 5 + 14;
    const strings = guitarTuning.map((_, index) => {
        const y = top + index * rowHeight;
        return `<text x="2" y="${y + 4}" fill="#bbb" font-size="11">${guitarStringLabels[index]}</text><line x1="${left}" y1="${y}" x2="${width - 4}" y2="${y}" stroke="#d3b88a" stroke-width="${1 + (5 - index) * 0.25}"/>`;
    }).join('');
    const frets = Array.from({ length: guitarFretLimit + 1 }, (_, fret) => {
        const x = left + fret * fretWidth;
        return `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + rowHeight * 5 + 8}" stroke="${fret === 0 ? '#eee' : '#777'}" stroke-width="${fret === 0 ? 4 : 1}"/>`;
    }).join('');
    const markers = voicings.map(voicing => {
        const frettedPositions = voicing.positions.map(position => position.fret).filter(fret => fret > 0);
        const handPosition = frettedPositions.length ? Math.min(...frettedPositions) : 0;
        const getFinger = fret => fret === 0 ? 0 : Math.min(fret - handPosition + 1, 4);
        return voicing.positions.map(position => {
            const x = position.fret === 0 ? left - 12 : left + (position.fret - 0.5) * fretWidth;
            const y = top + position.stringIndex * rowHeight;
            const finger = getFinger(position.fret);
            const fingerLabel = String(finger);
            const chordToneIndex = chordIntervals.findIndex(interval => (rootMidi + interval) % 12 === position.midi % 12);
            const noteName = getChordNoteName(position.midi, chordToneIndex);
            const stringName = guitarStringLabels[position.stringIndex];
            const fretLabel = position.fret === 0 ? 'open' : `fret ${position.fret}`;
            const fingerDescription = finger === 0 ? 'open string' : `finger ${finger}`;
            return `<g><title>${voicing.name}, ${stringName} string, ${fretLabel}, ${noteName}, ${fingerDescription}</title><circle cx="${x}" cy="${y}" r="8" fill="${voicing.color}"/><text x="${x}" y="${y + 3}" fill="#171717" font-size="8" font-weight="bold" text-anchor="middle">${fingerLabel}</text></g>`;
        }).join('');
    }).join('');
    const fretNumbers = Array.from({ length: guitarFretLimit }, (_, index) => {
        const fret = index + 1;
        const x = left + (fret - 0.5) * fretWidth;
        return `<text x="${x}" y="${height - 1}" fill="#999" font-size="9" text-anchor="middle">${fret}</text>`;
    }).join('');

    guitarDiagram.innerHTML = `<svg role="img" aria-label="Six-string guitar fretboard with lower white and higher yellow chord voicings through fret ${guitarFretLimit}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${strings}${frets}${markers}${fretNumbers}</svg>`;
    guitarTabs.textContent = voicings.map(voicing => {
        const positions = new Map(voicing.positions.map(position => [position.stringIndex, position]));
        const tabLines = guitarStringLabels.map((label, index) => {
            const position = positions.get(index);
            return `${label}|--${position ? position.fret : 'x'}--|`;
        });
        return `${voicing.name}\n${tabLines.join('\n')}`;
    }).join('\n\n');
}

function updateStatusForSelection() {
    if (!selectedNote) {
        if (selectedChordOption) {
            updateStatus(`${chordOptionNames[selectedChordOption]} armed for the next chord.`);
            return;
        }
        if (arpeggioToggle.checked) {
            updateStatus('Arpeggio is on. Select a note to start the sequence.');
            return;
        }
        updateStatus('Select a note segment to play.');
        return;
    }

    if (activePianoNote !== null) {
        updateStatus(`Sustaining piano note ${formatMidiNote(activePianoNote)}. Tap it again to stop or another key to switch.`);
        return;
    }

    const chordName = getSelectedChordName();
    if (arpeggioToggle.checked) {
        updateStatus(`Arpeggiating ${chordName} at ${ARPEGGIO_BPM} BPM.`);
        return;
    }

    if (sustained && selectedChordOption) {
        updateStatus(`Sustaining ${chordName}. Tap a note segment to return to its basic chord.`);
    } else if (sustained) {
        updateStatus(`Sustaining ${chordName}. Tap its selected segment again to stop.`);
    } else {
        updateStatus(`Tap a note segment to play ${chordName}.`);
    }
}

function selectChordOption(button) {
    if (button.disabled) return;

    activePianoNote = null;
    const extension = button.dataset.extension;
    setSelectedChordOption(selectedChordOption === extension ? null : extension);
    if (selectedNote) sustained = true;
    updateChordDisplay();
    updateStatusForSelection();
    updatePlayback();
}

function chordQualityForNote(button, quality) {
    const isFifthInMinorKey = modeSelect.value === 'minor'
        && matchKeyToggle.checked
        && getScaleContext().degrees[noteOffsets[button.dataset.note]] === '5';
    return quality === 'major' && isFifthInMinorKey ? 'majorV' : quality;
}

function selectNoteButton(button, quality) {
    const hadSelectedNote = Boolean(selectedNote);
    activePianoNote = null;
    selectedNote = button.dataset.note;
    selectedQuality = chordQualityForNote(button, quality);
    if (hadSelectedNote) setSelectedChordOption(null);
    normalizeSelectedChordOption();
    setSelection(noteButtons, button);
    updateSelectedSegment(button);
    normalizeMajorVSelection();
    updateStatusForSelection();
    updateChordDisplay();
    updatePlayback();
}

function qualityAtNotePosition(button, event) {
    const keyQuality = getScaleContext().qualities[noteOffsets[button.dataset.note]];
    if (event.type === 'keydown') {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') return 'major';
        if (event.key === 'ArrowRight') return 'minor';
        if (event.key === 'ArrowDown') return 'dim';
    }
    if (event.type !== 'pointerdown') {
        return matchKeyToggle.checked && keyQuality ? keyQuality : 'major';
    }

    const bounds = button.getBoundingClientRect();
    const x = ((event.clientX - bounds.left - button.clientLeft) / button.clientWidth) * 72 - 36;
    const y = ((event.clientY - bounds.top - button.clientTop) / button.clientHeight) * 72 - 36;
    if (Math.hypot(x, y) <= 16.5) {
        return matchKeyToggle.checked && keyQuality ? keyQuality : 'major';
    }

    const angle = Math.atan2(y, x) * 180 / Math.PI;
    if (angle >= 150 || angle < -90) return 'major';
    if (angle >= -90 && angle < 30) return 'minor';
    return 'dim';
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
    if (arpeggioEventId !== null) {
        Tone.Transport.clear(arpeggioEventId);
        Tone.Transport.stop();
        Tone.Transport.position = 0;
        arpeggioEventId = null;
        arpeggioStep = 0;
    }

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
    const playbackRequested = arpeggioToggle.checked || sustained;
    if (!audioReady || !playbackRequested || !selectedNote || layers.length === 0) {
        releaseChord();
        return;
    }

    if (activePianoNote !== null) {
        const pianoKey = `piano:${activePianoNote}:${playbackOctave}`;
        if (pianoKey === activeChordKey) return;

        releaseChord();
        const now = Tone.now();
        layers.forEach(layer => {
            const note = Tone.Frequency(activePianoNote + layer.octave, 'midi').toNote();
            layer.activeNotes = [note];
            layer.player.triggerAttack(layer.activeNotes, now);
        });
        activeChordKey = pianoKey;
        return;
    }

    const chordKey = `${selectedNote}:${selectedQuality}:${selectedChordOption ?? 'triad'}:${playbackOctave}:${arpeggioToggle.checked ? 'arpeggio' : 'chord'}`;
    if (chordKey === activeChordKey) return;

    releaseChord();
    const rootMidi = getSelectedRootMidi();
    const chordIntervals = getSelectedChordIntervals();

    if (arpeggioToggle.checked) {
        const chordNotes = chordIntervals.map(interval => rootMidi + interval);
        const highestRoot = rootMidi + 12;
        const sequence = [...chordNotes, highestRoot, highestRoot, ...chordNotes.slice().reverse()];
        Tone.Transport.bpm.value = ARPEGGIO_BPM;
        arpeggioEventId = Tone.Transport.scheduleRepeat(time => {
            const midiNote = sequence[arpeggioStep];
            layers.forEach(layer => {
                const note = Tone.Frequency(midiNote + layer.octave, 'midi').toNote();
                layer.player.triggerAttackRelease(note, '16n', time);
            });
            arpeggioStep = (arpeggioStep + 1) % sequence.length;
        }, '16n');
        Tone.Transport.start();
        activeChordKey = chordKey;
        return;
    }

    const now = Tone.now();

    layers.forEach(layer => {
        const chordMidiNotes = layer.bassOnly
            ? [rootMidi + layer.octave]
            : chordIntervals.map(interval => rootMidi + interval + layer.octave);
        layer.activeNotes = [...new Set(chordMidiNotes)]
            .map(note => Tone.Frequency(note, 'midi').toNote());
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

function beginPress(button, pointerId, event) {
    if (button.classList.contains('chord-option-btn')) {
        pressed.set(pointerId, button);
        button.classList.add('playing');
        selectChordOption(button);
        if (selectedNote) {
            ensureAudioReady()
                .then(updatePlayback)
                .catch(error => {
                    console.error('Unable to start chord audio:', error);
                    updateStatus('Audio could not start. Tap a button again to retry.');
                });
        }
        return;
    }

    const noteQuality = qualityAtNotePosition(button, event);
    const chordQuality = chordQualityForNote(button, noteQuality);
    const unavailableArmedOption = !selectedNote
        && selectedChordOption === 'm7dim7'
        && chordQuality === 'minor';

    const stopSustaining = sustained
        && !arpeggioToggle.checked
        && activePianoNote === null
        && selectedNote === button.dataset.note
        && selectedQuality === chordQuality
        && !selectedChordOption;
    if (stopSustaining) {
        pressed.set(pointerId, button);
        button.classList.add('playing');
        sustained = false;
        updateStatusForSelection();
        updatePlayback();
        return;
    }

    selectNoteButton(button, chordQuality);
    pressed.set(pointerId, button);
    button.classList.add('playing');

    sustained = Boolean(selectedNote);
    updateStatusForSelection();
    if (unavailableArmedOption) {
        updateStatus('M7 / dim7 is unavailable for minor chords; the minor triad is selected.');
    }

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
        beginPress(button, event.pointerId, event);
    });
    button.addEventListener('pointerup', event => endPress(event.pointerId));
    button.addEventListener('pointercancel', event => endPress(event.pointerId));
    button.addEventListener('lostpointercapture', event => endPress(event.pointerId));

    button.addEventListener('keydown', event => {
        const isQualityArrow = button.classList.contains('note-btn')
            && ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(event.key);
        if ((event.key === ' ' || event.key === 'Enter' || isQualityArrow) && !event.repeat) {
            event.preventDefault();
            beginPress(button, 'keyboard', event);
        }
    });
    button.addEventListener('keyup', event => {
        if (event.key === ' ' || event.key === 'Enter'
            || ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
            endPress('keyboard');
        }
    });
    button.addEventListener('blur', () => endPress('keyboard'));
}

function toggleInstrumentPanel(panel, button, otherPanel, otherButton, render) {
    const shouldOpen = panel.hidden;
    panel.hidden = !shouldOpen;
    button.setAttribute('aria-expanded', String(shouldOpen));
    if (shouldOpen) {
        otherPanel.hidden = true;
        otherButton.setAttribute('aria-expanded', 'false');
        render();
    }
}

noteButtons.forEach(button => {
    createNoteQualitySegments(button);
    button.setAttribute('aria-pressed', 'false');
    bindButton(button);
});
chordOptionButtons.forEach(button => {
    button.setAttribute('aria-pressed', 'false');
    bindButton(button);
});
pianoDiagram.addEventListener('click', handlePianoKeyActivation);
pianoDiagram.addEventListener('keydown', handlePianoKeyActivation);
updateChordOptionButtons();
normalizeMajorVSelection();
updateNoteButtonLabels();
updateChordDisplay();
updateStatusForSelection();

keySelect.addEventListener('change', () => {
    matchSelectedQualityToKey();
    normalizeMajorVSelection();
    updateNoteButtonLabels();
    updateChordDisplay();
    updateStatusForSelection();
    updatePlayback();
});
octaveSelect.addEventListener('change', () => setPlaybackOctave(octaveSelect.value));
modeSelect.addEventListener('change', () => {
    matchSelectedQualityToKey();
    normalizeMajorVSelection();
    updateNoteButtonLabels();
    updateChordDisplay();
    updateStatusForSelection();
    updatePlayback();
});
matchKeyToggle.addEventListener('change', () => {
    matchSelectedQualityToKey();
    normalizeMajorVSelection();
    updateNoteButtonLabels();
    updateChordDisplay();
    updateStatusForSelection();
    updatePlayback();
});
arpeggioToggle.addEventListener('change', () => {
    updateStatusForSelection();
    if (arpeggioToggle.checked && selectedNote) {
        ensureAudioReady()
            .then(updatePlayback)
            .catch(error => {
                console.error('Unable to start chord arpeggio:', error);
                updateStatus('Arpeggio could not start. Tap the switch again to retry.');
            });
        return;
    }
    updatePlayback();
});

pianoToggle.addEventListener('click', () => {
    toggleInstrumentPanel(pianoPanel, pianoToggle, guitarPanel, guitarToggle, renderPiano);
});
guitarToggle.addEventListener('click', () => {
    toggleInstrumentPanel(guitarPanel, guitarToggle, pianoPanel, pianoToggle, renderGuitar);
});

if (window.Tone) layers = createLayers();
else updateStatus('Audio library failed to load. Check your connection and reload.');

instrumentSelect.addEventListener('change', () => {
    setPlaybackOctave(DEFAULT_INSTRUMENT_OCTAVE, false);
    releaseChord();
    layers.forEach(layer => {
        layer.player.dispose();
        layer.effects.forEach(effect => effect.dispose());
    });
    layers = createLayers();
    updateChordDisplay();
    updateStatusForSelection();
    updatePlayback();
});

window.addEventListener('blur', () => {
    for (const pointerId of pressed.keys()) endPress(pointerId);
});
