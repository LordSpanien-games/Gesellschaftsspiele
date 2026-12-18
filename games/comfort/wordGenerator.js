const fs = require('fs');
const path = require('path');

class WordGenerator {
    constructor() {
        this.words = [];
        const wordlistPath = path.join(__dirname, '../../shared/data/wordlist.json');
        try {
            const raw = fs.readFileSync(wordlistPath, 'utf-8');
            this.words = JSON.parse(raw);
        } catch (e) {
            console.warn('Wordlist nicht gefunden:', e.message);
        }
    }

    generateWord() {
        if (this.words.length === 0) return 'Kein Wort verfügbar';
        return this.words[Math.floor(Math.random() * this.words.length)];
    }
}

module.exports = WordGenerator;