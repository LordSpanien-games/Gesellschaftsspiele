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
    durationLimit: null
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

    var rounds = parseInt(el('rounds').value, 10);
    if (!isFinite(rounds) || rounds < 1) rounds = 1;
    if (rounds > 50) rounds = 50;
    el('rounds').value = rounds;

    var durationSel = el('duration-limit').value;
    state.durationLimit = (durationSel === 'full') ? null : parseInt(durationSel, 10);

    var queue = [];
    while (queue.length < rounds) queue = queue.concat(KDS.shuffle(list));

    state.source = source;
    state.rounds = rounds;
    state.queue = queue.slice(0, rounds);
    state.index = 0;
    state.score = 0;

    showScreen('game');
    nextRound();
  }

  function nextRound() {
    if (state.index >= state.rounds) {
      showSummary();
      return;
    }

    var song = state.queue[state.index];
    state.active = true;

    el('phase-play').classList.remove('hidden');
    el('phase-reveal').classList.add('hidden');
    el('guess-title').value = '';
    el('guess-artist').value = '';
    el('guess-year').value = '';
    el('guess-title').disabled = false;
    el('guess-artist').disabled = false;
    el('guess-year').disabled = false;
    el('round-info').textContent = 'Runde ' + (state.index + 1) + '/' + state.rounds;
    el('score-info').textContent = 'Punkte: ' + state.score;
    el('play-status').textContent = 'Der Song laeuft ...';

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
      (ok ? '' : '  (deine Antwort: "' + (ownGuess || '-') + '", Loesung: "' + answer + '")');

    status.className = ok ? 'ok' : 'no';
    row.appendChild(status);
    row.appendChild(text);
    return row;
  }

  function onSongEnd(song) {
    if (!state.active) return;
    state.active = false;
    stopTicker();
    state.player = null;

    var guessTitle = el('guess-title').value;
    var guessArtist = el('guess-artist').value;
    var guessYear = el('guess-year').value;
    el('guess-title').disabled = true;
    el('guess-artist').disabled = true;
    el('guess-year').disabled = true;
    el('phase-play').classList.add('hidden');

    var verdict = KDS.evaluate(song, guessTitle, guessArtist, guessYear);
    state.score += verdict.points;
    state.index += 1;

    el('meta-title').textContent = song.title;
    el('meta-artist').textContent = song.artist;
    el('meta-sub').textContent =
      'Dauer: ' + KDS.formatTime(song.duration || 0) +
      '  ·  Jahr: ' + (song.year || '?') +
      '  ·  Quelle: ' + state.source.charAt(0).toUpperCase() + state.source.slice(1);

    var result = el('result');
    result.innerHTML = '';
    result.appendChild(resultLine('Titel', verdict.titleOk, guessTitle, song.title));
    result.appendChild(resultLine('Interpret', verdict.artistOk, guessArtist, song.artist));
    result.appendChild(resultLine('Jahr', verdict.yearOk, guessYear, song.year));

    var points = document.createElement('div');
    points.className = 'points';
    points.textContent = 'Punkte fuer diese Runde: ' + verdict.points;
    result.appendChild(points);

    el('score-info').textContent = 'Punkte: ' + state.score;
    el('btn-next').textContent = state.index < state.rounds ? 'Naechster Song' : 'Ergebnis anzeigen';
    el('phase-reveal').classList.remove('hidden');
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
    showScreen('settings');
  }

  function showSummary() {
    stopTicker();
    state.active = false;
    var max = state.rounds * 3;
    el('summary-score').textContent = state.score + ' von ' + max + ' Punkten';
    el('summary-detail').textContent =
      state.rounds + ' Runden  ·  Quelle: ' +
      state.source.charAt(0).toUpperCase() + state.source.slice(1);
    showScreen('summary');
  }

  function init() {
    bindSourceOptions();

    el('btn-start').addEventListener('click', startGame);
    el('btn-next').addEventListener('click', nextRound);
    el('btn-skip').addEventListener('click', skipRound);
    el('btn-abort').addEventListener('click', abortGame);
    el('btn-again').addEventListener('click', function () { showScreen('settings'); });

    KDS.loadSongs()
      .then(function (songs) { state.songs = songs; })
      .catch(function () {
        showError('Songliste konnte nicht geladen werden (songs.json).');
      });
  }

  init();
})();
