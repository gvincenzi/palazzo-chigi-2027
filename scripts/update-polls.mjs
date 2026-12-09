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
  { keys: ['fdi'], name: "Fratelli d'Italia" },
  { keys: ['pd'], name: 'Partito Democratico' },
  { keys: ['m5s'], name: 'Movimento 5 Stelle' },
  { keys: ['fi'], name: 'Forza Italia' },
  { keys: ['lega'], name: 'Lega' },
  { keys: ['avs'], name: 'Alleanza Verdi e Sinistra' },
  { keys: ['az', 'azione'], name: 'Azione' },
  { keys: ['iv'], name: 'Italia Viva' },
  { keys: ['+eu', '+europa'], name: '+Europa' },
  { keys: ['nm'], name: 'Noi Moderati' },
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

function matchPartyHeader(cellText, keys) {
  const tokens = cellText.toLowerCase().split(/[\s/()]+/).filter(Boolean);
  return keys.some((k) => tokens.includes(k));
}

function parseDate(raw, fallbackYear = '2026') {
  const clean = String(raw || '').replace(/[–—-]/g, ' ').replace(/,/g, ' ').trim();
  const yearMatch = clean.match(/\b(202\d)\b/);
  const year = yearMatch ? yearMatch[1] : fallbackYear;

  const dmy = clean.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*/);
  if (dmy && MONTHS[dmy[2].toLowerCase()]) {
    return `${year}-${MONTHS[dmy[2].toLowerCase()]}-${dmy[1].padStart(2, '0')}`;
  }

  const mdy = clean.match(/([A-Za-z]{3})[a-z]*\s+(?:\d{1,2}\s+)?(\d{1,2})/);
  if (mdy && MONTHS[mdy[1].toLowerCase()]) {
    return `${year}-${MONTHS[mdy[1].toLowerCase()]}-${mdy[2].padStart(2, '0')}`;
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
    const lower = cells.map((c) => c.toLowerCase());

    const colMap = PARTY_HEADERS.map((p) => ({
      name: p.name,
      idx: cells.findIndex((h) => matchPartyHeader(h, p.keys)),
    })).filter((c) => c.idx !== -1);

    if (colMap.length >= 5) {
      const dateIdx = lower.findIndex((h) => h.includes('date') || h.includes('fieldwork'));
      const firmIdx = lower.findIndex((h) => h.includes('firm') || h.includes('institute') || h.includes('pollster'));
      const clientIdx = lower.findIndex((h) => h.includes('client') || h.includes('source'));
      const sampleIdx = lower.findIndex((h) => h.includes('sample'));

      return {
        headerRowIdx: r,
        headers: cells,
        dateIdx: dateIdx !== -1 ? dateIdx : 0,
        firmIdx: firmIdx !== -1 ? firmIdx : 1,
        clientIdx,
        sampleIdx,
        colMap,
      };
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
  const html = json?.parse?.text?.['*'];
  if (!html) throw new Error('Contenuto pagina non trovato');

  const tables = [...html.matchAll(/<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>(.*?)<\/table>/gis)].map((m) => m[1]);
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
    throw new Error('Tabella sondaggi non trovata');
  }

  const polls = [];
  let currentYear = String(new Date().getFullYear());
  let sampleDebugRow = null;

  for (const rowHtml of targetRows.slice(mapping.headerRowIdx + 1)) {
    // Salta le righe di sola intestazione/colori (senza <td>)
    if (!/<td/i.test(rowHtml)) continue;

    const cells = [...rowHtml.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gis)].map((m) => stripTags(m[1]));
    if (!sampleDebugRow && cells.length >= 5) sampleDebugRow = cells;

    if (cells.length <= 2 && /^\s*202\d\s*$/.test(cells[0] || '')) {
      currentYear = cells[0].trim();
      continue;
    }

    if (cells.length < mapping.colMap.length) continue;

    const rawDate = cells[mapping.dateIdx] || '';
    const date = parseDate(rawDate, currentYear);
    const institute = (cells[mapping.firmIdx] || '').replace(/\[.*?\]/g, '').trim();

    if (!date || !institute || /election/i.test(institute)) continue;

    const client = mapping.clientIdx !== -1 ? (cells[mapping.clientIdx] || '').trim() : '';
    const sampleRaw = mapping.sampleIdx !== -1 ? (cells[mapping.sampleIdx] || '').replace(/[^0-9]/g, '') : '';
    const sample = sampleRaw ? parseInt(sampleRaw, 10) : undefined;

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
        client,
        ...(sample ? { sample } : {}),
        urlSource: 'https://www.sondaggipoliticoelettorali.it/',
        results,
      });
    }
  }

  if (polls.length === 0) {
    console.log('Headers rilevati:', JSON.stringify(mapping.headers));
    console.log('Indici -> date:', mapping.dateIdx, 'firm:', mapping.firmIdx, 'colMap:', JSON.stringify(mapping.colMap));
    console.log('Prima riga dati:', JSON.stringify(sampleDebugRow));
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
