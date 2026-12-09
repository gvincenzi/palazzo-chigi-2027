// scripts/update-polls.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const WIKI_API =
  'https://en.wikipedia.org/w/api.php?action=parse&page=Opinion_polling_for_the_next_Italian_general_election&prop=text&section=1&format=json';

const DATA_FILE = path.resolve('data/polls.json');

const MONTHS = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

function stripTags(html) {
  return html
    .replace(/<sup[^>]*>.*?<\/sup>/gis, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDate(raw) {
  const clean = raw.replace(/[–—-]/g, ' ').trim();
  const match = clean.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(202\d)/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const mon = MONTHS[match[2].toLowerCase()];
    if (mon) return `${match[3]}-${mon}-${day}`;
  }
  return null;
}

function parseScore(raw) {
  const num = parseFloat(String(raw).replace(',', '.').replace(/[^0-9.]/g, ''));
  return !isNaN(num) && num > 0 && num < 80 ? num : null;
}

async function run() {
  const res = await fetch(WIKI_API, {
    headers: { 'User-Agent': 'PalazzoChigi2027Bot/1.0 (https://github.com/gvincenzi/palazzo-chigi-2027)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const json = await res.json();
  const html = json?.parse?.text?.['*'];
  if (!html) throw new Error('Tabella non trovata nella risposta API');

  const tableMatch = html.match(/<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>(.*?)<\/table>/is);
  if (!tableMatch) throw new Error('Nessuna wikitable trovata');

  const rows = [...tableMatch[1].matchAll(/<tr[^>]*>(.*?)<\/tr>/gis)].map((m) => m[1]);
  if (rows.length < 3) throw new Error('Tabella troppo corta');

  // Estrae le intestazioni per mappare le colonne dei partiti
  const headerCells = [...rows[0].matchAll(/<th[^>]*>(.*?)<\/th>/gis)].map((m) => stripTags(m[1]));

  const PARTY_HEADERS = [
    { key: 'FdI', name: "Fratelli d'Italia" },
    { key: 'PD', name: 'Partito Democratico' },
    { key: 'M5S', name: 'Movimento 5 Stelle' },
    { key: 'FI', name: 'Forza Italia' },
    { key: 'Lega', name: 'Lega' },
    { key: 'AVS', name: 'Alleanza Verdi e Sinistra' },
    { key: 'Az', name: 'Azione' },
    { key: 'IV', name: 'Italia Viva' },
    { key: '+Eu', name: '+Europa' },
    { key: 'NM', name: 'Noi Moderati' },
  ];

  const colMap = PARTY_HEADERS.map((p) => ({
    name: p.name,
    idx: headerCells.findIndex((h) => h.toLowerCase().includes(p.key.toLowerCase())),
  })).filter((c) => c.idx !== -1);

  if (colMap.length < 4) {
    throw new Error(`Mappatura colonne insufficiente (${colMap.length})`);
  }

  const polls = [];

  for (const rowHtml of rows.slice(1)) {
    const cells = [...rowHtml.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gis)].map((m) => stripTags(m[1]));
    if (cells.length < colMap.length + 2) continue;

    const date = parseDate(cells[0]);
    const institute = cells[1]?.replace(/\[.*?\]/g, '').trim();
    if (!date || !institute || /election/i.test(institute)) continue;

    const sampleRaw = cells[2]?.replace(/[^0-9]/g, '');
    const sample = sampleRaw ? parseInt(sampleRaw, 10) : null;

    const results = [];
    for (const col of colMap) {
      const score = parseScore(cells[col.idx]);
      if (score !== null) results.push({ party: col.name, score });
    }

    if (results.length >= 4) {
      const slug = institute.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
      polls.push({
        id: `${date}-${slug}`,
        date,
        institute,
        client: '',
        sample: sample || undefined,
        urlSource: 'https://www.sondaggipoliticoelettorali.it/',
        results,
      });
    }
  }

  if (polls.length === 0) {
    console.log('Nessun nuovo sondaggio estratto, file esistente mantenuto.');
    return;
  }

  // Ordina dal più recente e rimuove eventuali duplicati per id
  const unique = Array.from(new Map(polls.map((p) => [p.id, p])).values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 60);

  const output = {
    lastUpdated: new Date().toISOString(),
    polls: unique,
  };

  await fs.writeFile(DATA_FILE, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Aggiornati ${unique.length} sondaggi in data/polls.json`);
}

run().catch((err) => {
  console.error('Aggiornamento saltato:', err.message);
  process.exit(0); // Non fa fallire la action se la pagina cambia struttura temporaneamente
});
