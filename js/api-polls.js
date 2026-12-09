// js/api-polls.js
import { storage } from './storage.js';
import { resolveParty } from './config.js?v=2';

/**
 * Carica e normalizza i sondaggi da ./data/polls.json
 */
export async function fetchLatestPolls(sinceDate = '') {
  let payload = storage.getCache('polls_2027_json');

  if (!payload) {
    const res = await fetch(`./data/polls.json?t=${Math.floor(Date.now() / 3600000)}`);
    if (!res.ok) throw new Error('Impossibile caricare data/polls.json');
    payload = await res.json();

    if (payload?.polls?.length) {
      storage.setCache('polls_2027_json', payload, 60); // Cache 1 ora
    }
  }

  const lastUpdated = payload.lastUpdated || '';

  const normalized = (payload.polls || [])
    .map((poll) => {
      const candidates = (poll.results || [])
        .map((r) => {
          const meta = resolveParty(r.party);
          return {
            id: meta.id,
            name: meta.name,
            shortName: meta.shortName,
            leader: meta.leader,
            color: meta.color,
            defaultCoalition: meta.defaultCoalition,
            hinge: Boolean(meta.hinge),
            wikiPage: meta.wikiPage || '',
            score: Number(r.score),
          };
        })
        .filter((c) => !isNaN(c.score) && c.score > 0)
        .sort((a, b) => b.score - a.score);

      return {
        id: poll.id || `${poll.date}-${poll.institute}`,
        date: poll.date || '',
        institute: poll.institute || 'Istituto',
        client: poll.client || '',
        sample: poll.sample ? String(poll.sample) : '',
        urlSource: poll.urlSource || '',
        lastModified: lastUpdated,
        candidates,
      };
    })
    .filter((p) => p.candidates.length >= 2)
    .sort((a, b) => b.date.localeCompare(a.date));

  return sinceDate
    ? normalized.filter((p) => !p.date || p.date >= sinceDate)
    : normalized;
}

/**
 * Recupera la foto del leader politico tramite API REST Wikipedia Italia (cache 7 giorni)
 */
export async function fetchLeaderPhoto(leaderName) {
  const cleanName = String(leaderName || '').trim();
  if (!cleanName) return null;

  const cacheKey = `photo_${cleanName.toLowerCase().replace(/\s+/g, '_')}`;
  const cached = storage.getCache(cacheKey);
  if (cached !== null) return cached || null;

  try {
    const url = `https://it.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanName.replace(/\s+/g, '_'))}`;
    const res = await fetch(url);
    if (!res.ok) {
      storage.setCache(cacheKey, '', 10080);
      return null;
    }
    const data = await res.json();
    const img = data.thumbnail?.source || '';
    storage.setCache(cacheKey, img, 10080);
    return img || null;
  } catch {
    return null;
  }
}

/**
 * Recupera il simbolo del partito tramite Action API Wikipedia Italia
 * (pilicense=any include anche i marchi registrati/simboli elettorali)
 */
export async function fetchPartyLogo(wikiPage, fallbackName = '') {
  const target = String(wikiPage || fallbackName).trim();
  if (!target) return null;

  const cacheKey = `logo_v1_${target.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const cached = storage.getCache(cacheKey);
  if (cached !== null) return cached || null;

  const title = wikiPage
    ? decodeURIComponent(wikiPage).replace(/_/g, ' ')
    : target;

  try {
    const url = `https://it.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=pageimages&piprop=thumbnail&pithumbsize=240&pilicense=any&redirects=1&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) {
      storage.setCache(cacheKey, '', 1440);
      return null;
    }

    const data = await res.json();
    const pages = data?.query?.pages || {};
    const firstPage = Object.values(pages)[0];
    const img = firstPage?.thumbnail?.source || '';

    storage.setCache(cacheKey, img, img ? 10080 : 1440);
    return img || null;
  } catch {
    return null;
  }
}


