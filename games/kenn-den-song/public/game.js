/* Kenn den Song - Spiellogik (Hauptseite) */
(function () {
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
    state.resolveTimer = setInterval(function () {
      state.resolveSecondsLeft -= 1;
      if (state.resolveSecondsLeft <= 0) {
        clearResolveTimer();
        resolveSong();
        return;
      }
      el('timer-info').textContent = 'Noch ' + state.resolveSecondsLeft + ' Sekunden zum Raten!';
    }, 1000);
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

  function selectedSource() {
    var checked = document.querySelector('input[name="source"]:checked');
    return checked ? checked.value : 'youtube';
  }

  function showError(message) {
    var box = el('settings-error');
    box.textContent = message;
    box.classList.remove('hidden');
  }

  function bindSourceOptions() {
    var options = el('source-options');
    options.addEventListener('change', function () {
      Array.prototype.forEach.call(options.querySelectorAll('.option'), function (opt) {
        var input = opt.querySelector('input');
        opt.classList.toggle('selected', !!(input && input.checked));
      });
    });
  }

  // ---- Neue Funktionen ----

  /**
   * Gib alle verfügbaren Tags aus songs.json zurück.
   * Format: { key: "weihnachts", label: "Weihnachtslieder" }
   */
  function getAllTags() {
    if (!state.songs) return [];
    var tags = {};
    // Durchlaufe alle Quellen
    for (var src in state.songs) {
      var songs = state.songs[src];
      for (var i = 0; i < songs.length; i++) {
        var s = songs[i];
        if (s.tags && Array.isArray(s.tags)) {
          for (var t = 0; t < s.tags.length; t++) {
            var tag = s.tags[t];
            if (!tags[tag]) {
              // Label aus dem Tag ableiten (z.B. "weihnachten" -> "Weihnachtslieder")
              var labelMap = {
                "weihnachts": "Weihnachtslieder",
                "deutsche": "Deutsche Lieder",
                "80s": "80er",
                "pop": "Pop",
                "rock": "Rock",
                "90s": "90er",
                "kids": "Kinderlieder",
                "party": "Party",
              };
              tags[tag] = labelMap[tag] || tag.replace(/^[a-z]/, function (c) { return c.toUpperCase(); });
            }
          }
        }
      }
    }
    // In Array von Objekten umwandeln
    var result = [];
    for (var k in tags) {
      result.push({ key: k, label: tags[k] });
    }
    return result.sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  /**
   * Filmiere Songs basierend auf Playlist-Modus und ausgewählten Tags.
   * @param {Array} songs - Roh-Songliste von einer Quelle
   * @param {string} mode - 'alle', 'auswahl', 'ausschließen'
   * @param {Array} selectedTags - Array von Tag-Schlüsseln, die ausgewählt sind
   * @returns {Array} Gefilterte Songliste
   */
  function filterSongsByPlaylists(songs, mode, selectedTags) {
    if (!songs || songs.length === 0) return [];
    if (mode === 'alle') return songs;

    var tagSet = new Set(selectedTags || []);
    var filtered = [];

    for (var i = 0; i < songs.length; i++) {
      var s = songs[i];
      var songTags = (s.tags && Array.isArray(s.tags)) ? s.tags : [];

      var hasAny = songTags.some(function (t) { return tagSet.has(t); });

      if (mode === 'auswahl') {
        // Nur Lieder einschließen, die mindestens ein ausgewähltes Tag haben
        if (hasAny) filtered.push(s);
      } else if (mode === 'ausschließen') {
        // Lieder ausschließen, die ein ausgewähltes Tag haben
        if (!hasAny) filtered.push(s);
      }
    }
    return filtered;
  }

  /**
   * Wähle zufällig ein Rateziel für die Runde.
   * Gibt einen von: 'title', 'artist', 'year', 'decade', 'year-plus-5', 'year-plus-10' zurück.
   */
  function pickRandomTargetType() {
    var types = ['title', 'artist', 'year', 'decade', 'year-plus-5', 'year-plus-10'];
    return types[Math.floor(Math.random() * types.length)];
  }

  /**
   * Zeige nur das Eingabefeld, das zum aktuellen Rateziel passt, und leere/deaktiviere es.
   * @param {string} targetType - eines der gültigen Typen
   */
  function updateGuessUI(targetType) {
    state.targetType = targetType;

    var labels = {
      'title': 'Songtitel',
      'artist': 'Interpret/Komponist',
      'year': 'Jahr (genau)',
      'decade': 'Jahrzehnt (z.B. 1980)',
      'year-plus-5': 'Jahr (±5 Jahre)',
      'year-plus-10': 'Jahr (±10 Jahre)'
    };

    var display = el('target-type-display');
    if (display) {
      display.textContent = 'Zufallsziel: ' + (labels[targetType] || 'Wähle Ziel');
    }

    var field = (targetType === 'title') ? 'guess-title'
      : (targetType === 'artist') ? 'guess-artist'
      : (targetType === 'year' || targetType === 'decade' || targetType === 'year-plus-5' || targetType === 'year-plus-10') ? 'guess-year'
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
      if (targetType === 'decade') {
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
   * Weise den aktuellen Spieler / Team an und zeige den Indikator.
   */
  function updateCurrentPlayerIndicator() {
    if (state.mode === 'solo') {
      el('score-info').textContent = 'Punkte: ' + state.score;
      el('target-type-display').textContent = 'Zufallsziel: ' + state.targetType;
      return;
    }

    // Mehrspieler oder Team
    if (state.mode === 'mehrspieler') {
      // Spieler rundenbasiert: jeder Runde ein anderer Spieler (einfach)
      var playerName = 'Spieler ' + (state.currentPlayerIndex + 1);
      el('score-info').textContent = 'Punkte: ' + (state.playerScores ? state.playerScores[state.currentPlayerIndex] || 0 : state.score);
      el('target-type-display').textContent = 'Zufallsziel: ' + state.targetType + ' (Spieler ' + (state.currentPlayerIndex + 1) + ')';
      // Button "Nächster Spieler" für nach der Auflösung
      // Wir fügen ihn später dynamisch hinzu, falls nötig
      return;
    }

    // Team-Modus: 2 Teams, abwechselnd
    if (state.mode === 'team') {
      // Einfaches Runden-System: Team A, dann Team B, dann Team A...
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
   * Wertung basierend auf aktuellem Rateziel auswerten.
   * Liefert {titleOk, artistOk, yearOk, points, [zusätzliche felder je nach Typ]}
   */
  function evaluateRound(song) {
    var guessTitle = el('guess-title').value;
    var guessArtist = el('guess-artist').value;
    var guessYear = el('guess-year').value;

    var result = KDS.evaluate(song, guessTitle, guessArtist, guessYear, state.targetType);
    return result;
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

  // ---- Endneue Funktionen ---

  function bindRoundEndButtons() {
    // Event-Listener für Rundeneffekt-Buttons (ohne cloneNode/duplicate-IDs)
    var btnSkip = el('btn-skip');
    if (btnSkip) {
      btnSkip.addEventListener('click', skipRound);
    }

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

    var btnAbort = el('btn-abort');
    if (btnAbort) {
      btnAbort.addEventListener('click', abortGame);
    }

    var btnAgain = el('btn-again');
    if (btnAgain) {
      btnAgain.addEventListener('click', startGame);
    }

    var btnResolve = el('btn-resolve');
    if (btnResolve) {
      btnResolve.addEventListener('click', function () {
        resolveSong();
      });
    }
  }

  function selectedPlaylistMode() {
    var checked = document.querySelector('input[name="playlist-mode"]:checked');
    return checked ? checked.value : 'alle';
  }

  function selectedPlaylistTags() {
    var checks = document.querySelectorAll('#playlist-checks input[type="checkbox"]:checked');
    return Array.prototype.map.call(checks, function (cb) { return cb.value; });
  }

  function startGame() {
    el('settings-error').classList.add('hidden');

    if (!state.songs) {
      showError('Songliste konnte nicht geladen werden.');
      return;
    }

    var source = selectedSource();
    var list = state.songs[source] || [];
    if (!list.length) {
      showError('Fuer diese Quelle gibt es noch keine Songs.');
      return;
    }

    // Playlist-Filter anwenden (alle / nur bestimmte / ausschliessen)
    var plMode = selectedPlaylistMode();
    var plTags = selectedPlaylistTags();
    if (plMode !== 'alle' && plTags.length > 0) {
      list = filterSongsByPlaylists(list, plMode, plTags);
    }
    if (!list.length) {
      showError('Keine Songs fuer diese Playlist-Auswahl.');
      return;
    }

    var rounds = parseInt(el('rounds').value, 10);
    if (!isFinite(rounds) || rounds < 1) rounds = 1;
    if (rounds > 50) rounds = 50;
    el('rounds').value = rounds;

    // Dauer: leer = ganzer Song, sonst Sekunden (auch mm:ss)
    state.durationLimit = parseDurationInput();

    // Modus und Spielerzahl
    state.mode = el('modus').value || 'solo';
    state.playerCount = parseInt(el('player-count').value, 10) || 1;
    if (state.mode === 'solo') state.playerCount = 1;

    if (state.mode === 'mehrspieler') {
      state.playerScores = [];
      for (var p = 0; p < state.playerCount; p++) state.playerScores.push(0);
    } else {
      state.playerScores = null;
    }
    if (state.mode === 'team') {
      state.teamScores = { A: 0, B: 0 };
    } else {
      state.teamScores = null;
    }

    var queue = [];
    while (queue.length < rounds) queue = queue.concat(KDS.shuffle(list));

    state.source = source;
    state.rounds = rounds;
    state.queue = queue.slice(0, rounds);
    state.index = 0;
    state.score = 0;
    state.currentPlayerIndex = 0;

    showScreen('game');
    nextRound();
  }

  function nextRound() {
    if (state.index >= state.rounds) {
      showSummary();
      return;
    }

    // Frist/Countdown der vorherigen Runde zurücksetzen
    clearResolveTimer();
    state.pendingSong = null;
    state.resolveDone = false;
    el('phase-reveal').classList.add('hidden');

    // Zufälliges Rateziel für diese Runde ermitteln
    state.targetType = pickRandomTargetType();

    var song = state.queue[state.index];
    state.active = true;

    // UI aktualisieren
    el('phase-play').classList.remove('hidden');
    el('phase-reveal').classList.add('hidden');

    // Rateziel im UI anzeigen
    el('target-type-display').textContent = 'Zufallsziel (diesmal): ' + state.targetType;

    // Sichtbare Eingabefelder anpassen
    updateGuessUI(state.targetType);

    var field = (state.targetType === "title") ? "guess-title" : (state.targetType === "artist") ? "guess-artist" : (state.targetType === "year" || state.targetType === "decade" || state.targetType === "year-plus-5" || state.targetType === "year-plus-10") ? "guess-year" : null;
    if (field) { el(field).value = ""; el(field).disabled = false; }

    // Modus-spezifisches Zurücksetzen
    if (state.mode === 'mehrspieler') {
      // Spieler-Index für diese Runde setzen (einfach: immer denselben Runden-Index modulo Spieleranzahl)
      state.currentPlayerIndex = state.index % state.playerCount;
    } else if (state.mode === 'team') {
      // Team-Indikator aktualisieren
      updateCurrentPlayerIndicator();
    }

    state.elapsed = 0;
    el('timer-info').textContent = KDS.formatTime(0);
    stopTicker();
    state.ticker = setInterval(function () {
      state.elapsed += 1;
      el('timer-info').textContent = KDS.formatTime(state.elapsed);
    }, 1000);

    killPlayer();
    state.player = KDS.createPlayer(state.source, song, function () {
      onSongEnd(song);
    }, state.durationLimit);
  }

  function resultLine(label, ok, guess, answer) {
    var row = document.createElement('div');
    var status = document.createElement('span');
    status.className = ok ? 'ok' : 'no';
    status.textContent = ok ? 'richtig' : 'falsch';

    var text = document.createElement('span');
    var ownGuess = String(guess || '').trim();
    text.textContent = label + ': ' + status.textContent +
      (ok ? '' : '  (deine Antwort: \"' + (ownGuess || '-') + '\", Loesung: \"' + answer + '\")');
    status.className = ok ? 'ok' : 'no';
    row.appendChild(status);
    row.appendChild(text);
    return row;
  }

  function onSongEnd(song) {
    if (!state.active) return;
    state.active = false;
    stopTicker();
    killPlayer();
    state.player = null;

    // Nicht sofort auflösen: 30-Sekunden-Raterunde beginnen.
    // phase-play bleibt sichtbar, Eingabefelder bleiben editierbar.
    state.pendingSong = song;
    state.resolveDone = false;
    startResolveCountdown();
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
    // Modus-adjustierte Maximalpunkte
    var maxForMode;
    if (state.mode === 'solo') { maxForMode = state.rounds * 3; }
    else if (state.mode === 'mehrspieler') { maxForMode = state.rounds * 3; }
    else { maxForMode = state.rounds * 3; }

    el('summary-score').textContent = state.score + ' von ' + maxForMode + ' Punkten';

    var detail = state.rounds + ' Runden  ·  Quelle: ' + state.source.charAt(0).toUpperCase() + state.source.slice(1);
    if (state.mode !== 'solo') {
      detail += '  ·  Modus: ' + state.mode;
      if (state.mode === 'mehrspieler' && state.playerCount) { detail += ' (' + state.playerCount + ' Spieler)'; }
      if (state.mode === 'team') { detail += ' (Team-Modus)'; }
    }
    el('summary-detail').textContent = detail;

    showScreen('summary');
  }

  function renderPlaylistChecks() {
    var container = el('playlist-checks');
    if (!container) return;
    var tags = getAllTags();
    container.innerHTML = '';
    tags.forEach(function (t) {
      var label = document.createElement('label');
      label.textContent = t.label;
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.value = t.key;
      label.appendChild(input);
      container.appendChild(label);
    });
  }

  function renderNewPlaylistTags() {
    var container = el('new-playlist-tags');
    if (!container) return;
    var tags = getAllTags();
    container.innerHTML = '';
    tags.forEach(function (t) {
      var label = document.createElement('label');
      label.textContent = t.label;
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.value = t.key;
      label.appendChild(input);
      container.appendChild(label);
    });
  }

  function loadAndRenderPlaylists() {
    renderPlaylistChecks();
    renderNewPlaylistTags();
  }

  function init() {
    bindSourceOptions();

    // Round-Ende-Buttons binden
    bindRoundEndButtons();

    // Mode- und Playlist-Einstellungen hinzufügen
    el('btn-start').addEventListener('click', startGame);

    // Playlist-Modus ändern filtern songs neu, wenn schon geladen
    var playlistModeRadios = document.querySelectorAll('input[name="playlist-mode"]');
    if (playlistModeRadios.length > 0) {
      playlistModeRadios.forEach(function (radio) {
        radio.addEventListener('change', function () {
          var mode = radio.value;
          // Playlist-Selektion UI nur anzeigen wenn nicht "alle"
          var checksContainer = document.getElementById('playlist-checks');
          var newPlaylistBtn = document.getElementById('btn-new-playlist-toggle');
          var hide = mode === 'alle';
          if (checksContainer) checksContainer.classList.toggle('hidden', hide);
          if (newPlaylistBtn) newPlaylistBtn.classList.toggle('hidden', hide);
          // Filtern wird beim nächsten Song-Neustart in startGame() übernommen
        });
      });
      // Initial: da "alle" standardmäßig gewählt ist, playlisten versteckt halten
      var checksContainer = document.getElementById('playlist-checks');
      var newPlaylistBtn = document.getElementById('btn-new-playlist-toggle');
      if (checksContainer) checksContainer.classList.add('hidden');
      if (newPlaylistBtn) newPlaylistBtn.classList.add('hidden');
    }

    // Neue Playlist erstellen Form
    var newPlaylistBtn = document.getElementById('btn-new-playlist-toggle');
    if (newPlaylistBtn) {
      newPlaylistBtn.addEventListener('click', function () {
        var form = document.getElementById('new-playlist-form');
        form.classList.toggle('hidden');
      });
    }

    // Neue Playlist absenden
    var newPlaylistForm = document.getElementById('new-playlist-form');
    if (newPlaylistForm) {
      newPlaylistForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var nameInput = document.getElementById('new-playlist-name');
        var tagCheckboxes = document.querySelectorAll('#new-playlist-tags input[type="checkbox"]:checked');
        var selectedTags = Array.from(tagCheckboxes).map(function (cb) { return cb.value; });

        if (!nameInput.value.trim()) {
          alert('Bitte einen Namen für die neue Playlist eingeben.');
          return;
        }

        // In localStorage speichern (einfacher Ansatz)
        var playlists = JSON.parse(localStorage.getItem('kds_playlists') || '[]');
        playlists.push({
          name: nameInput.value.trim(),
          tags: selectedTags
        });
        localStorage.setItem('kds_playlists', JSON.stringify(playlists));

        // UI aktualisieren: Tag-Checks neu laden
        loadAndRenderPlaylists();

        // Form zurücksetzen
        form.classList.add('hidden');
        newPlaylistForm.reset();
      });
    }

    // Modus-Auswahl beobachten
    var modusSelect = document.getElementById('modus');
    if (modusSelect) {
      modusSelect.addEventListener('change', function () {
        var selectedValue = modusSelect.value;
        state.mode = selectedValue;
        // Player Count anzeigen/verstecken je nach Modus
        var playerCountLabel = document.querySelector('label[for="player-count"]');
        if (playerCountLabel) {
          if (selectedValue === 'solo') {
            playerCountLabel.textContent = 'Anzahl Spieler / Teams (Standard: 1)';
          } else {
            playerCountLabel.textContent = 'Anzahl Spieler / Teams';
          }
        }
        // State aktualisieren
        if (selectedValue === 'solo') {
          state.playerCount = 1;
          state.playerScores = null;
          state.teamScores = null;
        }
      });
    }

    // Player Count ändern
    var playerCountSelect = document.getElementById('player-count');
    if (playerCountSelect) {
      playerCountSelect.addEventListener('change', function () {
        state.playerCount = parseInt(playerCountSelect.value, 10) || 1;
      });
    }

    // Dauer-Eingabefeld beobachten (Optional: Live-Vorschau)
    var durationInput = document.getElementById('duration-limit');
    if (durationInput) {
      durationInput.addEventListener('blur', function () {
        // Dauer beim Verlassen des Feldes parsen und ggf. visual feedback geben
        parseDurationInput(); // Wert wird verwendet, wenn Runde gestartet wird
      });
    }

    KDS.loadSongs()
      .then(function (songs) {
        state.songs = songs;
        loadAndRenderPlaylists();
      })
      .catch(function () {
        showError('Songliste konnte nicht geladen werden (songs.json).');
      });
  }

  init();
})();