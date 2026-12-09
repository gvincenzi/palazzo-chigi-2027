// js/simulator.js
import { ELECTION_CONFIG, COALITIONS } from './config.js?v=4';

/**
 * Ripartizione proporzionale con metodo dei quozienti naturali e maggiori resti (Hare-Niemeyer)
 */
function allocateProportional(items, totalSeats) {
  const totalScore = items.reduce((sum, item) => sum + item.score, 0);
  if (!totalScore || totalSeats <= 0) {
    return items.map((item) => ({ ...item, seats: 0 }));
  }

  const exacts = items.map((item) => {
    const exact = (item.score / totalScore) * totalSeats;
    return {
      ...item,
      seats: Math.floor(exact),
      remainder: exact - Math.floor(exact),
    };
  });

  let assigned = exacts.reduce((sum, item) => sum + item.seats, 0);
  const byRemainder = [...exacts].sort((a, b) => b.remainder - a.remainder);

  let i = 0;
  while (assigned < totalSeats && byRemainder.length > 0) {
    byRemainder[i % byRemainder.length].seats += 1;
    assigned += 1;
    i += 1;
  }

  return exacts;
}

/**
 * Calcola la proiezione dei seggi per Camera o Senato dato un sondaggio
 */
export function simulateSeats(poll, chamberKey = 'camera', coalitionOverrides = {}) {
  const chamber = ELECTION_CONFIG.chambers[chamberKey] || ELECTION_CONFIG.chambers.camera;
  const { partyPct, coalitionPct, majorityBonusPct } = ELECTION_CONFIG.thresholds;

  if (!poll || !poll.candidates?.length) {
    return {
      chamber,
      bonusActive: false,
      gapToBonus: majorityBonusPct,
      leaderCoalition: null,
      coalitions: [],
    };
  }

  // 1. Raggruppa i partiti per coalizione (applicando eventuali override utente)
  const coalMap = new Map();

  for (const cand of poll.candidates) {
    const rawCoalId = coalitionOverrides[cand.id] || cand.defaultCoalition || 'altri';
    const isSolo = rawCoalId === 'solo';
    const coalId = isSolo ? `solo_${cand.id}` : rawCoalId;
    const coalMeta = isSolo
      ? { id: coalId, name: cand.name, color: cand.color, order: 4 }
      : (COALITIONS[coalId] || COALITIONS.altri);

    if (!coalMap.has(coalId)) {
      coalMap.set(coalId, {
        ...coalMeta,
        pct: 0,
        allParties: [],
        eligibleParties: [],
      });
    }

    const entry = coalMap.get(coalId);
    entry.pct += cand.score;
    entry.allParties.push(cand);
    if (cand.score >= partyPct) {
      entry.eligibleParties.push({ ...cand, score: cand.score });
    }
  }

  // 2. Filtra coalizioni/liste ammesse al riparto
  const coalitionsList = Array.from(coalMap.values()).map((c) => {
    const isSingleList = c.allParties.length === 1;
    const passesCoalitionThreshold = isSingleList
      ? c.pct >= partyPct
      : c.pct >= coalitionPct;

    const eligibleScore = passesCoalitionThreshold
      ? c.eligibleParties.reduce((s, p) => s + p.score, 0)
      : 0;

    return {
      ...c,
      pct: Math.round(c.pct * 10) / 10,
      eligibleScore,
      seats: 0,
    };
  });

  const eligibleCoalitions = coalitionsList.filter((c) => c.eligibleScore > 0);
  if (!eligibleCoalitions.length) {
    return {
      chamber,
      bonusActive: false,
      gapToBonus: majorityBonusPct,
      leaderCoalition: null,
      coalitions: coalitionsList.sort((a, b) => a.order - b.order),
    };
  }

  // 3. Calcolo proporzionale di base
  const baseAllocated = allocateProportional(
    eligibleCoalitions.map((c) => ({ id: c.id, score: c.eligibleScore })),
    chamber.totalSeats
  );

  baseAllocated.forEach((alloc) => {
    const target = coalitionsList.find((c) => c.id === alloc.id);
    if (target) target.seats = alloc.seats;
  });

  // 4. Verifica soglia Premio di Maggioranza (42%)
  const sortedByPct = [...eligibleCoalitions].sort((a, b) => b.pct - a.pct);
  const leader = sortedByPct[0];
  const bonusActive = leader && leader.pct >= majorityBonusPct;
  const gapToBonus = leader ? Math.max(0, Math.round((majorityBonusPct - leader.pct) * 10) / 10) : majorityBonusPct;

  if (bonusActive && eligibleCoalitions.length > 1) {
    const leaderObj = coalitionsList.find((c) => c.id === leader.id);
    const boostedSeats = Math.min(
      chamber.maxSeatsCap,
      Math.max(chamber.majoritySeats, leaderObj.seats + chamber.bonusSeats)
    );
    leaderObj.seats = boostedSeats;

    const remainingSeats = Math.max(0, chamber.totalSeats - boostedSeats);
    const others = eligibleCoalitions.filter((c) => c.id !== leader.id);
    const othersAllocated = allocateProportional(
      others.map((c) => ({ id: c.id, score: c.eligibleScore })),
      remainingSeats
    );

    othersAllocated.forEach((alloc) => {
      const target = coalitionsList.find((c) => c.id === alloc.id);
      if (target) target.seats = alloc.seats;
    });
  }

  // 5. Ripartisce i seggi interni di ogni coalizione tra i suoi partiti ammessi
  coalitionsList.forEach((c) => {
    if (c.seats > 0 && c.eligibleParties.length > 0) {
      c.partySeats = allocateProportional(c.eligibleParties, c.seats)
        .sort((a, b) => b.seats - a.seats);
    } else {
      c.partySeats = [];
    }
  });

  const nonZeroCoalitions = coalitionsList
    .filter((c) => c.seats > 0 || c.pct >= 3)
    .sort((a, b) => a.order - b.order);

  return {
    chamber,
    bonusActive,
    gapToBonus,
    leaderCoalition: coalitionsList.find((c) => c.id === leader.id) || null,
    coalitions: nonZeroCoalitions,
  };
}
