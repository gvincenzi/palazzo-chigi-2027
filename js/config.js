// js/config.js

export const ELECTION_CONFIG = {
  targetDate: '2027-10-13T08:00:00', // Scadenza naturale XIX Legislatura
  isOfficialDate: false,             // Impostare a true dopo il decreto del Quirinale
  parCondicioDays: 15,               // Divieto pubblicazione sondaggi ultimi 15 giorni

  thresholds: {
    partyPct: 3.0,                   // Soglia di sbarramento singola lista
    coalitionPct: 10.0,              // Soglia di sbarramento coalizione
    majorityBonusPct: 42.0,          // Soglia per far scattare il premio di maggioranza
  },

  chambers: {
    camera: {
      label: 'Camera',
      totalSeats: 400,
      majoritySeats: 201,
      bonusSeats: 70,
      maxSeatsCap: 220,
    },
    senato: {
      label: 'Senato',
      totalSeats: 200,
      majoritySeats: 101,
      bonusSeats: 35,
      maxSeatsCap: 113,
    },
  },
};

export const COALITIONS = {
  cdx: { id: 'cdx', name: 'Centrodestra', color: '#0284c7', order: 1 },
  csx: { id: 'csx', name: 'Centrosinistra', color: '#ef4444', order: 2 },
  m5s: { id: 'm5s', name: 'M5S (Autonomo)', color: '#eab308', order: 3 },
  terzo: { id: 'terzo', name: 'Area Liberale / Centro', color: '#8b5cf6', order: 4 },
  fn: { id: 'fn', name: 'Futuro Nazionale', color: '#1e293b', order: 5 },
  altri: { id: 'altri', name: 'Altre liste', color: '#64748b', order: 6 },
};

export const PARTIES = [
  {
    id: 'fdi',
    name: "Fratelli d'Italia",
    shortName: 'FdI',
    leader: 'Giorgia Meloni',
    color: '#0d378a',
    defaultCoalition: 'cdx',
    aliases: ['fdi', "fratelli d'italia", 'fratelli d’italia', 'meloni'],
    wikiPage: "Fratelli_d'Italia_(partito_politico)",
  },
  {
    id: 'pd',
    name: 'Partito Democratico',
    shortName: 'PD',
    leader: 'Elly Schlein',
    color: '#ef4444',
    defaultCoalition: 'csx',
    aliases: ['pd', 'partito democratico', 'schlein'],
    wikiPage: "Partito_Democratico_(Italia)",
  },
  {
    id: 'm5s',
    name: 'Movimento 5 Stelle',
    shortName: 'M5S',
    leader: 'Giuseppe Conte',
    color: '#eab308',
    defaultCoalition: 'csx', // Modificabile dall'utente nello scenario alleanze
    hinge: true,             // Partito "cerniera" spostabile nel simulatore
    aliases: ['m5s', 'movimento 5 stelle', 'movimento cinque stelle', '5 stelle', 'conte'],
    wikiPage: "Movimento_5_Stelle",
  },
  {
    id: 'fi',
    name: 'Forza Italia',
    shortName: 'FI',
    leader: 'Antonio Tajani',
    color: '#0ea5e9',
    defaultCoalition: 'cdx',
    aliases: ['fi', 'forza italia', 'forza italia - noi moderati', 'tajani'],
    wikiPage: "Forza_Italia_(2013)",
  },
  {
    id: 'lega',
    name: 'Lega',
    shortName: 'Lega',
    leader: 'Matteo Salvini',
    color: '#16a34a',
    defaultCoalition: 'cdx',
    aliases: ['lega', 'lega salvini premier', 'lega per salvini premier', 'salvini'],
    wikiPage: "Lega_per_Salvini_Premier",
  },
  {
    id: 'avs',
    name: 'Alleanza Verdi e Sinistra',
    shortName: 'AVS',
    leader: 'Nicola Fratoianni',
    color: '#22c55e',
    defaultCoalition: 'csx',
    aliases: ['avs', 'alleanza verdi e sinistra', 'verdi e sinistra', 'verdi/si', 'sinistra italiana'],
    wikiPage: "Alleanza_Verdi_e_Sinistra",
  },
  {
    id: 'azione',
    name: 'Azione',
    shortName: 'Azione',
    leader: 'Carlo Calenda',
    color: '#2563eb',
    defaultCoalition: 'terzo',
    hinge: true,
    aliases: ['azione', 'calenda'],
    wikiPage: "Azione_(partito_politico)",
  },
  {
    id: 'iv',
    name: 'Italia Viva',
    shortName: 'IV',
    leader: 'Matteo Renzi',
    color: '#ec4899',
    defaultCoalition: 'csx',
    hinge: true,
    aliases: ['iv', 'italia viva', 'renzi', 'casa riformista'],
    wikiPage: "Italia_Viva",
  },
  {
    id: 'piueuropa',
    name: '+Europa',
    shortName: '+Eu',
    leader: 'Riccardo Magi',
    color: '#f59e0b',
    defaultCoalition: 'csx',
    hinge: true,
    aliases: ['+europa', 'più europa', 'piu europa', '+eu', 'magi'],
    wikiPage: "%2BEuropa",
  },
  {
    id: 'nm',
    name: 'Noi Moderati',
    shortName: 'NM',
    leader: 'Maurizio Lupi',
    color: '#38bdf8',
    defaultCoalition: 'cdx',
    aliases: ['nm', 'noi moderati', 'lupi'],
    wikiPage: "Noi_Moderati",
  },
  {
    id: 'fn',
    name: 'Futuro Nazionale',
    shortName: 'FN',
    leader: 'Roberto Vannacci',
    color: '#1e293b',
    defaultCoalition: 'fn',
    hinge: true,
    aliases: ['fn', 'futuro nazionale', 'vannacci'],
    wikiPage: 'Futuro_Nazionale',
  },
];

export function resolveParty(rawName) {
  const clean = String(rawName || '').trim().toLowerCase();
  const found = PARTIES.find(
    (p) => p.name.toLowerCase() === clean || p.aliases.includes(clean)
  );
  if (found) return found;

  return {
    id: clean.replace(/[^a-z0-9]/g, '_') || 'altro',
    name: String(rawName || 'Altro').trim(),
    shortName: String(rawName || 'Altro').trim().slice(0, 6),
    leader: '',
    color: '#64748b',
    defaultCoalition: 'altri',
    hinge: false,
    wikiPage: '',
  };
}

export const INSTITUTES_INFO = {
  swg: {
    fullName: 'SWG S.p.A.',
    founded: 'Fondato a Trieste nel 1981',
    sponsors: 'TG La7 (Enrico Mentana), Il Sole 24 Ore',
    method: 'Sondaggio CATI-CAMI-CAWI su campione stratificato per quote (genere, età, area geografica).',
    url: 'https://www.swg.it/',
  },
  ipsos: {
    fullName: 'Ipsos Italia',
    founded: 'Presente in Italia dal 1993',
    sponsors: 'Corriere della Sera, DiMartedì (La7)',
    method: 'Interviste telefoniche e online (CATI/CAWI) su panel nazionale rappresentativo.',
    url: 'https://www.ipsos.com/it-it',
  },
  tecnè: {
    fullName: 'Tecnè S.r.l.',
    founded: 'Istituto di ricerca dal 1997',
    sponsors: 'Mediaset (Quarta Repubblica, Zona Bianca), Dire',
    method: 'Tecnica mista CATI-CAWI su campione probabilistico stratificato.',
    url: 'https://www.tecne-italia.it/',
  },
  tecne: null, // gestito con fallback normalizzato
  euromedia: {
    fullName: 'Euromedia Research',
    founded: 'Fondato nel 2005 (Alessandra Ghisleri)',
    sponsors: 'Porta a Porta (Rai 1), La Stampa',
    method: 'Interviste telefoniche (CATI) e telematiche (CAWI) con ponderazione socio-demografica.',
    url: 'https://www.euromediaresearch.it/',
  },
  noto: {
    fullName: 'Noto Sondaggi',
    founded: 'Diretto da Antonio Noto',
    sponsors: 'Porta a Porta (Rai 1), Il Sole 24 Ore, QN',
    method: 'Panel CAWI e interviste CATI su campione rappresentativo della popolazione maggiorenne.',
    url: 'https://www.notosondaggi.it/',
  },
  youtrend: {
    fullName: 'Quorum / YouTrend',
    founded: 'Fondato nel 2012',
    sponsors: 'Sky TG24, Agi',
    method: 'Sondaggi CAWI su panel proprietario ponderato per voto passato e variabili demografiche.',
    url: 'https://www.youtrend.it/',
  },
  demopolis: {
    fullName: 'Istituto Demopolis',
    founded: 'Fondato nel 2005 (Pietro Vento)',
    sponsors: 'Otto e Mezzo (La7)',
    method: 'Campione stratificato con rilevazione mista telefonica e online.',
    url: 'https://www.demopolis.it/',
  },
  bidimedia: {
    fullName: 'BiDiMedia',
    founded: 'Attivo dal 2016',
    sponsors: 'Sondaggi mensili indipendenti',
    method: 'Panel CAWI ponderato su variabili demografiche, territoriali e comportamento elettorale pregresso.',
    url: 'https://www.sondaggibidimedia.it/',
  },
  piepoli: {
    fullName: 'Istituto Piepoli',
    founded: 'Fondato da Nicola Piepoli',
    sponsors: 'Rai, Affaritaliani',
    method: 'Rilevazioni CATI-CAWI su campione nazionale.',
    url: 'https://www.istitutopiepoli.it/',
  },
};
