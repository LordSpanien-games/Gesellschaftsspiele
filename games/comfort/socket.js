const { Server } = require('socket.io');
const RandomLetterGenerator = require('./letterGenerator');

module.exports = (io) => {
    const generator = new RandomLetterGenerator();

    io.on('connection', (socket) => {
        socket.on('requestLetter', () => {
            const letter = generator.generateLetter();
            socket.emit('letterResult', { letter });
        });
    });
};