/* Kenn den Song - Socket.IO Namespace (Platzhalter).
   Das Spiel nutzt primär die HTTP-Static-Seite und lädt songs.json per fetch.
   Dieser Namespace steht für spätere Echtzeit-Funktionen (z. B. Multiplayer)
   zur Verfügung, verhindert aber keinen Fehler, wenn er leer bleibt. */

const { Server } = require('socket.io');

module.exports = (io) => {
  const kdsIO = io.of('/kenn-den-song');

  kdsIO.on('connection', (socket) => {
    console.log('Kenn den Song socket connected:', socket.id);

    socket.on('disconnect', () => {
      console.log('Kenn den Song socket disconnected:', socket.id);
    });
  });
};
