// scripts/update-polls.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const WIKI_API =
  'https://en.wikipedia.org/w/api.php?action=parse&page=Opinion_polling_for_the_next_Italian_general_election&prop=text&redirects=1&format=json';

const DATA_FILE = path.resolve('data/polls.json');

const MONTHS = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

const PARTY_HEADERS = [
  { key: 'fdi', name: "Fratelli d'Italia" },
  { key: 'pd', name: 'Partito Democratico' },
  { key: 'm5s', name: 'Movimento 5 Stelle' },
  { key: 'fi', name: 'Forza Italia' },
  { key: 'lega', name: 'Lega' },
  { key: 'avs', name: 'Alleanza Verdi e Sinistra' },
  { key: 'az', name: 'Azione' },
  { key: 'iv', name: 'Italia Viva' },
  { key: '+eu', name: '+Europa' },
  { key: 'nm', name: 'Noi Moderati' },
];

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

function findHeaderMapping(rows) {
  for (let r = 0; r < Math.min(3, rows.length); r += 1) {
    const cells = [...rows[r].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gis)].map((m) => stripTags(m[1]));
    const colMap = PARTY_HEADERS.map((p) => ({
      name: p.name,
      idx: cells.findIndex((h) => h.toLowerCase().includes(p.key)),
    })).filter((c) => c.idx !== -1);

    if (colMap.length >= 5) {
      return { headerRowIdx: r, colMap };
    }
  }
  return null;
}

async function run() {
  const res = await fetch(WIKI_API, {
    headers: { 'User-Agent': 'PalazzoChigi2027Bot/1.0 (https://github.com/gvincenzi/palazzo-chigi-2027)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const json = await res.json();
  if (json.error) throw new Error(json.error.info || 'Errore API Wikipedia');

  const html = json?.parse?.text?.['*'];
  if (!html) throw new Error('Contenuto pagina non trovato nella risposta API');

  const tables = [...html.matchAll(/<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>(.*?)<\/table>/gis)].map((m) => m[1]);
  if (!tables.length) throw new Error('Nessuna wikitable trovata nella pagina');

  let targetRows = null;
  let mapping = null;

  for (const tableHtml of tables) {
    const rows = [...tableHtml.matchAll(/<tr[^>]*>(.*?)<\/tr>/gis)].map((m) => m[1]);
    const found = findHeaderMapping(rows);
    if (found) {
      targetRows = rows;
      mapping = found;
      break;
    }
  }

  if (!targetRows || !mapping) {
    throw new Error('Tabella sondaggi nazionali non trovata tra le tabelle della pagina');
  }

  const polls = [];

  for (const rowHtml of targetRows.slice(mapping.headerRowIdx + 1)) {
    const cells = [...rowHtml.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gis)].map((m) => stripTags(m[1]));
    if (cells.length < mapping.colMap.length + 2) continue;

    const date = parseDate(cells[0]);
    const institute = cells[1]?.replace(/\[.*?\]/g, '').trim();
    if (!date || !institute || /election/i.test(institute)) continue;

    const sampleRaw = cells[2]?.replace(/[^0-9]/g, '');
    const sample = sampleRaw ? parseInt(sampleRaw, 10) : null;

    const results = [];
    for (const col of mapping.colMap) {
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
    console.log('Nessun sondaggio valido estratto, file esistente mantenuto.');
    return;
  }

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
  process.exit(0);
});
