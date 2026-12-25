/* Kenn den Song - Socket.IO Namespace (Platzhalter).
   Der Namespace wird bereits von server.js erstellt und hier direkt genutzt. */

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log('Kenn den Song socket connected:', socket.id);

    socket.on('disconnect', () => {
      console.log('Kenn den Song socket disconnected:', socket.id);
    });
  });
};
