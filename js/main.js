// js/main.js
import { storage } from './storage.js';
import {
  ELECTION_CONFIG,
  COALITIONS,
  PARTIES,
  INSTITUTES_INFO,
} from './config.js?v=3';
import { fetchLatestPolls, fetchLeaderPhoto, fetchPartyLogo } from './api-polls.js?v=5';
import { simulateSeats } from './simulator.js';

const pollsContainer = document.getElementById('polls-container');
const themeBtn = document.getElementById('theme-btn');
const sinceInput = document.getElementById('history-since-date');

let pollsCache = [];
let idxLists = 0;
let showAllLists = false;
let playLists = false;
let timerLists = null;
let selectedPartyId = null;
let activeChamber = 'camera';
let showAlliancesPanel = false;
let coalitionOverrides = {};

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

/* ==========================================
   1. CONTO ALLA ROVESCIA & TEMA
   ========================================== */
function startCountdown() {
  const target = new Date(ELECTION_CONFIG.targetDate).getTime();
  const elDays = document.getElementById('cd-days');
  const elHours = document.getElementById('cd-hours');
  const elMins = document.getElementById('cd-mins');
  const elSecs = document.getElementById('cd-secs');

  const tick = () => {
    const d = Math.max(0, target - Date.now());
    const daysStr = String(Math.floor(d / 86400000));

    elDays.textContent = daysStr.padStart(3, '0');
    elHours.textContent = String(Math.floor((d / 3600000) % 24)).padStart(2, '0');
    elMins.textContent = String(Math.floor((d / 60000) % 60)).padStart(2, '0');
    elSecs.textContent = String(Math.floor((d / 1000) % 60)).padStart(2, '0');

    const mobileBadge = document.getElementById('cd-mobile-days');
    if (mobileBadge) mobileBadge.textContent = `-${daysStr}g`;
  };

  tick();
  setInterval(tick, 1000);
}

function initTheme() {
  const saved = localStorage.getItem('pc2027_theme') || 'dark';
  applyTheme(saved);
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
    localStorage.setItem('pc2027_theme', next);
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeBtn.innerHTML = theme === 'light'
    ? '🌙 <span class="btn-label">Scuro</span>'
    : '☀️ <span class="btn-label">Chiaro</span>';
}

/* ==========================================
   2. SONDAGGI: MEDIA & CAROSELLO LISTE
   ========================================== */
function formatPollDate(rawDate) {
  if (!rawDate) return '';
  const hasTime = /\d{2}:\d{2}/.test(rawDate);
  const parsed = new Date(rawDate);
  if (isNaN(parsed.getTime())) return rawDate;

  return parsed.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function getInitials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

function getMarginOfError(sample) {
  const n = parseInt(sample, 10);
  if (!n || n <= 0) return '';
  const margin = (98 / Math.sqrt(n)).toFixed(1);
  return `±${margin} pt`;
}

function computeAveragePoll(polls) {
  if (polls.length < 2) return null;

  const stats = new Map();

  for (const poll of polls) {
    for (const c of poll.candidates) {
      if (!stats.has(c.id)) {
        stats.set(c.id, { meta: c, sum: 0, count: 0 });
      }
      const entry = stats.get(c.id);
      entry.sum += c.score;
      entry.count += 1;
    }
  }

  const candidates = Array.from(stats.values())
    .filter((s) => s.count >= 2)
    .map((s) => ({
      ...s.meta,
      score: Math.round((s.sum / s.count) * 10) / 10,
    }))
    .sort((a, b) => b.score - a.score);

  if (candidates.length < 2) return null;

  return {
    id: 'average-lists',
    isAverage: true,
    sampleCount: polls.length,
    institute: 'Media dei sondaggi',
    client: '',
    date: polls[0]?.date || '',
    sample: '',
    candidates,
  };
}

function getPollsWithAverage(polls) {
  const avg = computeAveragePoll(polls);
  return avg ? [avg, ...polls] : polls;
}

function buildListsCarouselHtml({ polls, currentIndex, showAll, isPlaying }) {
  if (!polls.length) {
    return `
      <div class="glass-card poll-hero-card">
        <span class="poll-tour-badge">Elezioni Politiche 2027</span>
        <h3 class="poll-tour-title">Intenzioni di voto Partiti</h3>
        <p style="color:var(--text-muted);margin-top:0.75rem;">Nessun sondage disponibile nel periodo selezionato.</p>
      </div>
    `;
  }

  const safeIdx = Math.min(currentIndex, polls.length - 1);
  const poll = polls[safeIdx];
  const displayed = showAll ? poll.candidates : poll.candidates.slice(0, 6);
  const maxVal = Math.max(...poll.candidates.map((c) => c.score), 32);
  const threshold = ELECTION_CONFIG.thresholds.partyPct;
  const margin = getMarginOfError(poll.sample);

  const subtitleParts = poll.isAverage
    ? [
        `<span>Calcolata sugli ultimi <strong>${poll.sampleCount}</strong> rilevamenti</span>`,
        poll.date ? `<span>Ultimo dato: <strong>${escapeHtml(formatPollDate(poll.date))}</strong></span>` : '',
      ].filter(Boolean)
    : [
        poll.institute ? `<span>Istituto: <button type="button" class="institute-btn" data-institute="${escapeHtml(poll.institute)}" title="Vedi scheda istituto">${escapeHtml(poll.institute)}</button></span>` : '',
        poll.client ? `<span>Committente: <strong>${escapeHtml(poll.client)}</strong></span>` : '',
        poll.date ? `<span>Pubblicato il <strong>${escapeHtml(formatPollDate(poll.date))}</strong></span>` : '',
        poll.sample ? `<span>Campione: <strong>${escapeHtml(poll.sample)} casi</strong>${margin ? ` (${margin})` : ''}</span>` : '',
      ].filter(Boolean);

  const dotsCount = Math.min(polls.length, 10);

  return `
    <div class="glass-card poll-hero-card" id="card-t1">
      <div class="poll-carousel-head">
        <div class="poll-slide-animate">
          <span class="poll-tour-badge">${poll.isAverage ? 'Media Ponderata • Periodo' : 'Sondaggio Nazionale'}</span>
          <h3 class="poll-tour-title">Intenzioni di voto Partiti</h3>
          <div class="poll-subtitle">
            ${subtitleParts.join(' <span>•</span> ') || '<span>Intenzioni di voto 2027</span>'}
          </div>
        </div>

        <div class="carousel-controls">
          ${polls.length > 1 ? `
            <button class="carousel-play-btn ${isPlaying ? '' : 'paused'}" data-play="t1" title="Play / Pausa">
              ${isPlaying ? '⏸ Pausa' : '▶ Play'}
            </button>
          ` : ''}
          <button class="carousel-btn" data-carousel="t1" data-dir="-1" title="Più recente">←</button>
          <span class="carousel-counter">${safeIdx + 1} / ${polls.length}</span>
          <button class="carousel-btn" data-carousel="t1" data-dir="1" title="Precedente">→</button>
        </div>
      </div>

      <div class="top5-list poll-slide-animate">
        ${displayed.map((c, idx) => {
          const aboveThreshold = c.score >= threshold;
          const isSelected = selectedPartyId && c.id === selectedPartyId;
          const tagText = aboveThreshold ? `Sopra soglia ${threshold}%` : `Sotto soglia ${threshold}%`;

          return `
            <div class="rank-row ${aboveThreshold ? 'qualifie' : ''} ${isSelected ? 'selected-cand' : ''}">
              <div class="rank-num">#${idx + 1}</div>
              <div class="cand-avatar-wrap">
                <div class="cand-avatar clickable" data-party-id="${escapeHtml(c.id)}" data-leader="${escapeHtml(c.leader)}" style="background:${c.color}" title="Vedi dettagli ${escapeHtml(c.name)}">
                  ${escapeHtml(c.shortName || getInitials(c.name))}
                </div>
                <span class="party-badge-mini" data-party-logo="${escapeHtml(c.wikiPage || '')}" data-party-name="${escapeHtml(c.name)}" style="background:${c.color}" title="${escapeHtml(c.name)}">
                  ${escapeHtml((c.shortName || getInitials(c.name)).slice(0, 2))}
                </span>
              </div>
              <div class="cand-info">
                <span class="cand-name">${escapeHtml(c.name)}</span>
                <span class="cand-tag" style="${aboveThreshold ? '' : 'color:var(--text-muted);opacity:0.75;'}">${tagText}</span>
              </div>
              <div class="poll-track">
                <div class="poll-fill" style="width:${(c.score / maxVal) * 100}%; background:${c.color};"></div>
              </div>
              <div class="poll-pct">${c.score.toFixed(1)}%</div>
            </div>
          `;
        }).join('')}
      </div>

      ${poll.candidates.length > 6 ? `
        <div class="poll-footer-actions">
          <span style="font-size:0.8rem;color:var(--text-muted);">Visualizzati ${displayed.length} su ${poll.candidates.length} partiti rilevati</span>
          <button class="action-btn" id="toggle-all-t1">
            ${showAll ? 'Riduci ai primi 6' : `Vedi tutti i ${poll.candidates.length} partiti`}
          </button>
        </div>
      ` : ''}

      ${polls.length > 1 ? `
        <div class="carousel-dots">
          ${Array.from({ length: dotsCount }, (_, i) => `
            <button class="carousel-dot ${i === safeIdx ? 'active' : ''}" data-carousel="t1" data-goto="${i}" aria-label="Sondaggio ${i + 1}"></button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function loadLeaderAvatarsInside(rootEl) {
  rootEl.querySelectorAll('.cand-avatar[data-leader]').forEach(async (avatarEl) => {
    const leader = avatarEl.dataset.leader;
    if (!leader) return;
    const imgUrl = await fetchLeaderPhoto(leader);
    if (imgUrl) {
      avatarEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(leader)}" loading="lazy" />`;
    }
  });

  rootEl.querySelectorAll('.party-badge-mini[data-party-logo]').forEach(async (badgeEl) => {
    const wikiPage = badgeEl.dataset.partyLogo;
    const partyName = badgeEl.dataset.partyName;
    const imgUrl = await fetchPartyLogo(wikiPage, partyName);
    if (imgUrl) {
      badgeEl.classList.add('has-img');
      badgeEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(partyName)}" loading="lazy" />`;
    }
  });
}

function bindListsCarouselEvents(list, rawPolls) {
  const card = document.getElementById('card-t1');
  if (!card) return;

  loadLeaderAvatarsInside(card);

  card.querySelectorAll('.clickable[data-party-id]').forEach((avatar) => {
    avatar.addEventListener('click', () => {
      selectParty(avatar.dataset.partyId, rawPolls);
    });
  });

  card.querySelectorAll('.carousel-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = Number(btn.dataset.dir);
      idxLists = (idxLists + dir + list.length) % list.length;
      refreshListsCarousel(rawPolls);
    });
  });

  card.querySelectorAll('.carousel-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      idxLists = Number(dot.dataset.goto);
      refreshListsCarousel(rawPolls);
    });
  });

  card.querySelector('[data-play]')?.addEventListener('click', () => {
    playLists = !playLists;
    refreshListsCarousel(rawPolls);
    setupAutoPlay(rawPolls);
  });

  card.querySelector('#toggle-all-t1')?.addEventListener('click', () => {
    showAllLists = !showAllLists;
    refreshListsCarousel(rawPolls);
  });

  card.querySelectorAll('.institute-btn').forEach((btn) => {
    btn.addEventListener('click', () => openDrawer('institute', btn.dataset.institute));
  });
}

function refreshListsCarousel(rawPolls) {
  const list = getPollsWithAverage(rawPolls);
  const oldCard = document.getElementById('card-t1');
  if (!oldCard) return;

  oldCard.outerHTML = buildListsCarouselHtml({
    polls: list,
    currentIndex: idxLists,
    showAll: showAllLists,
    isPlaying: playLists,
  });

  bindListsCarouselEvents(list, rawPolls);
  refreshSimulator(rawPolls);
}

function setupAutoPlay(rawPolls) {
  clearInterval(timerLists);
  const list = getPollsWithAverage(rawPolls);

  if (playLists && list.length > 1) {
    timerLists = setInterval(() => {
      idxLists = (idxLists + 1) % list.length;
      refreshListsCarousel(rawPolls);
    }, 6000);
  }
}

/* ==========================================
   3. FOCUS PARTITO / LEADER (COLONNA DESTRA)
   ========================================== */
function computePartyStats(partyId, rawPolls) {
  let best = null;
  let worst = null;
  let sum = 0;
  let count = 0;
  let meta = null;

  for (const poll of rawPolls) {
    const found = poll.candidates.find((c) => c.id === partyId);
    if (!found) continue;
    meta = found;
    sum += found.score;
    count += 1;
    if (!best || found.score > best.score) {
      best = { score: found.score, institute: poll.institute, date: poll.date };
    }
    if (!worst || found.score < worst.score) {
      worst = { score: found.score, institute: poll.institute, date: poll.date };
    }
  }

  return {
    meta,
    avg: count ? Math.round((sum / count) * 10) / 10 : null,
    best,
    worst,
    count,
  };
}

function buildPartyFocusHtml(partyId, rawPolls) {
  const { meta, avg, best, worst, count } = computePartyStats(partyId, rawPolls);
  if (!meta) return '';

  const coal = COALITIONS[meta.defaultCoalition] || COALITIONS.altri;
  const above3 = avg !== null && avg >= ELECTION_CONFIG.thresholds.partyPct;

  return `
    <div class="glass-card candidate-focus-card poll-slide-animate" id="candidate-focus-card">
      <div class="focus-watermark" data-focus-logo="${escapeHtml(meta.wikiPage || '')}" data-focus-party="${escapeHtml(meta.name)}"></div>
      <div class="focus-header">

        <div class="focus-avatar" data-focus-leader="${escapeHtml(meta.leader)}" style="background:${meta.color}">
          ${escapeHtml(meta.shortName || getInitials(meta.name))}
        </div>
        <div>
          <div class="focus-kicker">Focus Partito • ${escapeHtml(coal.name)}</div>
          <h3 class="focus-name">${escapeHtml(meta.name)}</h3>
          <div class="focus-hint">
            ${meta.leader ? `Leader: <strong>${escapeHtml(meta.leader)}</strong> • ` : ''}
            Clicca su un altro simbolo per confrontare
          </div>
        </div>
      </div>

      <div class="focus-stats-grid">
        <div class="focus-stat-box">
          <span class="focus-stat-label">Media nel periodo (${count} ril.)</span>
          <span class="focus-stat-score">${avg !== null ? `${avg.toFixed(1)}%` : '—'}</span>
          <span class="focus-stat-meta">
            ${above3 ? '✅ Sopra soglia sbarramento (3%)' : '⚠️ Sotto soglia sbarramento (3%)'}
          </span>
        </div>

        <div class="focus-stat-box">
          <span class="focus-stat-label">Picco massimo &amp; minimo</span>
          ${best ? `
            <span class="focus-stat-score">${best.score.toFixed(1)}%</span>
            <span class="focus-stat-meta">
              Max: ${escapeHtml(best.institute)} (${escapeHtml(formatPollDate(best.date))})<br>
              Min: <strong>${worst.score.toFixed(1)}%</strong> (${escapeHtml(worst.institute)})
            </span>
          ` : `
            <span class="focus-stat-score" style="font-size:1.2rem;color:var(--text-muted)">—</span>
            <span class="focus-stat-meta">Nessun dato disponibile</span>
          `}
        </div>
      </div>
    </div>
  `;
}

function buildSimulatorHtml(rawPolls) {
  const listWithAvg = getPollsWithAverage(rawPolls);
  const activePoll = listWithAvg[Math.min(idxLists, Math.max(0, listWithAvg.length - 1))];
  const sim = simulateSeats(activePoll, activeChamber, coalitionOverrides);
  const hingeParties = PARTIES.filter((p) => p.hinge);

  return `
    <div class="glass-card poll-hero-card" id="card-simulator">
            <div class="poll-carousel-head" style="margin-bottom:0.85rem;padding-bottom:0.85rem;">
        <div class="sim-head-top">
          <div>
            <span class="poll-tour-badge">Legge 180/2026 • Proiezione Nazionale</span>
            <h3 class="poll-tour-title">Simulatore Seggi</h3>
          </div>
          <div class="sim-chamber-switch" role="group" aria-label="Seleziona Camera">
            <button type="button" class="sim-chamber-btn ${activeChamber === 'camera' ? 'active' : ''}" data-chamber="camera">Camera (400)</button>
            <button type="button" class="sim-chamber-btn ${activeChamber === 'senato' ? 'active' : ''}" data-chamber="senato">Senato (200)</button>
          </div>
        </div>
        <div class="poll-subtitle">
          <span>Base: <strong>${escapeHtml(activePoll?.institute || '—')}</strong></span>
          <span>•</span>
          <span class="sim-inline-bonus ${sim.bonusActive ? 'active' : ''}">
            <span class="sim-status-dot"></span>
            ${sim.bonusActive
              ? `Premio 42%: <strong>Attivo (${escapeHtml(sim.leaderCoalition.pct)}%)</strong>`
              : `Premio 42%: <strong>-${sim.gapToBonus}%</strong>`}
          </span>
          <span>•</span>
          <button type="button" class="institute-btn" id="toggle-alliances-btn">
            ${showAlliancesPanel ? 'Chiudi scenari' : 'Simula alleanze'}
          </button>
        </div>
      </div>

      <div class="parl-bar-wrap ${sim.leaderCoalition?.seats >= sim.chamber.majoritySeats ? 'has-majority' : ''}">
        <span class="parl-majority-label">Maggioranza: ${sim.chamber.majoritySeats}</span>
        <div class="parl-bar">
          <div class="parl-majority-line" title="Soglia maggioranza assoluta (${sim.chamber.majoritySeats} seggi)"></div>
          ${sim.coalitions.filter((c) => c.seats > 0).map((c) => {
            const widthPct = (c.seats / sim.chamber.totalSeats) * 100;
            const isBonusLeader = sim.bonusActive && sim.leaderCoalition?.id === c.id;
            return `
              <div class="parl-seg ${isBonusLeader ? 'has-shimmer' : ''}" style="width:${widthPct.toFixed(2)}%; --seg-color:${c.color};" title="${escapeHtml(c.name)}: ${c.seats} seggi (${c.pct}%)">
                ${widthPct >= 7 ? c.seats : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="sim-legend">
        ${sim.coalitions.map((c) => {
          const breakdown = (c.partySeats || [])
            .filter((p) => p.seats > 0)
            .map((p) => `<span><strong>${escapeHtml(p.shortName)}</strong> ${p.seats}</span>`)
            .join(' · ');

          return `
            <div class="sim-legend-item">
              <div class="sim-legend-left">
                <span class="sim-dot" style="background:${c.color};"></span>
                <span class="sim-legend-name">${escapeHtml(c.name)}</span>
              </div>
              <span class="sim-legend-seats">${c.seats} <small style="color:var(--text-muted);font-weight:500;">(${c.pct}%)</small></span>
              ${breakdown ? `<div class="sim-legend-parties">${breakdown}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${showAlliancesPanel ? `
        <div class="sim-alliances-box">
          <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);">
            Sposta partiti cerniera
          </div>
          ${hingeParties.map((p) => {
            const currentCoal = coalitionOverrides[p.id] || p.defaultCoalition;
            return `
              <div class="sim-alliance-row">
                <span><strong>${escapeHtml(p.name)}</strong></span>
                <select data-override-party="${escapeHtml(p.id)}">
                  <option value="csx" ${currentCoal === 'csx' ? 'selected' : ''}>Centrosinistra</option>
                  <option value="m5s" ${currentCoal === 'm5s' ? 'selected' : ''}>Corsa autonoma (M5S)</option>
                  <option value="terzo" ${currentCoal === 'terzo' ? 'selected' : ''}>Area Liberale / Centro</option>
                  <option value="cdx" ${currentCoal === 'cdx' ? 'selected' : ''}>Centrodestra</option>
                </select>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <p class="sim-disclaimer">
        Proiezione matematica indicativa su base nazionale (soglie 3% / 10%, premio al 42%). Non include i seggi esteri.
      </p>
    </div>
  `;
}

function bindSimulatorEvents(rawPolls) {
  const simCard = document.getElementById('card-simulator');
  if (!simCard) return;

  simCard.querySelectorAll('.sim-chamber-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeChamber = btn.dataset.chamber;
      refreshSimulator(rawPolls);
    });
  });

  simCard.querySelector('#toggle-alliances-btn')?.addEventListener('click', () => {
    showAlliancesPanel = !showAlliancesPanel;
    refreshSimulator(rawPolls);
  });

  simCard.querySelectorAll('select[data-override-party]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      coalitionOverrides[sel.dataset.overrideParty] = e.target.value;
      refreshSimulator(rawPolls);
    });
  });
}

function refreshSimulator(rawPolls) {
  const oldSim = document.getElementById('card-simulator');
  if (!oldSim) return;
  oldSim.outerHTML = buildSimulatorHtml(rawPolls);
  bindSimulatorEvents(rawPolls);
}

async function selectParty(partyId, rawPolls) {
  selectedPartyId = partyId;

  if (window.innerWidth <= 768) {
    openDrawer('party', partyId);
    return;
  }

  const focusEl = document.getElementById('candidate-focus-card');
  if (focusEl) {
    focusEl.outerHTML = buildPartyFocusHtml(partyId, rawPolls);
    const newFocus = document.getElementById('candidate-focus-card');
    const avatarEl = newFocus?.querySelector('[data-focus-leader]');
    const leader = avatarEl?.dataset.focusLeader;
    if (leader) {
      const imgUrl = await fetchLeaderPhoto(leader);
      if (imgUrl) avatarEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(leader)}" />`;
    }

    const wmEl = document.querySelector('#candidate-focus-card [data-focus-logo]');
    if (wmEl) {
      fetchPartyLogo(wmEl.dataset.focusLogo, wmEl.dataset.focusParty).then((imgUrl) => {
        if (imgUrl) wmEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="" aria-hidden="true" />`;
      });
    }
  }

  pollsContainer.querySelectorAll('.rank-row').forEach((row) => {
    const id = row.querySelector('.cand-avatar')?.dataset.partyId || '';
    row.classList.toggle('selected-cand', id === partyId);
  });
}

function renderPolls(polls) {
  const latestBadge = document.getElementById('latest-poll-date');

  if (!polls.length) {
    if (latestBadge) latestBadge.hidden = true;
    pollsContainer.innerHTML = `<div class="glass-card" style="padding:2rem;">Nessun sondaggio disponibile da questa data.</div>`;
    return;
  }

  const latestDate = polls[0]?.date || polls[0]?.lastModified;
  if (latestBadge && latestDate) {
    latestBadge.innerHTML = `🕒 Ultimo sondaggio: <strong>${escapeHtml(formatPollDate(latestDate))}</strong>`;
    latestBadge.hidden = false;
  }

  const listWithAvg = getPollsWithAverage(polls);
  if (!selectedPartyId) {
    selectedPartyId = listWithAvg[0]?.candidates[0]?.id || null;
  }

  pollsContainer.innerHTML = `
    <div class="polls-stack">
      ${buildListsCarouselHtml({
        polls: listWithAvg,
        currentIndex: idxLists,
        showAll: showAllLists,
        isPlaying: playLists,
      })}
      <div class="polls-right-col">
        ${buildSimulatorHtml(polls)}
        ${buildPartyFocusHtml(selectedPartyId, polls)}
      </div>
    </div>
  `;

  bindListsCarouselEvents(listWithAvg, polls);
  bindSimulatorEvents(polls);
  setupAutoPlay(polls);

  const focusAvatar = document.querySelector('[data-focus-leader]');
  if (focusAvatar?.dataset.focusLeader) {
    fetchLeaderPhoto(focusAvatar.dataset.focusLeader).then((imgUrl) => {
      if (imgUrl) focusAvatar.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(focusAvatar.dataset.focusLeader)}" />`;
    });
  }

  const wmEl = document.querySelector('#candidate-focus-card [data-focus-logo]');
  if (wmEl) {
    fetchPartyLogo(wmEl.dataset.focusLogo, wmEl.dataset.focusParty).then((imgUrl) => {
      if (imgUrl) wmEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="" aria-hidden="true" />`;
    });
  }

  if (sinceInput && polls[0]?.date) {
    const maxDate = String(polls[0].date).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(maxDate)) {
      sinceInput.max = maxDate;
      if (sinceInput.value > maxDate) sinceInput.value = maxDate;
    }
  }
}

/* ==========================================
   4. DRAWER (EDICOLA / REGOLE / AGENDA / ISTITUTI)
   ========================================== */
const drawer = document.getElementById('drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerKicker = document.getElementById('drawer-kicker');
const drawerTitle = document.getElementById('drawer-title');
const drawerBody = document.getElementById('drawer-body');
const drawerClose = document.getElementById('drawer-close');

let currentDrawerTab = null;

function getInstituteMeta(name) {
  const n = (name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const key = Object.keys(INSTITUTES_INFO).find((k) => INSTITUTES_INFO[k] && n.includes(k));
  return key
    ? INSTITUTES_INFO[key]
    : {
        fullName: name,
        founded: 'Istituto di ricerca demoscopica',
        sponsors: 'Testate giornalistiche e TV nazionali',
        method: 'Rilevazione campionaria soggetta a pubblicazione obbligatoria presso il Dipartimento per l’Informazione e l’Editoria.',
        url: 'https://www.sondaggipoliticoelettorali.it/',
      };
}

function renderInstituteDrawer(instituteName) {
  const info = getInstituteMeta(instituteName);
  const matching = pollsCache.filter(
    (p) => p.institute.toLowerCase() === instituteName.toLowerCase()
  );

  const samples = matching.map((p) => parseInt(p.sample, 10)).filter((n) => !isNaN(n) && n > 0);
  const avgSample = samples.length
    ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
    : null;
  const avgMargin = avgSample ? getMarginOfError(avgSample) : '—';
  const latestPoll = matching[0];

  drawerBody.innerHTML = `
    <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.7rem;">
      <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.08em; color:#34d399; font-weight:700;">
        ${escapeHtml(info.founded)}
      </div>
      <h3 style="font-family:var(--font-serif); font-size:1.35rem;">${escapeHtml(info.fullName)}</h3>
      <p style="color:var(--text-muted); font-size:0.9rem; line-height:1.55;">
        <strong>Principali committenti:</strong> <span style="color:var(--text);">${escapeHtml(info.sponsors)}</span>
      </p>
      <p style="color:var(--text-muted); font-size:0.9rem; line-height:1.55;">
        <strong>Metodologia:</strong> ${escapeHtml(info.method)}
      </p>
    </div>

    <div class="focus-stats-grid">
      <div class="focus-stat-box">
        <span class="focus-stat-label">Sondaggi nel periodo</span>
        <span class="focus-stat-score">${matching.length}</span>
        <span class="focus-stat-meta">Rilevazioni nazionali analizzate</span>
      </div>
      <div class="focus-stat-box">
        <span class="focus-stat-label">Campione medio</span>
        <span class="focus-stat-score">${avgSample || '—'}</span>
        <span class="focus-stat-meta">Margine di errore medio: <strong>${escapeHtml(avgMargin)}</strong></span>
      </div>
    </div>

    <div class="glass-card" style="padding:1.25rem 1.4rem; display:flex; flex-wrap:wrap; gap:0.75rem; align-items:center; justify-content:space-between;">
      <div style="font-size:0.85rem; color:var(--text-muted);">
        Ultimo rilevamento: <strong style="color:var(--text);">${latestPoll?.date ? escapeHtml(formatPollDate(latestPoll.date)) : '—'}</strong>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:0.6rem;">
        <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none;">
          🌐 Sito ufficiale ↗
        </a>
        <a href="https://www.sondaggipoliticoelettorali.it/" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none;">
          🏛️ Registro AGCOM / Presidenza ↗
        </a>
      </div>
    </div>
  `;
}

const EDICOLA_GROUPS = [
  {
    category: 'Agenzie & Quotidiani Nazionali',
    links: [
      { name: 'ANSA Politica', desc: 'Notizie e lanci parlamentari in tempo reale', url: 'https://www.ansa.it/sito/notizie/politica/politica.shtml' },
      { name: 'Corriere della Sera', desc: 'Politica interna, retroscena e commenti', url: 'https://www.corriere.it/politica/' },
      { name: 'la Repubblica', desc: 'Cronaca politica, governo e opposizioni', url: 'https://www.repubblica.it/politica/' },
      { name: 'Il Sole 24 Ore', desc: 'Politica economica, norme e istituzioni', url: 'https://www.ilsole24ore.com/sez/italia/politica' },
      { name: 'La Stampa', desc: 'Attualità politica e interviste', url: 'https://www.lastampa.it/politica/' },
    ],
  },
  {
    category: 'Approfondimento, Data & Fact-Checking',
    links: [
      { name: 'Il Post', desc: 'Spiegazioni chiare e rassegna politica', url: 'https://www.ilpost.it/politica/' },
      { name: 'Pagella Politica', desc: 'Fact-checking sulle dichiarazioni dei leader', url: 'https://pagellapolitica.it/' },
      { name: 'YouTrend', desc: 'Analisi elettorali, flussi e sondaggi', url: 'https://www.youtrend.it/' },
    ],
  },
  {
    category: 'TV All-News & Radio',
    links: [
      { name: 'RaiNews24', desc: 'Dirette istituzionali e cronaca politica', url: 'https://www.rainews.it/notizie/politica' },
      { name: 'Sky TG24', desc: 'Approfondimenti, sondaggi e dirette', url: 'https://tg24.sky.it/politica' },
      { name: 'La7', desc: 'Talk politici e maratone elettorali', url: 'https://www.la7.it/attualita' },
      { name: 'Radio Radicale', desc: 'Sedute integrali di Camera e Senato', url: 'https://www.radioradicale.it/' },
    ],
  },
];

function renderEdicolaDrawer() {
  drawerBody.innerHTML = EDICOLA_GROUPS.map((group) => `
    <div>
      <div class="kiosque-section-title">${escapeHtml(group.category)}</div>
      <div class="kiosque-grid">
        ${group.links.map((item) => {
          const domain = new URL(item.url).hostname;
          const logoUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
          return `
            <a class="glass-card kiosque-card" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">
              <div class="kiosque-left">
                <img class="kiosque-logo" src="${logoUrl}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.style.display='none'" />
                <div>
                  <div class="kiosque-name">${escapeHtml(item.name)}</div>
                  <div class="kiosque-desc">${escapeHtml(item.desc)}</div>
                </div>
              </div>
              <span class="kiosque-arrow">↗</span>
            </a>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');
}

function renderRegoleDrawer() {
  const { thresholds, chambers } = ELECTION_CONFIG;

  drawerBody.innerHTML = `
    <div class="glass-card" style="padding:1.35rem; display:flex; flex-direction:column; gap:0.65rem;">
      <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.08em; color:#34d399; font-weight:700;">
        Legge 180/2026 (Stabilicum) • Quadro attuale
      </div>
      <h3 style="font-family:var(--font-serif); font-size:1.3rem;">Come funziona il sistema elettorale</h3>
      <p style="color:var(--text-muted); font-size:0.88rem; line-height:1.55;">
        Sistema proporzionale con soglie di sbarramento e premio di maggioranza per garantire la governabilità.
        <br><strong>Nota sui ricorsi:</strong> il testo vigente è oggetto di ricorsi pendenti presso la <strong>Corte Costituzionale</strong>; eventuali modifiche della Consulta verranno recepite nei parametri del simulatore.
      </p>
    </div>

    <div class="focus-stats-grid">
      <div class="focus-stat-box">
        <span class="focus-stat-label">Camera dei Deputati</span>
        <span class="focus-stat-score">${chambers.camera.totalSeats} <small style="font-size:0.9rem;color:var(--text-muted);font-weight:500;">seggi</small></span>
        <span class="focus-stat-meta">
          Maggioranza assoluta: <strong>${chambers.camera.majoritySeats}</strong><br>
          Premio al ${thresholds.majorityBonusPct}%: +${chambers.camera.bonusSeats} seggi (tetto ${chambers.camera.maxSeatsCap})
        </span>
      </div>

      <div class="focus-stat-box">
        <span class="focus-stat-label">Senato della Repubblica</span>
        <span class="focus-stat-score">${chambers.senato.totalSeats} <small style="font-size:0.9rem;color:var(--text-muted);font-weight:500;">seggi</small></span>
        <span class="focus-stat-meta">
          Maggioranza assoluta: <strong>${chambers.senato.majoritySeats}</strong><br>
          Premio al ${thresholds.majorityBonusPct}%: +${chambers.senato.bonusSeats} seggi (tetto ${chambers.senato.maxSeatsCap})
        </span>
      </div>
    </div>

    <div class="grid-2">
      <div class="glass-card" style="padding:1.25rem; display:flex; flex-direction:column; gap:0.45rem;">
        <div style="font-weight:700; font-size:1rem;">Soglie di sbarramento</div>
        <p style="color:var(--text-muted); font-size:0.85rem; line-height:1.5;">
          • <strong>${thresholds.partyPct}%</strong> su base nazionale per le singole liste.<br>
          • <strong>${thresholds.coalitionPct}%</strong> per le coalizioni di più liste.
        </p>
      </div>

      <div class="glass-card" style="padding:1.25rem; display:flex; flex-direction:column; gap:0.45rem;">
        <div style="font-weight:700; font-size:1rem;">Voto Fuorisede &amp; AIRE</div>
        <p style="color:var(--text-muted); font-size:0.85rem; line-height:1.5;">
          Le modalità per la richiesta di voto per gli elettori temporaneamente fuori sede e per i residenti all'estero (AIRE) vengono attivate dal Viminale subito dopo l'indizione dei comizi.
        </p>
      </div>
    </div>
  `;
}

const EVENTS = [
  {
    title: 'Udienze & Verifica Legge Elettorale',
    date: '2027-01-15',
    desc: 'Finestra attesa per eventuali pronunciamenti della Corte Costituzionale sui ricorsi alla Legge 180/2026.',
  },
  {
    title: 'Possibile finestra elettorale primaverile',
    date: '2027-05-16',
    desc: 'Ipotesi di eventuale election day anticipato in concomitanza con le elezioni amministrative (non confermata).',
  },
  {
    title: 'Scadenza naturale XIX Legislatura',
    date: '2027-10-13',
    desc: 'Compimento dei 5 anni dall’insediamento delle Camere del 13 ottobre 2022.',
  },
  {
    title: 'Termine costituzionale per il voto',
    date: '2027-12-22',
    desc: 'Limite massimo (entro 70 giorni dalla fine della legislatura) previsto dall’art. 61 della Costituzione.',
  },
];

function downloadIcs(ev) {
  const d = ev.date.replace(/-/g, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT',
    `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${ev.title}`, `DESCRIPTION:${ev.desc}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${d}-palazzo-chigi-2027.ics`;
  a.click();
}

function renderAgendaDrawer() {
  drawerBody.innerHTML = `
    <div class="glass-card" style="padding:1.25rem 1.4rem;">
      <p style="color:var(--text-muted);font-size:0.88rem;line-height:1.5;">
        In Italia la data esatta delle elezioni politiche viene fissata con decreto del Presidente della Repubblica. Nel frattempo ecco le scadenze costituzionali di riferimento (e ricorda il <strong>divieto di pubblicazione dei sondaggi negli ultimi 15 giorni</strong> prima del voto).
      </p>
    </div>
    <div class="grid-2">
      ${EVENTS.map((ev, i) => `
        <div class="glass-card agenda-card">
          <span class="agenda-date">${new Date(ev.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <h3 style="font-family:var(--font-serif);font-size:1.2rem;">${escapeHtml(ev.title)}</h3>
          <p style="color:var(--text-muted);font-size:0.86rem;">${escapeHtml(ev.desc)}</p>
          <button class="ics-btn" data-idx="${i}">📅 Aggiungi al calendario (.ics)</button>
        </div>
      `).join('')}
    </div>
  `;

  drawerBody.querySelectorAll('.ics-btn').forEach((btn) => {
    btn.addEventListener('click', () => downloadIcs(EVENTS[Number(btn.dataset.idx)]));
  });
}

function renderAboutDrawer() {
  drawerBody.innerHTML = `
    <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.75rem;">
      <h3 style="font-family:var(--font-serif); font-size:1.25rem;">Progetto civico &amp; Open Source</h3>
      <p style="color:var(--text-muted); font-size:0.9rem; line-height:1.55;">
        <strong>Palazzo Chigi 2027</strong> è un osservatorio indipendente, gratuito e senza pubblicità, sviluppato senza alcuna affiliazione politica o istituzionale.
        Il codice sorgente è liberamente accessibile e riutilizzabile sotto <strong>licenza MIT</strong>.
      </p>
      <div style="display:flex; flex-wrap:wrap; gap:0.6rem; margin-top:0.25rem;">
        <a href="https://github.com/gvincenzi/palazzo-chigi-2027" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none; flex:0 1 auto;">
          💻 Codice sorgente su GitHub ↗
        </a>
        <a href="https://gvincenzi.github.io/elysee-2027/" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none; flex:0 1 auto;">
          🇫🇷 Progetto gemello Élysée 2027 ↗
        </a>
      </div>
    </div>

    <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.65rem;">
      <h3 style="font-family:var(--font-serif); font-size:1.25rem;">Fonti dei dati</h3>
      <ul style="color:var(--text-muted); font-size:0.88rem; line-height:1.65; padding-left:1.15rem;">
        <li><strong>Sondaggi:</strong> Rilevazioni pubbliche depositate sul registro ufficiale <a href="https://www.sondaggipoliticoelettorali.it/" target="_blank" rel="noopener" style="color:#34d399;">sondaggipoliticoelettorali.it</a> (Presidenza del Consiglio / AGCOM).</li>
        <li><strong>Volti dei leader &amp; simboli:</strong> API pubbliche di <a href="https://it.wikipedia.org/" target="_blank" rel="noopener" style="color:#34d399;">Wikipedia Italia</a>.</li>
        <li><strong>Edicola:</strong> Collegamenti diretti alle principali testate, agenzie, TV e siti di fact-checking italiani.</li>
      </ul>
    </div>

    <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.6rem;">
      <h3 style="font-family:var(--font-serif); font-size:1.25rem;">Autore, Licenza &amp; Privacy</h3>
      <p style="color:var(--text-muted); font-size:0.88rem; line-height:1.55;">
        Ideato e sviluppato da <strong>Giuseppe Vincenzi</strong> • Licenza <strong>MIT</strong>.<br>
        <strong>Privacy:</strong> Questo sito non utilizza database, strumenti di tracciamento né cookie pubblicitari. Le preferenze (tema, cache locale dei sondaggi) restano esclusivamente nel <code>localStorage</code> del tuo browser.
      </p>
    </div>
  `;
}

function openDrawer(tab, param = null) {
  currentDrawerTab = tab;
  document.getElementById('mobile-home-btn')?.classList.remove('active');
  document.querySelectorAll('[data-drawer]').forEach((b) => {
    b.classList.toggle('active', b.dataset.drawer === tab);
  });

  if (tab === 'institute' && param) {
    drawerKicker.textContent = 'Istituto Demoscopico';
    drawerTitle.textContent = param;
    renderInstituteDrawer(param);
  } else if (tab === 'party' && param) {
    const found = pollsCache.flatMap((p) => p.candidates).find((c) => c.id === param);
    drawerKicker.textContent = 'Focus Partito';
    drawerTitle.textContent = found?.name || param;
    drawerBody.innerHTML = buildPartyFocusHtml(param, pollsCache);
    const avatarEl = drawerBody.querySelector('[data-focus-leader]');
    if (avatarEl?.dataset.focusLeader) {
      fetchLeaderPhoto(avatarEl.dataset.focusLeader).then((imgUrl) => {
        if (imgUrl) avatarEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(avatarEl.dataset.focusLeader)}" />`;
      });
    }

    const wmEl = document.querySelector('#candidate-focus-card [data-focus-logo]');
    if (wmEl) {
      fetchPartyLogo(wmEl.dataset.focusLogo, wmEl.dataset.focusParty).then((imgUrl) => {
        if (imgUrl) wmEl.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="" aria-hidden="true" />`;
      });
    }
  } else if (tab === 'news') {
    drawerKicker.textContent = 'Stampa, TV & Fact-Checking';
    drawerTitle.textContent = 'Edicola Palazzo Chigi 2027';
    renderEdicolaDrawer();
  } else if (tab === 'regole') {
    drawerKicker.textContent = 'Camera & Senato';
    drawerTitle.textContent = 'Legge Elettorale & Seggi';
    renderRegoleDrawer();
  } else if (tab === 'agenda') {
    drawerKicker.textContent = 'Scadenze Istituzionali';
    drawerTitle.textContent = 'Calendario verso il 2027';
    renderAgendaDrawer();
  } else if (tab === 'about') {
    drawerKicker.textContent = 'Trasparenza & Open Source';
    drawerTitle.textContent = 'Info, Fonti & Licenza';
    renderAboutDrawer();
  }


  drawer.classList.add('open');
  drawerBackdrop.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  currentDrawerTab = null;
  drawer.classList.remove('open');
  drawerBackdrop.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  document.querySelectorAll('[data-drawer]').forEach((b) => b.classList.remove('active'));
  document.getElementById('mobile-home-btn')?.classList.add('active');
}

/* ==========================================
   5. CARICAMENTO INIZIALE & EVENTI
   ========================================== */
function getDefaultSinceDate() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

let sinceDate = getDefaultSinceDate();
let isCustomSinceDate = false;

if (sinceInput) {
  sinceInput.max = new Date().toISOString().slice(0, 10);
  sinceInput.value = sinceDate;
  sinceInput.addEventListener('change', (e) => {
    if (!e.target.value) return;
    isCustomSinceDate = true;
    sinceDate = e.target.value;
    pollsContainer.innerHTML = `<div class="skeleton" style="height:420px"></div>`;
    loadAllData();
  });
}

async function loadAllData() {
  try {
    const allPolls = await fetchLatestPolls('');

    if (!isCustomSinceDate && allPolls.length > 0) {
      const hasRecent = allPolls.some((p) => !p.date || p.date >= sinceDate);
      if (!hasRecent && allPolls[0]?.date) {
        sinceDate = String(allPolls[0].date).slice(0, 10);
        if (sinceInput) sinceInput.value = sinceDate;
      }
    }

    pollsCache = sinceDate
      ? allPolls.filter((p) => !p.date || p.date >= sinceDate)
      : allPolls;

    idxLists = 0;
    renderPolls(pollsCache);
  } catch (err) {
    pollsContainer.innerHTML = `<div class="glass-card" style="padding:2rem;color:var(--rouge)">Errore caricamento sondaggi: ${escapeHtml(err.message)}</div>`;
  }
}

document.querySelectorAll('[data-drawer]').forEach((btn) => {
  btn.addEventListener('click', () => openDrawer(btn.dataset.drawer));
});

drawerClose.addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && currentDrawerTab) closeDrawer();
});

document.getElementById('refresh-btn').addEventListener('click', () => {
  storage.clearCache();
  loadAllData();
});

/* ==========================================
   6. CONDIVISIONE (MOBILE NATIVA / DESKTOP MENU)
   ========================================== */
const SHARE_URL = 'https://gvincenzi.github.io/palazzo-chigi-2027/';
const shareTriggerBtn = document.getElementById('share-trigger-btn');
const sharePopover = document.getElementById('share-popover');
const shareCopyBtn = document.getElementById('share-copy-btn');
const shareCopyLabel = document.getElementById('share-copy-label');

function getSharePayload() {
  const target = new Date(ELECTION_CONFIG.targetDate).getTime();
  const daysLeft = Math.max(0, Math.floor((target - Date.now()) / 86400000));
  return {
    title: 'Palazzo Chigi 2027 — Osservatorio elettorale',
    text: `Elezioni Politiche 2027 (-${daysLeft} giorni alla scadenza della legislatura): segui la media dei sondaggi, le coalizioni e la proiezione dei seggi su Palazzo Chigi 2027`,
    url: SHARE_URL,
  };
}

function closeSharePopover() {
  if (!sharePopover) return;
  sharePopover.classList.remove('open');
  sharePopover.setAttribute('aria-hidden', 'true');
}

if (shareTriggerBtn && sharePopover) {
  shareTriggerBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const payload = getSharePayload();

    if (window.innerWidth <= 768 && navigator.share) {
      try { await navigator.share(payload); } catch {}
      return;
    }

    document.getElementById('share-x').href =
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(payload.text)}&url=${encodeURIComponent(payload.url)}`;
    document.getElementById('share-linkedin').href =
      `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(`${payload.text} ${payload.url}`)}`;
    document.getElementById('share-whatsapp').href =
      `https://wa.me/?text=${encodeURIComponent(`${payload.text} ${payload.url}`)}`;

    const isOpen = sharePopover.classList.toggle('open');
    sharePopover.setAttribute('aria-hidden', String(!isOpen));
  });

  shareCopyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      shareCopyLabel.textContent = '✓ Link copiato!';
      setTimeout(() => {
        shareCopyLabel.textContent = 'Copia il link';
        closeSharePopover();
      }, 1400);
    } catch {
      window.prompt('Copia il link:', SHARE_URL);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.share-wrap')) closeSharePopover();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSharePopover();
  });
}

initTheme();
startCountdown();
loadAllData();
