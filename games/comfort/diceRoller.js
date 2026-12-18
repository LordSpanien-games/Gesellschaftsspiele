class DiceRoller {
    roll(count, sides) {
        const results = [];
        for (let i = 0; i < count; i++) {
            results.push(Math.floor(Math.random() * sides) + 1);
        }
        return results;
    }
}

module.exports = DiceRoller;