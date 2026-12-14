'use strict';
const { escapeRegExp } = require('./helpers.js');

// Copied from @iobroker/repochecker 5.24.4 (commit b2929d4), lib/M6000_Readme.js GERMAN_WORDS.
// Guarded by test/upstream.test.js.
const UPSTREAM_WORDS = [
    'Alarmierung',
    'Beispiel',
    'Bedarf',
    'bis',
    'blockiert',
    'das',
    'Datenpunkt',
    'Datenpunkte',
    'der',
    'die',
    'dieser Adapter',
    'Einstellung',
    'Einstellungen',
    'Entwickelt mit Unterstützung von',
    'erweiterte',
    'Funktion',
    'Funktionen',
    'gegen',
    'Gerät',
    'Geräte',
    'Geräte-Konfiguration',
    'Gerätekonfiguration',
    'hinzufügen',
    'ist',
    'Konfiguration',
    'Netzwerk',
    'nach',
    'nicht',
    'Oberfläche',
    'ohne',
    'Störung',
    'Störungen',
    'technische Störung',
    'über',
    'Unterstützung',
    'verifizieren',
    'vollständig',
    'von',
    'Voraussetzung',
    'Voraussetzungen',
    'Wertebereich',
    'Zeitfenster',
];

// Own words for log and UI texts; none of them is an English word. "die" (an English verb) is
// taken out of the upstream list, "mit" (MIT licence) is left out on purpose.
const OWN_WORDS = [
    'und',
    'oder',
    'kein',
    'keine',
    'keinen',
    'wird',
    'werden',
    'wurde',
    'wurden',
    'sind',
    'konnte',
    'konnten',
    'kann',
    'beim',
    'fehlt',
    'fehler',
    'fehlgeschlagen',
    'verbindung',
    'verbunden',
    'getrennt',
    'erfolgreich',
    'gestartet',
    'gestoppt',
    'beendet',
    'empfangen',
    'gesendet',
    'gesetzt',
    'gespeichert',
    'gelöscht',
    'erstellt',
    'aktualisiert',
    'ungültig',
    'unbekannt',
    'erreichbar',
    'zeitüberschreitung',
    'anfrage',
    'antwort',
    'wert',
    'werte',
    'zustand',
    'daten',
    'benutzer',
    'passwort',
    'anmeldung',
    'jetzt',
    'noch',
    'eine',
    'einen',
    'vom',
    'zum',
    'zur',
    'auf',
    'aus',
    'für',
    'abrufen',
    'verfügbar',
];

const MARKERS = [...new Set([...UPSTREAM_WORDS.filter(w => w !== 'die'), ...OWN_WORDS].map(w => w.toLowerCase()))];
const fold = w => w.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
// "-" counts as part of a word: "über-cool" is no whole word "über"
const NOT_LETTER = '[^\\p{L}\\p{N}_-]';
/** one pattern per marker, matching the word with and without umlauts */
const PATTERNS = MARKERS.map(w => ({
    word: w,
    re: new RegExp(
        `(?:^|${NOT_LETTER})(?:${escapeRegExp(w)}${fold(w) === w ? '' : `|${escapeRegExp(fold(w))}`})(?=$|${NOT_LETTER})`,
        'u',
    ),
}));
// ${} from the tokenizer, printf style, {0} and {{name}}
const PLACEHOLDER = /\$\{\}|%[sdifjoO%]|\{\{?\s*[\w.]*\s*\}\}?/g;
const UMLAUT = /[äöüÄÖÜß]/;

/**
 * Distinct German marker words in text, lower case, in list order.
 *
 * @param {string} text
 * @param {number} [minWords] texts with fewer words give []
 * @returns {string[]}
 */
function germanWords(text, minWords = 2) {
    if (typeof text !== 'string') {
        return [];
    }
    const clean = text.replace(PLACEHOLDER, ' ').toLowerCase();
    if (clean.split(/[^\p{L}\p{N}]+/u).filter(Boolean).length < minWords) {
        return [];
    }
    return PATTERNS.filter(p => p.re.test(clean)).map(p => p.word);
}

/**
 * Whether text reads as German: two marker words, or one plus an umlaut or ß.
 *
 * @param {string} text
 */
function isGerman(text) {
    const words = germanWords(text);
    return words.length >= 2 || (words.length === 1 && UMLAUT.test(text));
}

module.exports = { germanWords, isGerman, UPSTREAM_WORDS };
