# Gesellschaftsspiele

Ein Launcher für vier Partyspiele, die alle im selben Raum auf Handys oder
Laptops gespielt werden. Jedes Spiel läuft in einem eigenen Socket.IO-Namespace
und hat eine eigene Lobby, Regeln-Seite und Punktelogik.

## Die Spiele

| Spiel | Pfad | Kurzbeschreibung |
|---|---|---|
| 🎲 **Erzähl keinen Scheiß** | `/erzaehl` | Baue geheime Sätze oder Wörter unauffällig in echte Gespräche ein. Punkte über Bestätigung oder Aufdecken. |
| 🎭 **Cyrano** | `/cyrano` | Schreibe zu einem Begriff eine Strophe, stimme über die besten ab und steige den Turm hoch. |
| 🔄 **So aber anders** | `/so-aber-anders` | Erkläre einen Begriff nur durch Umschreibungen. Tabuwörter und ein Kontrolleur machen es tricky. Mit der Option **Möser Mamster** muss jedes Wort deiner Beschreibung mit demselben Buchstaben beginnen. |
| 💬 **Das eine Wort** | `/das-eine-wort` | Ein Spieler rät, alle anderen geben je einen Hinweis. Duplikate werden gemeinsam markiert. |
| 🎵 **Kenn den Song** | `/kenn-den-song` | Nur Ton, kein sichtbares Video – ratet Titel und Interpret. Quelle wählbar (YouTube / Spotify / Jamendo), Metadaten erst nach Songende. |

## Installation

**Variante 1 – mit Git (empfohlen)**

```bash
git clone https://github.com/LordSpanien-games/Gesellschaftsspiele.git
cd Gesellschaftsspiele
npm install
npm start
```

**Variante 2 – als ZIP von GitHub**

Auf GitHub „Code" → „Download ZIP", entpacken, im Ordner:

```bash
npm install
npm start
```

Beide Varianten starten den Launcher danach auf http://localhost:3000

### Automatisches Update

`npm start` holt **vor** dem eigentlichen Start immer die neuesten Dateien vom
Repository. Das Update läuft über `scripts/update.js`, das per npm-`prestart`-Hook
vor `server.js` ausgeführt wird.

**Bei Git-Installation:**

1. `git fetch origin <branch>`
2. Falls der Remote-Stand neuer ist: lokale Versionen verwerfen und auf den
   Remote-Stand setzen (`git reset --hard`)
3. Falls sich `package-lock.json` geändert hat oder `node_modules` fehlt:
   `npm install`
4. Danach startet der Server

**Bei ZIP-Installation** (kein `.git`-Ordner vorhanden) lädt das Skript das
Repository-Archiv selbst von GitHub, entpackt es und kopiert die Dateien in den
lokalen Ordner. Über einen ETag-Vergleich wird nur heruntergeladen, wenn sich
etwas geändert hat. Dateien, die es im Repository nicht mehr gibt, werden
entfernt.

In beiden Fällen bleiben lokale Daten unangetastet: `node_modules`, die
Spielhistorie (`playerhistory.json`) und gespeicherte Sessions. Bei Git- werden
eigene Änderungen mit `git stash` ausgelagert (mit `git stash pop`
zurückholbar) statt gelöscht.

Offline-Verhalten: Ist das Repository nicht erreichbar, gibt es eine Warnung und
der Server startet mit der lokal vorhanden Version.

Update überspringen:

```bash
SKIP_UPDATE=1 npm start
```

## Projektstruktur

```
server.js                  Express + Socket.IO, registriert die 4 Namespaces
scripts/update.js          Auto-Update beim Start
public/                    Launcher-Startseite
games/
  erzaehl/                 router.js, socket.js, sentences.js, public/, data/
  cyrano/                  router.js, socket.js, public/
  so-aber-anders/          router.js, socket.js, public/, data/wordlists/
  das-eine-wort/           router.js, socket.js, public/, data/
```

## Technik

- Node.js (ab 18)
- Express 4 für die statischen Seiten und Routen
- Socket.IO 4 für die Echtzeit-Kommunikation
- Reines Vanilla-JS im Frontend, kein Build-Schritt

## Bekannte Fehler

Keine bekannten Abstürze. Folgendes ist bereits behoben:

- **Server-Crash in „So aber anders"** (behoben): Disconnectet der letzte Spieler
  einer Session, während ein `setTimeout` für den nächsten Begriff läuft, griff
  der Timeout auf eine gelöschte Session zu und der Node-Prozess stürzte ab
  (`games/so-aber-anders/socket.js`). Alle Zugriffe prüfen jetzt, ob die Session
  noch existiert.

## Nicht ausgewertete Einstellungen

Diese Optionen werden vom Frontend angeboten, aber vom Server noch nicht
ausgewertet:

- **Das eine Wort**: `mode` (klassisch / Emote-Edition / Redewendungen)
- **So aber anders**: `mode` (Einzelspieler / Teams) und `rotation`
  (Reihum / Team-Rotation / Host wählt)

## Möser Mamster (Option in „So aber anders")

Zusatzregel: Jedes Wort in der Beschreibung muss mit demselben Buchstaben
beginnen. Der Buchstabe wird entweder per Zufallsgenerator gewählt oder von der
Gruppe vorgeschlagen (einer der Vorschläge wird per Zufall ausgewählt).

Beispiel: Begriff „Haus", Satz „man lebt darin", Buchstabe B →
„Ban bebt barin".

Der Erklärer schreibt seinen Satz in ein Textfeld und sieht sofort, wie er
mit dem Buchstaben klingt. Wörter, die nicht mit dem Buchstaben beginnen, sind
rot markiert.

Alles andere bleibt unverändert: Tabuwörter, Punkte, Passen, Strafen, Timer und
Spielende.

### Passen

Wird ein Begriff zu schwer, kann der Erklärer passen. Standardmäßig ist das
erlaubt und kostet **keine Punkte** — das überprungene Wort zählt einfach nicht.
In den Lobby-Einstellungen lässt sich beides umschalten:

| Einstellung | Optionen | Standard |
|---|---|---|
| Passen erlaubt | Ja (überprungene Wörter zählen nicht) / Nein (jedes Wort muss erraten werden) | Ja |
| Minuspunkt bei Passen | Nein (kostet nichts) / Ja (kostet 1 Punkt) | Nein |

Der Button zeigt die Konsequenz direkt an („Passen (keine Punkte)" bzw.
„Passen (−1 Punkt)"), und die ganze Gruppe bekommt eine Meldung, wenn gepasst
wurde.

### Timer

Der Timer läuft **standardmäßig pro Runde**: die eingestellten Sekunden gelten
für den ganzen Zug eines Spielers. Wird ein Wort nach 10 Sekunden erraten,
läuft der Timer mit den restlichen 50 Sekunden weiter — er startet nicht neu.

| Einstellung | Optionen | Standard |
|---|---|---|
| Timer läuft | Pro Runde (läuft über alle Wörter weiter) / Pro Wort (startet bei jedem Wort neu) | Pro Runde |

Der Countdown wird vom Server gesteuert: alle Spieler sehen dieselbe Restzeit,
unabhängig von Uhr- oder Netzwerkabweichungen. Der Timer ist für alle sichtbar,
nicht nur für den Erklärer.

## Lizenz

Privat / frei verwendbar.
