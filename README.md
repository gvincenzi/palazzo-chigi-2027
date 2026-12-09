<p align="center">
  <img src="./icon.svg" width="110" height="110" alt="Logo Palazzo Chigi 2027" />
</p>

<h1 align="center">🇮🇹 Palazzo Chigi 2027 — Osservatorio elettorale</h1>

<p align="center">
  Dashboard («cockpit») moderna, 100% statica e PWA per seguire sondaggi, coalizioni e proiezioni dei seggi verso le elezioni politiche italiane del 2027.
</p>

<p align="center">
  <a href="https://gvincenzi.github.io/palazzo-chigi-2027/" target="_blank">
    <strong>🌐 Accedi al sito: gvincenzi.github.io/palazzo-chigi-2027</strong>
  </a>
  <br />
  <a href="https://gvincenzi.github.io/elysee-2027/" target="_blank">
    🇫🇷 Progetto gemello: Élysée 2027
  </a>
</p>

---

Progettato senza database né server backend, il progetto si appoggia esclusivamente su **dati aperti**, API pubbliche e sul **`localStorage`** del browser per la cache locale e le preferenze dell'utente.

## ✨ Funzionalità principali

- **Conto alla rovescia verso il voto** : monitoraggio in tempo reale fino alla scadenza naturale della XIX Legislatura (**13 ottobre 2027**) con indicazione del limite costituzionale (**22 dicembre 2027**), pronto ad aggiornarsi al decreto ufficiale di indizione dei comizi.
- **Barometro dei sondaggi (Liste & Partiti)** :
  - **Selettore di periodo dinamico** («Periodo dal») per filtrare lo storico delle rilevazioni disponibili.
  - **Media dei sondaggi** calcolata automaticamente su tutte le rilevazioni del periodo selezionato, con normalizzazione automatica dei nomi e delle sigle dei partiti.
  - Carosello interattivo (con modalità *Play / Pausa*) che mostra i primi 6 partiti (espandibile a tutte le liste rilevate) e l'indicatore della **soglia di sbarramento del 3%**.
  - **Precisione statistica** : data di pubblicazione, committente, dimensione del campione e calcolo automatico del margine di errore (intervallo di confidenza al 95%).
  - **Schede dettagliate degli istituti** : cliccando sul nome di un istituto si aprono i principali committenti, la metodologia, le statistiche sul periodo e il link al registro ufficiale AGCOM / Presidenza del Consiglio.
- **Simulatore Seggi Camera & Senato (Legge 180/2026 — Stabilicum)** :
  - Switch rapido tra **Camera dei Deputati (400 seggi, maggioranza 201)** e **Senato della Repubblica (200 seggi, maggioranza 101)** sincronizzato in tempo reale con il sondaggio attivo nel carosello.
  - **Barra parlamentare orizzontale «Glass & Glow»** con marcatore della maggioranza assoluta e riflesso animato quando scatta il **premio di maggioranza al 42%** (+70 seggi Camera / +35 Senato, con tetti 220 / 113).
  - Ripartizione dei seggi per coalizione e dettaglio per singolo partito sopra la soglia del 3%.
  - **Simula alleanze** : pannello interattivo per spostare i partiti cerniera tra le diverse coalizioni e osservare in diretta l'impatto sui seggi e sulla soglia del 42%.
- **Focus Partito & Leader interattivo** : cliccando su qualsiasi avatar/simbolo si visualizzano la media nel periodo, il picco massimo, il minimo, il leader e la filigrana del simbolo ufficiale.
- **Pannello laterale (Drawer Glassmorphism)** accessibile dalla barra superiore (e dalla tab bar fissa in basso su mobile) :
  - **Edicola** : accesso diretto con loghi alle sezioni politiche dei principali media italiani (Agenzie & Quotidiani, Data & Fact-Checking, TV All-News & Radio).
  - **Regole & Seggi** : riepilogo chiaro del funzionamento della Legge 180/2026 (soglie 3% / 10% / 42%), nota sui ricorsi pendenti alla Corte Costituzionale e informazioni su voto fuorisede / AIRE.
  - **Agenda** : calendario istituzionale verso il 2027 con esportazione diretta in formato `.ics` (Google Calendar, Apple Calendar, Outlook) e promemoria sulla *Par Condicio* (-15 giorni).
  - **Info & Licenza (`ⓘ`)** : trasparenza sulle fonti dati, licenza MIT e privacy (zero cookie, zero tracciamento).
- **Esperienza Mobile & PWA** : interfaccia ottimizzata per smartphone con barra di navigazione inferiore, legenda adattiva a tutta larghezza e installazione su schermata Home (`manifest.json`).
- **Tema Scuro / Chiaro** : modalità scura predefinita con selettore memorizzato nel `localStorage`.

---

## 🛠️ Stack tecnico

- **HTML5** semantico & **PWA** (`manifest.json`)
- **CSS3 modulare** (Variabili CSS, Grid/Flexbox, Glassmorphism, `clamp()` adattivo al viewport)
- **JavaScript Vanilla (ES6 Modules)** — zero dipendenze, zero framework
- **Storage client** : `localStorage` con sistema di cache a scadenza (TTL)

### Struttura del progetto

```text
/
├── index.html          # Struttura principale, topbar e drawer laterale
├── manifest.json       # Configurazione PWA (installazione mobile)
├── icon.svg            # Logo vectoriale & favicon (podio tricolore 2027)
├── icon-180.png        # Icona iOS / Apple Touch Icon
├── data/
│   └── polls.json      # Dataset normalizzato dei sondaggi nazionali
├── css/
│   ├── base.css        # Variabili di tema, tipografia, sfondo Aurora tricolore
│   ├── layout.css      # Topbar sticky, selettore periodo e contenitore responsive
│   ├── countdown.css   # Sezione Hero Countdown tricolore
│   ├── polls.css       # Carosello liste, Simulatore Seggi Glass & Glow, Focus Partito
│   ├── drawer.css      # Drawer laterale, Edicola, Schede istituti, Regole e Agenda
│   └── mobile.css      # Ergonomia dedicata agli schermi mobile (< 768px)
└── js/
    ├── main.js         # Controller principale, medie, carosello, UI e drawer
    ├── config.js       # Parametri Legge 180/2026, partiti, alias, coalizioni e istituti
    ├── simulator.js    # Motore matematico proporzionale + premio 42% (Camera/Senato)
    ├── api-polls.js    # Caricamento sondaggi, volti leader e simboli partito
    └── storage.js      # Gestione cache localStorage (TTL)
```

---

## 📊 Fonti dei dati

- **Sondaggi elettorali** : rilevazioni pubbliche depositate sul registro ufficiale [sondaggipoliticoelettorali.it](https://www.sondaggipoliticoelettorali.it/) (Presidenza del Consiglio dei Ministri / AGCOM), strutturate in `data/polls.json`.
- **Volti dei leader e simboli dei partiti** : recuperati dinamicamente tramite le API pubbliche di [Wikipedia Italia](https://it.wikipedia.org/).
- **Edicola politica** : collegamenti diretti alle testate *ANSA*, *Corriere della Sera*, *la Repubblica*, *Il Sole 24 Ore*, *La Stampa*, *Il Post*, *Pagella Politica*, *YouTrend*, *RaiNews24*, *Sky TG24*, *La7* e *Radio Radicale*.

---

## 🚀 Avviare il progetto in locale

Il progetto utilizza i **moduli ES6** (`<script type="module">`) e deve essere servito tramite un server HTTP locale (l'apertura diretta via `file://` è bloccata dai browser).

```bash
# Clona il repository
git clone https://github.com/gvincenzi/palazzo-chigi-2027.git
cd palazzo-chigi-2027

# Avvia un server locale (a scelta):
npx serve .
# oppure con Python:
python3 -m http.server 8000
```

Apri poi `http://localhost:8000` (o la porta indicata) nel browser.

---

## 👤 Autore

**Giuseppe Vincenzi**

---

## 📄 Licenza

Questo progetto è distribuito sotto licenza **MIT**. Consulta il file [LICENSE](./LICENSE) per maggiori informazioni.
