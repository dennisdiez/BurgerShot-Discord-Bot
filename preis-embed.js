import { preis } from './rechner.js';

const kategorieIcons = { Essen: '🍔', Desserts: '🍦', Getränke: '🥤' };

export function erstellePreisEmbed(preise, katalog, { name = 'BurgerShot', plz = '8092' } = {}) {
  const fields = [];
  for (const [gruppe, liste] of Object.entries(katalog)) {
    const titel = kategorieIcons[gruppe] + '  ' + gruppe;
    let zeilen = [];
    let laenge = 0;
    for (const [id, name, standardpreis] of liste) {
      const zeile = '• ' + name + '  ·  **' + preis(preise.get(id) ?? standardpreis) + '**';
      if (laenge + zeile.length > 1024) {
        fields.push({ name: titel, value: zeilen.join('\n'), inline: false });
        zeilen = [];
        laenge = 0;
      }
      zeilen.push(zeile);
      laenge += zeile.length + 1;
    }
    if (zeilen.length) fields.push({ name: titel, value: zeilen.join('\n'), inline: false });
  }
  return {
    color: 0xffa43b,
    title: '🍔 ' + name + ' · Offizielle Preisliste',
    description: 'PLZ ' + plz + (fields.length ? '' : '\nZurzeit sind keine Produkte auf der Speisekarte.'),
    fields,
  };
}

export function preisEmbedVergleich({ color, title, description, fields = [] }) {
  return JSON.stringify({
    color, title, description,
    fields: fields.map(({ name, value, inline }) => [name, value, Boolean(inline)]),
  });
}

