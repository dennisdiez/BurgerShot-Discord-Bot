export const produkte = {
  Essen: [
    ['murder-meal', 'Murder Meal', 2000],
    ['burger-shot', 'Burger Shot', 300],
    ['chicken-nuggets', 'Chicken Nuggets', 300],
    ['shot-wings', 'Shot Wings', 250],
    ['shot-fries', 'Shot Fries', 250],
    ['the-bleeder', 'The Bleeder', 200],
  ],
  Desserts: [
    ['lollipop', 'Lollipop', 150],
    ['rimjob', 'Rimjob', 150],
    ['creampie', 'Creampie', 150],
    ['icecream', 'Icecream', 150],
  ],
  Getränke: [
    ['shot-shake', 'Shot Shake', 200],
    ['shot-ice', 'Shot Ice', 200],
    ['mounten-dew', 'Mounten Dew', 200],
    ['neues-produkt', 'Neues Produkt', 0],
  ],
};

export const maxMenge = 9999;
export const artikel = Object.values(produkte).flat();

const zahl = new Intl.NumberFormat('de-DE');
const datum = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin' });

export function preis(betrag) {
  return zahl.format(betrag) + ' $';
}

export function preisliste(aktuellePreise = new Map(), katalog = produkte) {
  return ['**BurgerShot · Offizielle Preisliste**\nPLZ 8092', ...Object.entries(katalog).map(([gruppe, liste]) =>
    ['**' + gruppe + '**', ...liste.map(([id, name, betrag]) => name + ' · ' + preis(aktuellePreise.get(id) ?? betrag))].join('\n')
  )].join('\n\n');
}

export function rechnung(mengen, zeitpunkt = new Date(), aktuellePreise = new Map(), katalogArtikel = artikel, name = 'BurgerShot') {
  const zeilen = [];
  let summe = 0;
  for (const [id, name, einzelpreis] of katalogArtikel) {
    const menge = mengen[id] ?? 0;
    if (!Number.isInteger(menge) || menge < 0 || menge > maxMenge) {
      return 'Bitte gib pro Produkt eine ganze Menge von 0 bis ' + zahl.format(maxMenge) + ' ein.';
    }
    if (menge === 0) continue;

    const betrag = menge * (aktuellePreise.get(id) ?? einzelpreis);
    zeilen.push(zahl.format(menge) + ' × ' + name + ' · ' + preis(betrag));
    summe += betrag;
  }

  if (!zeilen.length) return 'Bitte gib für mindestens ein Produkt eine Menge ein.';
  return [
    '**' + name + ' · Rechnung**',
    ...zeilen,
    '',
    '**Gesamtpreis ' + preis(summe) + '**',
    '',
    'Rechnungstext',
    '```\nBS Essen + Trinken | ' + datum.format(zeitpunkt) + '\n```',
    'Preis zum Kopieren',
    '```\n' + summe + '\n```',
  ].join('\n');
}

