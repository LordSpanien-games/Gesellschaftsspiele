const RandomLetterGenerator = require('./letterGenerator');
const WordGenerator = require('./wordGenerator');
const DiceRoller = require('./diceRoller');

module.exports = (io) => {
    const letterGen = new RandomLetterGenerator();
    const wordGen = new WordGenerator();
    const diceGen = new DiceRoller();

    io.on('connection', (socket) => {
        socket.on('requestLetter', () => {
            const letter = letterGen.generateLetter();
            socket.emit('letterResult', { letter });
        });

        socket.on('requestWord', () => {
            const word = wordGen.generateWord();
            socket.emit('wordResult', { word });
        });

        socket.on('rollDice', ({ count = 1, sides = 6 }) => {
            const results = diceGen.roll(count, sides);
            const sum = results.reduce((a, b) => a + b, 0);
            socket.emit('diceResult', {
                result: `${results.join(', ')}  (Summe: ${sum})`
            });
        });
    });
};