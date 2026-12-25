/* Kenn den Song - gemeinsamer Spieler-Mechanismus fuer alle Quellen.
   Der Player laeuft unsichtbar (per CSS ausserhalb des Viewports),
   es laeuft nur der Ton. Metadaten werden erst nach Songende aufgeloest. */
(function (global) {
  'use strict';

  var SOURCES = ['youtube', 'spotify', 'jamendo'];

  /* Sicherheits-Timer, falls kein "Songende"-Event kommt (Sekunden nach Dauer) */
  var END_BUFFER = { youtube: 30, spotify: 3, jamendo: 15 };

  var songsPromise = null;

  function loadSongs() {
    if (!songsPromise) {
      songsPromise = fetch('/kenn-den-song/songs.json', { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('songs.json konnte nicht geladen werden');
          return res.json();
        })
        .catch(function (err) {
          songsPromise = null;
          throw err;
        });
    }
    return songsPromise;
  }

  function hiddenBox() {
    var el = document.getElementById('kds-hidden-box');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kds-hidden-box';
      document.body.appendChild(el);
    }
    return el;
  }

  var ytPromise = null;

  function loadYouTubeAPI() {
    if (global.YT && global.YT.Player) return Promise.resolve(global.YT);
    if (!ytPromise) {
      ytPromise = new Promise(function (resolve, reject) {
        var previous = global.onYouTubeIframeAPIReady;
        global.onYouTubeIframeAPIReady = function () {
          if (typeof previous === 'function') previous();
          resolve(global.YT);
        };
        var tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.onerror = function () {
          ytPromise = null;
          reject(new Error('YouTube IFrame API nicht erreichbar'));
        };
        document.head.appendChild(tag);
      });
    }
    return ytPromise;
  }

  /* startet einen versteckten Player fuer die Quelle, onEnd() feuert beim Songende */
  function createPlayer(source, song, onEnd, timeLimit) {
    var host = hiddenBox();
    host.innerHTML = '';

    var done = false;
    var guard = null;
    var cleanups = [];

    function finish(notify) {
      if (done) return;
      done = true;
      if (guard) {
        clearTimeout(guard);
        guard = null;
      }
      cleanups.splice(0).forEach(function (fn) {
        try { fn(); } catch (e) { /* egal */ }
      });
      host.innerHTML = '';
      if (notify !== false && typeof onEnd === 'function') onEnd();
    }

    var duration = Number(song && song.duration) || 0;
    var buffer = END_BUFFER[source] || 15;
    /* timeLimit in Sekunden (aus game.js) – wenn angegeben,Song nach genau dieser Zeit beenden; sonst wie gehabt bis Songende */
    var timeLimitSec = typeof timeLimit === 'number' && timeLimit > 0 ? timeLimit : null;
    var cutOffSec;
    if (timeLimitSec) {
      cutOffSec = timeLimitSec;
    } else if (duration > 0) {
      cutOffSec = duration + buffer;
    } else {
      cutOffSec = buffer;
    }
    guard = setTimeout(finish, cutOffSec * 1000);

    if (source === 'youtube') {
      var videoId = song.videoId || String(song.embedUrl || '').split('/').filter(Boolean).pop();
      loadYouTubeAPI()
        .then(function (YT) {
          if (done || !videoId) return;
          var holder = document.createElement('div');
          host.appendChild(holder);
          var player = new YT.Player(holder, {
            width: '640',
            height: '360',
            videoId: videoId,
            playerVars: {
              autoplay: 1,
              controls: 0,
              disablekb: 1,
              playsinline: 1,
              rel: 0,
              modestbranding: 1,
              iv_load_policy: 3
            },
            events: {
              onReady: function (e) {
                try { e.target.playVideo(); } catch (err) { /* egal */ }
              },
              onStateChange: function (e) {
                if (e.data === YT.PlayerState.ENDED) finish();
              }
            }
          });
          cleanups.push(function () {
            try { player.destroy(); } catch (err) { /* egal */ }
          });
        })
        .catch(function () {
          finish();
        });
    } else if (source === 'spotify') {
      var iframe = document.createElement('iframe');
      iframe.className = 'kds-embed';
      iframe.title = 'Spotify Player';
      iframe.src = song.embedUrl + (song.embedUrl.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=1';
      iframe.setAttribute('allow', 'autoplay; encrypted-media; fullscreen');
      iframe.setAttribute('allowfullscreen', 'true');
      host.appendChild(iframe);
      /* Spotify-Embeds melden kein Songende -> Timer ueber die Songdauer */
    } else if (source === 'jamendo') {
      var audio = document.createElement('audio');
      audio.className = 'kds-embed';
      audio.preload = 'auto';
      audio.src = song.audioUrl || song.embedUrl;
      audio.addEventListener('ended', function () { finish(); }, { once: true });
      host.appendChild(audio);
      var play = audio.play();
      if (play && typeof play.catch === 'function') play.catch(function () { /* egal */ });
      cleanups.push(function () {
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch (err) { /* egal */ }
      });
    } else {
      finish();
    }

    return {
      stop: function () { finish(true); },
      abort: function () { finish(false); },
      isEnded: function () { return done; }
    };
  }

  function shuffle(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function formatTime(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    var m = Math.floor(s / 60);
    var rest = s % 60;
    return m + ':' + (rest < 10 ? '0' : '') + rest;
  }

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ß/g, 'ss')
      .replace(/&/g, ' and ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function matches(guess, answer) {
    var g = normalize(guess);
    var a = normalize(answer);
    if (!g || !a) return false;
    if (g === a) return true;
    return (g.length >= 3 && a.indexOf(g) >= 0) || (a.length >= 3 && g.indexOf(a) >= 0);
  }

  function evaluate(song, titleGuess, artistGuess, yearGuess) {
    var titleOk = matches(titleGuess, song.title);
    var artistOk = matches(artistGuess, song.artist);
    var yearOk = false;
    if (yearGuess && song.year) {
      var yg = String(yearGuess).trim();
      if (yg === String(song.year)) yearOk = true;
    }
    var points = (titleOk ? 2 : 0) + (artistOk ? 1 : 0) + (yearOk ? 1 : 0);
    return {
      titleOk: titleOk,
      artistOk: artistOk,
      yearOk: yearOk,
      points: points
    };
  }

  global.KDS = {
    SOURCES: SOURCES,
    loadSongs: loadSongs,
    createPlayer: createPlayer,
    shuffle: shuffle,
    formatTime: formatTime,
    normalize: normalize,
    matches: matches,
    evaluate: evaluate
  };
})(window);
