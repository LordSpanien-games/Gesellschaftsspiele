/* Demo-/Test-Seiten: selbe Mechanik wie das Hauptspiel, eine feste Quelle. */
(function () {
  'use strict';

  var source = document.body.getAttribute('data-source') || 'youtube';
  var songs = null;
  var player = null;
  var ticker = null;
  var elapsed = 0;

  function el(id) { return document.getElementById(id); }

  function stopTicker() {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function setStatus(text) {
    el('status').textContent = text;
  }

  function killPlayer() {
    if (player) {
      player.abort();
      player = null;
    }
  }

  function reset() {
    stopTicker();
    killPlayer();
    elapsed = 0;
    el('timer').textContent = KDS.formatTime(0);
    el('reveal').classList.add('hidden');
    el('btn-stop').classList.add('hidden');
    el('btn-play').textContent = 'Zufaelligen Song abspielen';
  }

  function play() {
    if (!songs) {
      setStatus('Songliste konnte nicht geladen werden.');
      return;
    }
    var list = songs[source] || [];
    if (!list.length) {
      setStatus('Fuer diese Quelle gibt es noch keine Songs.');
      return;
    }

    stopTicker();
    killPlayer();
    el('reveal').classList.add('hidden');

    var song = KDS.shuffle(list)[0];
    elapsed = 0;
    el('timer').textContent = KDS.formatTime(0);
    setStatus('Song laeuft ... Titel & Interpret werden erst nach Songende angezeigt.');
    el('btn-play').classList.add('hidden');
    el('btn-stop').classList.remove('hidden');

    ticker = setInterval(function () {
      elapsed += 1;
      el('timer').textContent = KDS.formatTime(elapsed);
    }, 1000);

    player = KDS.createPlayer(source, song, function () {
      reveal(song);
    });
  }

  function reveal(song) {
    stopTicker();
    player = null;
    el('meta-title').textContent = song.title;
    el('meta-artist').textContent = song.artist;
    el('meta-sub').textContent =
      'Dauer: ' + KDS.formatTime(song.duration || 0) +
      '  ·  Quelle: ' + source.charAt(0).toUpperCase() + source.slice(1);
    el('reveal').classList.remove('hidden');
    el('btn-stop').classList.add('hidden');
    el('btn-play').classList.remove('hidden');
    el('btn-play').textContent = 'Nochmal abspielen';
    setStatus('Song vorbei - Metadaten freigeschaltet.');
  }

  function stopWithoutReveal() {
    stopTicker();
    killPlayer();
    player = null;
    el('btn-stop').classList.add('hidden');
    el('btn-play').classList.remove('hidden');
    el('btn-play').textContent = 'Nochmal abspielen';
    setStatus('Gestoppt - Metadaten bleiben verborgen, da der Song nicht zu Ende lief.');
  }

  function init() {
    el('btn-play').addEventListener('click', play);
    el('btn-stop').addEventListener('click', stopWithoutReveal);
    KDS.loadSongs()
      .then(function (data) { songs = data; setStatus('Bereit.'); })
      .catch(function () { setStatus('Songliste konnte nicht geladen werden (songs.json).'); });
  }

  init();
})();
