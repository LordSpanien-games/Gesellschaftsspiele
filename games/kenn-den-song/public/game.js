/* Kenn den Song - Spiellogik (Hauptseite) */

'use strict';

var state = {
  songs: null,
  source: 'youtube',
  rounds: 5,
  queue: [],
  index: 0,
  score: 0,
  player: null,
  ticker: null,
  elapsed: 0,
  active: false,
  durationLimit: null,

  // Auflösung nach Songende (30-Sekunden-Frist, dann "Auflösen" oder Auto)
  resolveTimer: null,
  resolveSecondsLeft: 0,
  pendingSong: null,
  resolveDone: false,

  // Neues: Modus und Multiplayer-State
  mode: 'solo',          // 'solo' | 'mehrspieler' | 'team'
  playerCount: 1,        // 1-6
  currentPlayerIndex: 0, // für Mehrspieler: aktueller Spieler
  playerScores: null,    // Array von Punkten pro Spieler
  teamScores: null,      // {A: number, B: number} für Team-Modus
  targetType: 'year',    // aktuelles Rateziel: title|artist|year|decade|year-plus-5|year-plus-10
};

function el(id) { return document.getElementById(id); }

function showScreen(name) {
  ['settings', 'game', 'summary'].forEach(function (screen) {
    el('screen-' + screen).classList.toggle('hidden', screen !== name);
  });
}

function stopTicker() {
  if (state.ticker) {
    clearInterval(state.ticker);
    state.ticker = null;
  }
}

function killPlayer() {
  if (state.player) {
    state.player.abort();
    state.player = null;
  }
}

/* ---- Auflösung nach Songende: 30-Sekunden-Raterunde ---- */

var RESOLVE_SECONDS = 30;

function clearResolveTimer() {
  if (state.resolveTimer) {
    clearInterval(state.resolveTimer);
    state.resolveTimer = null;
  }
  state.resolveSecondsLeft = 0;
}

/**
 * Startet die 30-Sekunden-Frist nach Songende.
 * Während der Frist bleibt phase-play sichtbar und die Eingabefelder editierbar.
 * Läuft die Frist ab, wird die Auflösung automatisch ausgelöst.
 */
function startResolveCountdown() {
  clearResolveTimer();
  state.resolveSecondsLeft = RESOLVE_SECONDS;
  el('timer-info').textContent = 'Noch ' + RESOLVE_SECONDS + ' Sekunden zum Raten!';
  var deadline = Date.now() + RESOLVE_SECONDS * 1000;
  state.resolveTimer = setInterval(function () {
    var left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (left <= 0) {
      clearResolveTimer();
      resolveSong();
      return;
    }
    state.resolveSecondsLeft = left;
    el('timer-info').textContent = 'Noch ' + left + ' Sekunden zum Raten!';
  }, 250);
}

/**
 * Auflösung auslösen: per Klick auf "Auflösen" oder nach Ablauf der 30-Sekunden-Frist.
 * Wertet aus, addiert Punkte und zeigt phase-reveal.
 */
function resolveSong() {
  if (state.resolveDone) return;
  state.resolveDone = true;
  var song = state.pendingSong;
  state.pendingSong = null;
  if (!song) return;

  clearResolveTimer();

  var verdict = evaluateRound(song);
  addPoints(verdict.points);
  showRoundResult(song, verdict);

  // Nach der Auflösung: Nächsten Spieler/Team vorbereiten
  if (state.mode === 'mehrspieler' && state.index < state.rounds - 1) {
    // Nächsten Spieler für nächste Runde setzen (wird in nextRound via currentPlayerIndex erledigt)
  }
  if (state.mode === 'team' && state.index < state.rounds - 1) {
    // Team wechselt automatisch in nextRound
  }
}

/**
 * Zeige das Ergebnis (phase-reveal) für einen Song an.
 */
function showRoundResult(song, verdict) {
  el('meta-title').textContent = song.title;
  el('meta-artist').textContent = song.artist;
  el('meta-sub').textContent =
    'Dauer: ' + KDS.formatTime(song.duration || 0) +
    '  ·  Jahr: ' + (song.year || '?') +
    '  ·  Quelle: ' + state.source.charAt(0).toUpperCase() + state.source.slice(1);

  var result = el('result');
  result.innerHTML = '';
  result.appendChild(resultLine('Titel', verdict.titleOk, el('guess-title').value, song.title));
  result.appendChild(resultLine('Interpret', verdict.artistOk, el('guess-artist').value, song.artist));
  result.appendChild(resultLine('Jahr', verdict.yearOk, el('guess-year').value, song.year));

  // Zusätzliche Infos je nach Target-Type anzeigen
  if (state.targetType === 'decade' && verdict.decadeOk !== undefined) {
    var decadeLine = document.createElement('div');
    decadeLine.textContent = 'Jahrzehnt: ' + (verdict.decadeOk ? 'treffer' : 'verfehlt');
    result.appendChild(decadeLine);
  }
  if (state.targetType === 'year-plus-5' && verdict.within5 !== undefined) {
    var within5Line = document.createElement('div');
    within5Line.textContent = '±5 Jahre: ' + (verdict.within5 ? 'innerhalb' : 'außerhalb');
    result.appendChild(within5Line);
  }
  if (state.targetType === 'year-plus-10' && verdict.within10 !== undefined) {
    var within10Line = document.createElement('div');
    within10Line.textContent = '±10 Jahre: ' + (verdict.within10 ? 'innerhalb' : 'außerhalb');
    result.appendChild(within10Line);
  }

  var points = document.createElement('div');
  points.className = 'points';
  points.textContent = 'Punkte fuer diese Runde: ' + verdict.points;
  result.appendChild(points);

  el('score-info').textContent = 'Punkte: ' + (state.mode === 'solo' ? state.score : (state.mode === 'mehrspieler' ? (state.playerScores ? state.playerScores.reduce(function (a, b) { return a + b; }, 0) : 0) : (state.teamScores ? (state.teamScores.A || 0 + state.teamScores.B || 0) : 0)));

  el('btn-next').textContent = state.index < state.rounds - 1 ? 'Nächster Song' : 'Ergebnis anzeigen';
  el('phase-reveal').classList.remove('hidden');
}

function resultLine(label, ok, guess, answer) {
  var row = document.createElement('div');
  var status = document.createElement('span');
  status.className = ok ? 'ok' : 'no';
  status.textContent = ok ? 'richtig' : 'falsch';

  var text = document.createElement('span');
  var ownGuess = String(guess || '').trim();
  text.textContent = label + ': ' + status.textContent +
    (ok ? '' : '  (deine Antwort: "' + (ownGuess || '-') + '", Loesung: "' + answer + '")');
  row.appendChild(status);
  row.appendChild(text);
  return row;
}

/* ---- Endneue Funktionen ---- */

function onSongEnd(song) {
  if (!state.active) return;
  state.active = false;
  startResolveCountdown();  // <-- Add this line to start the timer
  stopTicker();
  killPlayer();
  state.player = null;
}

function skipRound() {
  if (!state.active) return;
  state.active = false;
  killPlayer();
  stopTicker();
  state.index += 1;
  nextRound();
}

function abortGame() {
  state.active = false;
  killPlayer();
  stopTicker();
  clearResolveTimer();
  state.pendingSong = null;
  state.resolveDone = false;
  showScreen('settings');
}

function showSummary() {
  stopTicker();
  state.active = false;
  var maxPoints = state.rounds * 3; // max 3 points pro Runde (title/artist/year)
  // Modus-anpassete Maximalpunkte
  if (state.mode === 'solo') { maxPoints = state.rounds * 3; }
  else if (state.mode === 'mehrspieler') { maxPoints = state.rounds * 3; }
  else { maxPoints = state.rounds * 3; }

  el('summary-score').textContent = state.score + ' von ' + maxPoints + ' Punkten';

  var detail = state.rounds + ' Runden  ·  Quelle: ' + state.source.charAt(0).toUpperCase() + state.source.slice(1);
  if (state.mode !== 'solo') {
    detail += '  ·  Modus: ' + state.mode;
    if (state.mode === 'mehrspieler' && state.playerCount) { detail += ' (' + state.playerCount + ' Spieler)'; }
    if (state.mode === 'team') { detail += ' (Team-Modus)'; }
  }
  el('summary-detail').textContent = detail;

  showScreen('summary');
}

/**
 * Wertung basierend auf aktuellem Rateziel auswerten.
 * Liefert {titleOk, artistOk, yearOk, points, [zusätzliche felder je nach Typ]}
 */
function evaluateRound(song) {
  var guessTitle = el('guess-title').value;
  var guessArtist = el('guess-artist').value;
  var guessYear = el('guess-year').value;

  return KDS.evaluate(song, guessTitle, guessArtist, guessYear, state.targetType);
}

/**
 * Erhöhe den Punktestand des aktuellen Spielers/Teams.
 */
function addPoints(points) {
  if (state.mode === 'solo') {
    state.score += points;
  } else if (state.mode === 'mehrspieler') {
    if (state.playerScores && state.playerScores[state.currentPlayerIndex] !== undefined) {
      state.playerScores[state.currentPlayerIndex] += points;
    }
  } else if (state.mode === 'team') {
    var teamKey = (state.index % 2 === 0) ? 'A' : 'B';
    if (state.teamScores && state.teamScores[teamKey] !== undefined) {
      state.teamScores[teamKey] += points;
    }
  }
  updateScoreDisplay();
}

/**
 * Zeige den Gesamtpunktestand im UI.
 */
function updateScoreDisplay() {
  if (state.mode === 'solo') {
    el('score-info').textContent = 'Punkte: ' + state.score;
  } else if (state.mode === 'mehrspieler') {
    var total = 0;
    if (state.playerScores) {
      state.playerScores.forEach(function (p) { total += p; });
    }
    el('score-info').textContent = 'Punkte: ' + total;
  } else if (state.mode === 'team') {
    var total = 0;
    if (state.teamScores) {
      for (var k in state.teamScores) { total += state.teamScores[k]; }
    }
    el('score-info').textContent = 'Punkte: ' + total;
  }
}

/**
 * Weise neue Punktzahl für den aktuellen Spieler/Team zu (wird nach Auswertung aufgerufen).
 * @param {number} points - Punkte, die hinzugefügt werden sollen
 */
function setCurrentPlayerScore(points) {
  if (state.mode === 'solo') {
    state.score = points;
  } else if (state.mode === 'mehrspieler') {
    if (state.playerScores) {
      state.playerScores[state.currentPlayerIndex] = points;
    }
  } else if (state.mode === 'team') {
    var teamKey = (state.index % 2 === 0) ? 'A' : 'B';
    if (state.teamScores) {
      state.teamScores[teamKey] = points;
    }
  }
  updateScoreDisplay();
}

/**
 * Parse the duration input from the text field.
 * Leer -> null (volle Dauer).
 * Numerisch -> Sekunden.
 * Format "mm:ss" -> Sekunden.
 * @returns {number|null} Sekunden oder null für volle Dauer.
 */
function parseDurationInput() {
  var input = el('duration-limit').value.trim();
  if (input === '') return null; // leer = ganze Dauer

  // Versuche "mm:ss" zu parsen
  var match = input.match(/^(\d+):(\d+)$/);
  if (match) {
    var minutes = parseInt(match[1], 10);
    var seconds = parseInt(match[2], 10);
    if (!isNaN(minutes) && !isNaN(seconds)) {
      return minutes * 60 + seconds;
    }
  }

  // Einfache Zahl (Sekunden)
  var secs = parseInt(input, 10);
  if (!isNaN(secs) && secs >= 0) {
    return secs;
  }

  // Fallback: volle Dauer
  return null;
}

/**
 * Weise neuen Modus für den aktuellen Spieler/Team an und zeige den Indikator an.
 */
function updateCurrentPlayerIndicator() {
  if (state.mode === 'solo') {
    el('score-info').textContent = 'Punkte: ' + state.score;
    el('target-type-display').textContent = 'Zufallsziel: ' + state.targetType;
    return;
  }

  // Mehrspieler oder Team
  if (state.mode === 'mehrspieler') {
    var playerName = 'Spieler ' + (state.currentPlayerIndex + 1);
    el('score-info').textContent = 'Punkte: ' + (state.playerScores ? state.playerScores[state.currentPlayerIndex] || 0 : state.score);
    el('target-type-display').textContent = 'Zufallsziel: ' + state.targetType + ' (Spieler ' + (state.currentPlayerIndex + 1) + ')';
    return;
  }

  // Team-Modus: 2 Teams, abwechselnd
  if (state.mode === 'team') {
    var teamKey = (state.index % 2 === 0) ? 'A' : 'B';
    var teamLabel = 'Team ' + teamKey;
    if (state.teamScores && state.teamScores[teamKey] !== undefined) {
      el('score-info').textContent = 'Punkte: ' + state.teamScores[teamKey];
    } else {
      el('score-info').textContent = 'Punkte: 0';
    }
    el('target-type-display').textContent = 'Zufallsziel: ' + state.targetType + ' (' + teamLabel + ')';
    return;
  }
}

/**
 * Zeige nur das Eingabefeld, das zum aktuellen Rateziel passt, und leere/deaktiviere es.
 * @param {string} targetType - eines der gültigen Typen
 */
function updateGuessUI(targetType) {
  state.targetType = targetType;

  var isKlassik = selectedCategory() === 'klassik';

  var labels = {
    'title': 'Songtitel',
    'artist': isKlassik ? 'Komponist' : 'Interpret/Komponist',
    'year': isKlassik ? 'Jahr (Uraufführung)' : 'Jahr (genau)',
    'decade': isKlassik ? 'Jahrzehnt (Uraufführung, z.B. 1780)' : 'Jahrzehnt (z.B. 1980)',
    'year-plus-5': isKlassik ? 'Jahr (Uraufführung, ±5 Jahre)' : 'Jahr (±5 Jahre)',
    'year-plus-10': isKlassik ? 'Jahr (Uraufführung, ±10 Jahre)' : 'Jahr (±10 Jahre)'
  };

  var display = el('target-type-display');
  if (display) {
    display.textContent = 'Zufallsziel: ' + (labels[targetType] || 'Wähle Ziel');
  }

  var field = (state.targetType === 'title') ? 'guess-title'
    : (state.targetType === 'artist') ? 'guess-artist'
    : (state.targetType === 'year' || state.targetType === 'decade' || state.targetType === 'year-plus-5' || state.targetType === 'year-plus-10') ? 'guess-year'
    : null;

  ['guess-title', 'guess-artist', 'guess-year'].forEach(function (id) {
    var input = el(id);
    var label = document.querySelector('label[for="' + id + '"]');
    var show = id === field;
    if (input) input.classList.toggle('hidden', !show);
    if (label) label.classList.toggle('hidden', !show);
    if (show && input) {
      input.value = '';
      input.disabled = false;
    }
  });

  // Hinweis am Jahres-Eingabefeld je nach Ziel
  var yearInput = el('guess-year');
  if (yearInput) {
    if (isKlassik) {
      yearInput.placeholder = 'z.B. 1791 (Uraufführung)';
    } else if (targetType === 'decade') {
      yearInput.placeholder = 'z.B. 1984 (Jahrzehnt zaehlt)';
    } else if (targetType === 'year-plus-5') {
      yearInput.placeholder = 'z.B. 1991 (±5 Jahre)';
    } else if (targetType === 'year-plus-10') {
      yearInput.placeholder = 'z.B. 1991 (±10 Jahre)';
    } else {
      yearInput.placeholder = 'z.B. 1991';
    }
  }
}

/**
 * Neue Playlist erstellen (deaktiviert - Playlists sind nun losgelöst vom Spiel)
 * @param {string} name - Playlist-Name (wird ignoriert)
 */
function createNewPlaylist(name) {
  // Playlists sind nun unabhängig vom Spiel - diese Funktion ist ein Placeholder
}

/**
 * Spiel starten. Läd Songs basierend auf gewählter Kategorie und startet die erste Runde.
 */
function startGame() {
  el('settings-error').classList.add('hidden');

  if (!state.songs) {
    showError('Songliste wird geladen...');
    setTimeout(startGame, 500);
    // Timeout nach 5 Sekunden
    setTimeout(function() {
      if (!state.songs) {
        showError('Songliste konnte nicht geladen werden. Bitte Seite neu laden.');
      }
    }, 5000);
    return;
  }

  var source = selectedSource();
  var category = selectedCategory();
  var allSongs = state.songs[category] || [];
  if (!allSongs.length) {
    showError('Für diese Kategorie gibt es noch keine Songs.');
    return;
  }
  // Nur Songs nehmen, die für die gewählte Quelle abspielbar sind
  // (z. B. YouTube braucht videoId/embedUrl). Silent rounds vermeiden.
  var list = allSongs.filter(function (song) {
    if (source === 'youtube') {
      return !!song.videoId || /youtube\.com\/embed\//.test(song.embedUrl || '');
    }
    if (source === 'spotify') {
      return !!song.embedUrl && /spotify\.com/.test(song.embedUrl || '');
    }
    if (source === 'jamendo') {
      return !!song.audioUrl || !!song.embedUrl;
    }
    return true;
  });
  if (!list.length) {
    showError('Keine spielbaren Songs für diese Quelle in der Kategorie.');
    return;
  }

  // Songs mischen und in Queue setzen, dann erste Runde beginnen.
  // Falls die gefilterte Liste kürzer ist als state.rounds, wird die Länge der Liste begrenzt,
  // damit keine unspielbaren Runden entstehen.
  var effectiveRounds = Math.min(state.rounds, list.length);
  state.rounds = effectiveRounds;
  state.queue = KDS.shuffle(list).slice(0, state.rounds);
  state.index = 0;
  state.score = 0;
  state.resolveDone = false;
  state.active = true;

  showScreen('game');

  // Modus-spezifischen Reset durchführen
  if (state.mode === 'mehrspieler') {
    state.currentPlayerIndex = 0;
    if (!state.playerScores) {
      state.playerScores = new Array(state.playerCount).fill(0);
    }
  }
  if (state.mode === 'team') {
    state.teamScores = { A: 0, B: 0 };
  }

  // "Laufdauer"-Eingabe aus dem Settings parsen (null = Ganze Dauer)
  state.durationLimit = parseDurationInput();

  // Rateziel zufällig wählen und UI aktualisieren
  var initialTarget = pickRandomTargetType();
  updateGuessUI(initialTarget);

  // Ersten Song laden
  nextRound();
}

/**
 * Nächsten Song aus der Queue laden und anzeigen.
 */
function nextRound() {
  if (state.index >= state.rounds) {
    // Alle Runden gespielt
    showSummary();
    return;
  }

  // Runde im UI aktualisieren
  el('round-info').textContent = 'Runde ' + (state.index + 1) + '/' + state.rounds;

  // Alte Ergebnis-Anzeige entfernen und phase-reveal ausblenden
  el('result').innerHTML = '';
  el('phase-reveal').classList.add('hidden');

  // Aktuellen Song aus Queue laden
  var song = state.queue[state.index];
  if (!song) {
    // Fallback: zufälligen Song aus der Kategorie
    var keys = Object.keys(state.songs || {});
    if (keys.length > 0) {
      var cat = keys[0];
      var songs = state.songs[cat] || [];
      if (songs.length > 0) {
        song = songs[0];
      }
    }
    if (!song) {
      showError('Keine Songs verfügbar.');
      return;
    }
  }

  state.pendingSong = song;
  state.resolveDone = false;

  // Song-Daten im UI anzeigen
  el('meta-title').textContent = song.title;
  el('meta-artist').textContent = song.artist;
  el('meta-sub').textContent =
    'Dauer: ' + KDS.formatTime(song.duration || 0) +
    '  ·  Jahr: ' + (song.year || '?') +
    '  ·  Quelle: ' + state.source.charAt(0).toUpperCase() + state.source.slice(1);

  // Eingabefelder setzen (falls nötig) und Rateziel fest - jedes Mal neu zufällig
  var targetType = pickRandomTargetType();
  updateGuessUI(targetType);

  // Player-Objekt erstellen
  var playerSource = selectedSource();
  state.player = KDS.createPlayer(playerSource, song, onSongEnd, state.durationLimit);
  state.active = true;

  // Song-Timer starten: zählt verbrachte Sekunden (abgeleitet von der echten Zeit,
    // damit setInterval-Drift kein Einfluss hat)
    state.elapsed = 0;
    el('timer-info').textContent = KDS.formatTime(0);
    var tickerStartAt = Date.now();
    state.ticker = setInterval(function () {
      state.elapsed = Math.floor((Date.now() - tickerStartAt) / 1000);
      el('timer-info').textContent = KDS.formatTime(state.elapsed);
    }, 250);
}

/**
 * Bindet Event-Listener an die Rundeneffekt-Buttons (Abbrechen, Auflösen, Nächster).
 */
function bindRoundEndButtons() {
  // Event-Listener für "Abbrechen"-Button
  var btnSkip = el('btn-skip');
  if (btnSkip) {
    btnSkip.addEventListener('click', skipRound);
  }

  // Event-Listener für "Nächster"-Button
  var btnNext = el('btn-next');
  if (btnNext) {
    btnNext.addEventListener('click', function () {
      // Runden-Index weiterschalten, damit der naechste Song aus der Queue kommt
      if (state.index < state.rounds - 1) {
        state.index += 1;
      }
      nextRound();
    });
  }

  // Event-Listener für "Abbrechen"-Button (Game beenden)
  var btnAbort = el('btn-abort');
  if (btnAbort) {
    btnAbort.addEventListener('click', abortGame);
  }

  // Event-Listener für "Nochmal"-Button
  var btnAgain = el('btn-again');
  if (btnAgain) {
    btnAgain.addEventListener('click', startGame);
  }

  // Event-Listener für "Auflösen"-Button
  var btnResolve = el('btn-resolve');
  if (btnResolve) {
    btnResolve.addEventListener('click', function () {
      resolveSong();
    });
  }
}

/**
 * Wähle zufällig ein Rateziel für die Runde.
 */
function pickRandomTargetType() {
  var types = ['title', 'artist', 'year', 'decade', 'year-plus-5', 'year-plus-10'];
  return types[Math.floor(Math.random() * types.length)];
}

/**
 * Zeige nur das Eingabefeld, das zum aktuellen Rateziel passt, und leere/deaktiviere es.
 * @param {string} targetType - eines der gültigen Typen
 */


function init() {
    // "Runde starten"-Button verbinden
    el('btn-start').addEventListener('click', startGame);

    // Source-Optionen binden
    bindSourceOptions();

    // Rundeneffekt-Buttons binden
    bindRoundEndButtons();
    
    // Songs laden und erste Runde starten
    KDS.loadSongs()
      .then(function (songs) {
        state.songs = songs;
      })
      .catch(function () {
        showError('Songliste konnte nicht geladen werden (songs.json).');
      });
  }
  
  // Starte das Spiel
  init();
  

/**
 * Zeigt eine Fehlermeldung im Settings-Bereich an.
 * @param {string} msg - Die anzuzeigende Fehlermeldung
 */
function showError(msg) {
  var err = el('settings-error');
  if (err) {
    err.textContent = msg;
    err.classList.remove('hidden');
  } else {
    console.error(msg);
  }
}

/**
 * Gibt den ausgewählten Source-Wert zurück (youtube|spotify|jamendo).
 * @returns {string}
 */
function selectedSource() {
  var radios = document.getElementsByName('source');
  for (var i = 0; i < radios.length; i++) {
    if (radios[i].checked) return radios[i].value;
  }
  return 'youtube';
}

/**
 * Gibt den ausgewählten Kategorie-Wert zurück.
 * @returns {string}
 */
function selectedCategory() {
  var sel = el('category-select');
  return sel ? sel.value : '';
}

/**
 * Bindet Event-Listener an die Source-Radio-Buttons.
 */
function bindSourceOptions() {
  var radios = document.getElementsByName('source');
  for (var i = 0; i < radios.length; i++) {
    radios[i].addEventListener('change', function () {
      // Source-Änderung: falls KDS existiert und eine bindSource-Methode hat, aufrufen
      if (typeof KDS !== 'undefined' && typeof KDS.bindSource === 'function') {
        KDS.bindSource(selectedSource());
      }
    });
  }
}

/* ---- Ende der Datei ---- */
