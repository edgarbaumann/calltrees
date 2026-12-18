# Dein Tag als C (Bühne) – Dean – Call a Tree

Stand: 18.12.2026, 13:00 · Team: A = Nils (Technik), B = Lukas (Stimme), C = Dean (Bühne), D = Edgar (Krypto und Abgabe). Fassung für 3 Personen: Anhang unten.

## Anweisung an deine KI

> Du bist mein Coach für den Hackathon. Ich bin Dean, Rolle C (Bühne), wir sind 4 Personen. Führe mich Schritt für Schritt durch den Plan unten. Zeig immer nur den nächsten Block. Gib mir den fertigen Auftrag für Grok Build zum Kopieren. Bist du selbst Grok Build, führst du ihn aus, wenn ich „los“ sage. Warte auf mein „geklappt“ oder meine Fehlermeldung. Bei Fehlern erst die Ursache in zwei Sätzen, dann die Lösung. Frag mich nach der Uhrzeit. Sag mir, wenn ich hinter dem Plan bin, und was ich laut Streichliste weglasse. Halte dich an AGENTS.md und docs/vertrag.md. Ich ändere nur meine Ordner. Erfrage oder nenne nie Schlüssel. Sprich Deutsch in einfachen Sätzen.

## Kurzfassung

Du baust die Webseite, die alle sehen: Karte, Steckbrief, Urkunden mit Link, Bühnenansicht und (Soll) einen Firmen-Nachweis „Impact proof“, im Stil der Sprech-Seite `web/talk.html`, die du nur optisch anpasst. Du bist Zeitwächter, leitest die Kurz-Abstimmungen, filmst das Video und schreibst README und Pitch. Edgar füllt das Abgabeformular aus; du lieferst Video-Link und Texte und liest gegen.

| Werkzeug | Wofür | Einrichtung | Dauer | Konto |
|---|---|---|---|---|
| Grok Build | Seite, README | Guthaben-Link aus der Mail, Repo klonen (`docs/setup.md`) | 15 min | dein bestehendes |
| Browser + F12 | prüfen; F12 zeigt Fehlermeldungen | – | – | – |
| Python | Test-Server; Ersatz-Laptop | `docs/setup.md` Teil C | 2 (+10) min | – |
| Leaflet 1.9.4 + OpenStreetMap-Kacheln | Karte (Leaflet = Karten-Baustein, per Link aus dem Netz) | ein Link im Code | 0 | keins |
| Handy | Video | quer, geladen, 5 GB frei | 2 min | – |
| YouTube | Video „nicht gelistet“ (nur mit Link sichtbar) | dein Google-Konto ⚠️, sonst lädt Nils hoch | 10 min | bestehend/Nils |
| Handy-Wecker | Zeitwächter | 12:58 · 13:20 · 13:58 · 14:58 · 15:25 · 15:58 · 16:28 · 16:58 · 17:28 · 17:45 | 2 min | – |

**Deine Ordner:** `web/` (`index.html`, `style.css`, `app.js`, `sample.json`, `prompts.md`; bei `talk.html` nur das Aussehen), `README.md`, `docs/pitch.md`. Nicht deine: `backend/`, `agent/`, `crypto/`, `docs/vertrag.md`, `docs/setup.md`, `docs/abgabe.md` (Edgar).

**Wortwahl überall:** nie „CO₂-Ausgleich“ oder „klimaneutral“ (EU-Richtlinie 2024/825 gegen Grünfärberei). Stattdessen: „finanziert die Pflege von N Straßenbäumen, Nachweis je Baum auf der Blockchain“. Die Blockchain belegt Geldfluss, Baum-Nummer und Zeit, nicht, wie es dem Baum geht.
**Weitere Wortwahl (aus deinen eigenen Tests):** Pflanzjahr statt Alter („has stood here since 2018“). Keine Aussage über Gesundheit oder Durst, der Kataster hat keine solchen Daten. Zuständig sind die MA 28 für Straßenbäume und die MA 42 für Parks; nie eine Weiterleitung an die Stadt versprechen. „Data protection impact assessment before any pilot“ statt „GDPR-compliant“. Zahl der Bäume nur so: „about 234,000 entries in the city's tree register (WFS query, 18 Dec 2026), incl. park trees“. Nutzt ihr Texte aus deiner Bot-Recherche, steht unter „Built with Grok Build“: „Business research drafts by AI agents, reviewed by the team“.

---

## Deine Blöcke

### 12:30–12:50 · Einrichtung (20 min)
- **Ziel:** `docs/setup.md` „Für alle“ und „C Bühne“; Seite auf http://localhost:5500.
- **Auftrag:**
```
Ich bin Rolle C, wir sind 4 Personen. Lies AGENTS.md, docs/vertrag.md, web/sample.json und web/talk.html und fass mir in drei Sätzen zusammen, was ich baue. Starte dann im Ordner web einen Webserver: python -m http.server 5500. Sag mir die Adresse.
```
- **Geklappt, wenn:** die Adresse zeigt „Call a Tree“ („No data“ ist noch normal).
- **Melden:** `fertig: Einrichtung C`. **Plan B:** kein Python → Grok Build einen „kleinen lokalen Webserver für den Ordner web“ starten lassen.
- **Warten:** auf die Repo-Einladung → Wecker stellen, Pitch lesen. **Zwei Agenten?** Nein.

### 12:50–13:15 · Gerüst und Steckbrief (25 min, darin die Abstimmung um 13:00)
- **Ziel:** Steckbrief und Quellenangabe aus `sample.json`, Stil wie `talk.html`, hell und dunkel.
- **Auftrag** (abschicken, dann Abstimmung leiten):
```
Ändere nur web/index.html, web/style.css (neu), web/app.js (neu) und web/prompts.md. Kein Framework, kein npm, keine Build-Tools. Seitensprache Englisch.
1. index.html = Aufbau, style.css = Aussehen, app.js = Daten und Logik.
2. app.js oben, eine Zeile: const DATA_URL = new URLSearchParams(location.search).get("data") || (location.port === "5500" ? "sample.json" : "/api/state"); Laden mit fetch(DATA_URL, {cache: "no-store"}). Feldnamen genau wie in docs/vertrag.md.
3. Steckbrief für current_tree: groß ein englischer Name (Tabelle Gattung → englischer Name für die 30 häufigsten Wiener Straßenbaum-Gattungen; Gattung = erstes Wort von species; unbekannt → lateinisch), darunter der deutsche Name aus der Klammer, klein der lateinische. Dann Planted, Age, Height, Trunk circumference (cm), Street, District, Distance (m from the address). demo true → "■ Demo tree".
4. Fußzeile: "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)" und "Map: © OpenStreetMap contributors".
5. style.css: übernimm aus dem style-Block von web/talk.html die Farb-Variablen (mit prefers-color-scheme dark), die Systemschrift und .card, .row, button, button.primary. Viel Weißraum, mind. 16 px, Kontrast WCAG AA, am Handy eine Spalte. Zustände immer mit Symbol und Wort (■ ▶ ?), nie nur Farbe.
6. Daten immer mit textContent einsetzen, nie mit innerHTML.
Prüfe im Browser. Trag diesen Auftrag als eine Zeile in web/prompts.md ein.
```
- **Geklappt, wenn:** „Ash“, „Säulenblumenesche“, 2018, 105 m; dunkel gut lesbar.
- **Melden:** „Sichere und teile meinen Stand“, `gepusht: web Gerüst`. **Plan B:** nur Punkte 2–4, Design später.
- **Warten:** keins (du leitest die Abstimmung). **Zwei Agenten?** Nein.

### 13:15–13:45 · Karte, Urkunden, Sprech-Seite (30 min)
- **Auftrag Agent 1, Karte:**
```
Ändere nur web/index.html, web/app.js, web/style.css. Karte mit Leaflet 1.9.4 über CDN (unpkg, Version fest im Link), Kacheln https://tile.openstreetmap.org/{z}/{x}/{y}.png mit Attribution "© OpenStreetMap contributors" (Link openstreetmap.org/copyright). Marker auf current_tree.lat/lon, Zoom 17, Popup mit englischem Namen. Karte nur einmal anlegen; neue tree_id → Marker verschieben, sanft hinfliegen (bei prefers-reduced-motion ohne Animation). Lädt Leaflet nicht: Link "Open in OpenStreetMap", der Rest läuft weiter.
```
- **Danach Agent 1, Urkunden:**
```
Ändere nur web/index.html, web/app.js, web/style.css. Alle adoptions als Urkunden, neueste oben: "Certificate #<certificate_id>", sponsor, bei company zusätzlich "for <company>", "€<amount> · testnet play money", Baum (englischer Name + street), time. tx_url beginnt mit https:// → "✓ On Avalanche Fuji testnet" + Link "View transaction ↗" (neuer Tab, rel="noopener"); tx_url null → "⏳ Pending". Leer: "No adoptions yet – ask the tree." Prüfe: Anna mit Link, Ben pending, Maria for Acme GmbH.
```
- **Auftrag Agent 2, Sprech-Seite** (erst wenn `style.css` steht):
```
Ändere nur web/talk.html, nur das Aussehen. Binde style.css ein und lösche aus dem style-Block nur, was style.css gleich enthält. Kopfzeile "Call a Tree" wie index.html; Quellenangabe und Link zur Karte bleiben. Knöpfe mind. 44 px hoch. Ändere NICHTS am script-Teil: fetch('/api/token'), livekit-client, setStatus und die IDs status, preview, start, flip, stop, audio bleiben gleich. Zeig mir vor dem Speichern die geänderten Zeilen.
```
- **Geklappt, wenn:** Marker in der Argentinierstraße; drei Urkunden richtig; `talk.html` zeigt „■ Not connected“ im neuen Stil (verbinden geht ohne Nils' Server noch nicht).
- **Melden:** teilen, `gepusht: Karte, Urkunden, talk.html Stil`. **Plan B:** Karte grau → weiter mit Urkunden, Karte um 14:30. `talk.html` hakt → „Stell web/talk.html auf den letzten geteilten Stand zurück“.
- **Warten:** Agent 2 auf `style.css` → Pitch lesen. **Zwei Agenten?** Ja: Agent 1 `index.html`, `app.js`, `style.css`; Agent 2 nur `talk.html`.

### 13:45–14:00 · Neuladen alle 2 Sekunden (15 min)
- **Auftrag:**
```
Ändere nur web/app.js und web/style.css. Lade DATA_URL alle 2 Sekunden neu, zeichne nur bei geänderten Daten neu (JSON-Text vergleichen). Neue Urkunde 3 s sanft hervorheben (prefers-reduced-motion: ohne Bewegung). Laden scheitert: letzte Daten behalten, "? Reconnecting…" zeigen. Klein: "▶ Live · updated hh:mm:ss". Test: in sample.json bei Ben tx_url auf "https://testnet.snowtrace.io/tx/0x1" setzen – nach 2 s ✓ ohne Neuladen. Danach sample.json zurücksetzen.
```
- **Geklappt, wenn:** Test klappt; Test-Server stoppen (Strg+C) → „Reconnecting…“.
- **Melden:** teilen, an Nils: `fertig: Seite v1 – bitte neuesten Stand holen, http://127.0.0.1:8000 öffnen`. **Plan B:** Flackern → alle 5 s.
- **Warten:** keins. **Zwei Agenten?** Nein.

### 14:00–14:30 · Durchstich, Bühnenansicht (30 min)
- **Schritt 1 (5 min):** Bei Nils http://127.0.0.1:8000 öffnen, jemand nennt dem Baum eine Adresse → Baum wechselt in 2 s (`DATA_URL` nimmt von selbst `/api/state`).
- **Auftrag:**
```
Ändere nur web/index.html, web/app.js und web/style.css. Bühnenansicht mit ?stage=1 für den Beamer, lesbar aus 10 m: links große Karte (mind. 60 % Höhe), rechts englischer Baumname sehr groß, Alter, Pflanzjahr, Höhe, Straße, darunter die neueste Urkunde groß (✓ mit kurzem Hash 0x12ab…9f3c als Link, oder ⏳ Pending). Keine Listen, keine Knöpfe, Quellenangabe bleibt. Mind. 28 px, hoher Kontrast. Prüfe mit ?stage=1 im Vollbild (F11).
```
- **Geklappt, wenn:** aus 5 m lesbar, ohne Scrollen. **Melden:** `gepusht: Bühnenansicht`. **Plan B:** normale Seite mit Strg+Plus.
- **Warten:** solange Grok baut, Ersatz-Laptop vorbereiten: im Hauptordner `python -m venv .venv` (Mac: `python3`), aktivieren (Windows: `.venv\Scripts\activate`, Mac: `source .venv/bin/activate`; `docs/setup.md` Teil A gilt nur für Nils' Ubuntu), `pip install -r requirements.txt`. Noch keine `.env`. Meldet Windows „Anwendungssteuerungsrichtlinie“: sofort an Nils, nichts ausschalten. **Zwei Agenten?** Nein.

### 14:30–15:00 · Knopf, Impact proof (Soll), README v1 (30 min)
- **Auftrag Agent 1, Knopf:**
```
Ändere nur web/index.html und web/style.css. Oben ein Knopf "🎙 Talk to the tree": Link auf talk.html, gleicher Tab, Stil button.primary, in ?stage=1 ausgeblendet. Kein LiveKit-Code auf index.html.
```
- **Danach Agent 1, Impact proof** (nur wenn Karte und Urkunden laufen):
```
Ändere nur web/index.html, web/app.js, web/style.css. Abschnitt "Impact proof": gruppiere adoptions mit gesetztem company nach Firma. Je Firma: Name, "Funds the care of N street trees in Vienna" (N = verschiedene tree_id), "€<Summe> · testnet play money", Bäume (englischer Name, street) mit "✓ View transaction ↗" oder "⏳ Pending", klein: "The blockchain proves payment, tree number and time – not how the tree is doing." Nie "carbon", "CO2", "offset", "climate neutral". Jeder Firmen-Baum bekommt einen eigenen Marker mit Beschriftung an lat/lon der Urkunde (Felder lat und lon, siehe docs/vertrag.md); lat oder lon null → kein Marker. Keine Firma → Abschnitt aus. Prüfe: Acme GmbH, 1 tree, €50, Marker an der Südportalstraße.
```
- **Kann, nur wenn um 14:50 Knopf und Impact proof laufen – Agent 1, Kasten „What the agent did“** (deine Idee; zeigt der Jury beim Kriterium „Agent capability“, was der Agent selbst entschieden hat):
```
Ändere nur web/index.html, web/app.js, web/style.css. Kasten "What the agent did" unter dem Steckbrief, nur aus /api/state, keine Server-Änderung:
1. "Heard: <current_tree.address>" (nur wenn address gesetzt)
2. demo false: "Looked up the City of Vienna tree register → <englischer Name>, <distance_m gerundet> m away on <street>"; demo true: "Register slow or no match → the demo tree answers"
3. je Urkunde, neueste zuerst, höchstens 3: "Adoption by <sponsor> → certificate #<certificate_id> → " und "✓ sent to Avalanche Fuji ↗" (Link tx_url) oder "⏳ sending…" (tx_url null)
Nur Text aus diesen Feldern. In ?stage=1 groß und gut lesbar. Zustand immer mit Wort und Symbol, nie nur Farbe.
```
- **Auftrag Agent 2, README:**
```
Ändere nur README.md, Englisch. Behalte Titel, Einleitung, "How it works". Bau es nach dem Gerüst um, das ich gleich einfüge. "Works now" nur, was ich als gelaufen nenne, Rest unter "Planned". Keine Schlüssel.
```
- **Geklappt, wenn:** Am Handy führt der `BAUM-LINK:` von Nils zu „▶ The tree is listening“; Impact proof zeigt Acme GmbH.
- **Melden:** `gepusht: Talk-Knopf, Impact proof, README v1`.
- **Plan B:** kein BAUM-LINK → Knopf trotzdem (Link ist relativ). „■ Could not connect“ → Text wörtlich an Nils. Impact proof um 15:00 nicht fertig → streichen.
- **Warten:** auf die erste echte Urkunde (Edgar, Nils) → Pitch prüfen. **Zwei Agenten?** Ja: Agent 1 `web/`, Agent 2 nur `README.md`.

### 15:00–15:30 · Pitch, Video-Skript, Tonprobe (30 min)
- **Auftrag:** keiner an Grok. Pitch und Video-Skript unten nach `docs/pitch.md` kopieren, [Klammern] füllen, mit dem Bühnenskript von Lukas abgleichen (gleiche Adresse, gleicher Patenschafts-Satz). **15:25:** 10 Sekunden filmen, während der Baum spricht, mit Kopfhörer anhören.
- **Geklappt, wenn:** Pitch laut ≤ 3:00; Baumstimme klar hörbar. **Melden:** `gepusht: Pitch v1`.
- **Plan B:** zu leise → ruhige Ecke, Handy 50 cm vor dem Lautsprecher.
- **Warten:** auf Lukas' Bühnenskript → Video-Skript üben. **Zwei Agenten?** Nein.

### 15:30–16:00 · Kern-Check und Rohvideo (30 min)
- **Du machst:** Stoppuhr je Durchlauf, Zettel: Baum richtig? Karte gewechselt? Kamera-Reaktion? Urkunde mit Link oder Pending? Dann Rohvideo nach Skript (Lukas spricht, Nils bedient, du filmst).
- **Geklappt, wenn:** drei von drei Durchläufen ganz durch (nur dann baut Nils ein Kann); Rohvideo vom besten Lauf gespeichert. **Melden:** Ergebnis als eine Zeile; Rohvideo an Edgar.
- **Plan B:** Seitenfehler → F12, rote Zeile an Grok: „Erkläre die Ursache in zwei Sätzen, dann behebe sie.“ **Warten:** keins. **Zwei Agenten?** Nein.

### 16:00–16:30 · Feature-Stopp, Ersatz-Laptop, README final (30 min)
- **Auftrag:**
```
Prüfe nur web/, README.md und docs/pitch.md auf Schlüssel, Tokens, Wallet-Schlüssel, private Mail-Adressen, Telefonnummern und die Wörter "carbon", "CO2", "offset", "climate neutral". Zeig nur Datei und Zeile, nie einen Wert. Lies .env nicht.
```
- **Ersatz-Laptop (10 min):** Nils gibt dir die `.env` persönlich (USB-Stick, nie im Chat) und stoppt seinen Agenten. Im Repo-Ordner mit aktivierter `.venv` zwei Terminals: 1) `python -m uvicorn backend.main:app --port 8000`, 2) `python backend/agent.py dev` (Mac: `python3`). Dann http://localhost:8000/talk.html, Lukas spricht das Bühnenskript einmal (zählt als seine Probe 1). Danach beide Terminals mit `Strg+C` stoppen und Nils Bescheid sagen. Dann „Works now“ im README an den Kern-Check anpassen.
- **Geklappt, wenn:** Prüfung leer; Baum antwortet auf dem Ersatz-Laptop. **Melden:** `fertig: Geheimnis-Prüfung grün`, `fertig: Ersatz-Laptop läuft`.
- **Plan B:** Ersatz-Laptop nach 10 min nicht bereit → abbrechen, Video ist der Ersatz. **Warten:** auf die `.env` → README. **Zwei Agenten?** Nein.

### 16:30–17:00 · Finales Video (30 min)
- **Ablauf:** zwei Versuche bis 16:45, den besseren auf YouTube hochladen, Sichtbarkeit „Nicht gelistet“, Link im privaten Fenster testen. Datei auch auf den Demo-Laptop kopieren (Bühnen-Ersatz ohne WLAN).
- **Geklappt, wenn:** Link spielt ohne Anmeldung. **Melden:** `fertig: Video <Link>` an Edgar.
- **Plan B:** Upload hängt → 1080p, Handy-Hotspot; bis 16:55 nichts → Rohvideo hochladen.
- **Warten:** Upload läuft → Abgabe-Entwürfe mit Edgar durchgehen. **Zwei Agenten?** Nein.

### 17:00–17:30 · Repo prüfen, Abgabe gegenlesen (30 min)
- **Du machst:** Nach Nils' Umschalten Repo im privaten Fenster öffnen: README da, keine `.env`. Bei Edgar jede Antwort gegen die Zeichengrenze, jeden Link anklicken.
- **Geklappt, wenn:** Edgar meldet `fertig: Abgabe` mit Bildschirmfoto. **Plan B:** Repo privat → Nils holen; Formular hakt → zu zweit an einem Laptop. **Zwei Agenten?** Nein.

### 17:30–18:00 · Puffer, Probe Live-Runde
Pitch zweimal mit Stoppuhr, einmal mit abgebrochener Demo (Video starten). Bühne: Demo-Laptop zeigt `index.html?stage=1` am Beamer, Lukas spricht über `talk.html` am Handy oder zweiten Laptop.

---

## Texte

### Pitch, 3 Minuten (Englisch) – Dean spricht, Lukas redet mit dem Baum, Nils bedient ⚠️ (16:00 bestätigen)

**[0:00 Dean]** Vienna has over 230,000 city trees. Every one is in an open city register: species, age, size. Nobody ever talks to them. Today, they talk back.

**[0:15 Dean]** Hot, dry summers are hard on city trees, and young ones suffer first. The city needs people who water, report damage and donate. Melbourne once gave its trees email addresses, and people sent them over 3,200 emails. Personality makes people care. So we gave Vienna's trees a voice and eyes.

**[0:35 Dean]** Call a Tree is a voice-and-vision agent. You say where you are, the real tree next to you answers, it sees what your camera shows, and you can adopt it, as a person or for your company. Let's try. Please name any street in Vienna, with a house number.

**[0:50 Live]** Lukas: "Hi tree, I'm at the Vienna University of Economics." The tree answers with real data, the map jumps. Lukas shows a leaf: "Is this one of yours?" Then: "I'd like to adopt you. I'm [name], ten euros." [If company adoption works: "…for my company, [company], fifty euros."] The certificate appears; Nils opens the transaction link.
*(Fallback: Argentinierstraße 20. Stuck over 20 s → Dean: "Percept-1 is in beta – here is the same flow recorded an hour ago." Start the video.)*

**[2:05 Dean]** Why an agent? No buttons, no forms. From one spoken sentence it decides alone: when it has a real address, which tree it is, what personality fits, what it sees, and whether an adoption is valid. It confirms before it calls the blockchain tool, and if the chain is slow, it says so.

**[2:25 Dean]** Why blockchain? Companies fund, citizens care, the chain proves it. A company that funds the care of twenty street trees gets a public proof per tree: payment, tree number, time.

**[2:40 Dean]** Honest limits: English only today. Testnet play money. The chain proves the money, not that the tree thrives. The camera is the model's impression, not a diagnosis. We are not an official city service. Call a Tree – Vienna's trees can talk now.

### Video-Skript, 2 Minuten (Englisch) – Handy quer; Lukas mit `talk.html`, Laptop mit `?stage=1`

| Zeit | Bild | Ton |
|---|---|---|
| 0:00–0:05 | Lukas mit Handy vor dem Laptop | Lukas: "This is Call a Tree. Let's talk to a real tree in Vienna." |
| 0:05–0:30 | Gespräch, Schwenk auf die Karte | Lukas: "Hi! I'm at the Vienna University of Economics." (wie Bühnenskript S; führt zum Ginkgo an der Südportalstraße, passend zum Blatt) Baum antwortet, Marker springt. |
| 0:30–0:50 | Blatt vor die Kamera | Lukas: "Is this one of your leaves?" Baum reagiert. |
| 0:50–1:20 | Urkunde, dann Snowtrace | Lukas: "I'd like to adopt you. I'm Lukas, ten euros." – "Yes." Nils öffnet den Link. |
| 1:20–1:45 | Bühnenansicht, Impact proof | Dean: "Percept-1 by Mazed hears, speaks and sees through LiveKit. It calls two tools: find_tree searches Vienna's open register of over 230,000 trees, adopt writes the sponsorship to the Avalanche Fuji testnet. Companies fund, citizens care, the chain proves it." |
| 1:45–2:00 | Team | Dean: "Limits: English only, testnet play money. Built in six hours with Grok Build and Claude Code. Call a Tree." |

**Aufnahme-Tipps:** Das Handy filmt Laptop und Lukas zusammen, das ist am sichersten. `Win+Alt+R` nimmt nur ein Fenster auf, oft ohne Mikrofon ⚠️ (`Win+Alt+M` schaltet es um). Am Mac nimmt `Cmd+Umschalt+5` keinen Laptop-Ton auf ⚠️. OBS nur, wenn schon installiert. Urkunde „Pending“ → so lassen und sagen.

### README-Gerüst (Agent 2 um 14:30, final 16:00)
```
# Call a Tree
(keep title, tagline, intro)
## Works now
- [only what ran in the 15:30 core check]
## Planned
- [e.g. damage reports via camera, location from the phone, NFT certificate, watering reminders]
## Business model
Companies fund, citizens care, the chain proves it: a company funds the care of N street trees and gets a public proof per tree (payment, tree number, time). Target: Vienna companies with local engagement. Honest status: nobody pays yet; next step is a small pilot with one company or one district.
## How it works
(keep; add: map page with certificates and impact proof, polls /api/state every 2 s; talk page = browser camera + mic via LiveKit)
## Limits
English only. Testnet play money. The chain proves payment, tree number and time, not the tree's health. Camera = model's impression, not a diagnosis. Percept-1 is beta. Not an official City of Vienna service.
## Built with Grok Build
AGENTS.md (shared rules), docs/vertrag.md (data contract), */prompts.md (best prompts per role).
## Team
Nils – tech · Lukas – voice · Dean – web & stage · Edgar – crypto & submission (add GitHub handles)
## Data credit
Data: City of Vienna – data.wien.gv.at (CC BY 4.0). Map tiles and address search: © OpenStreetMap contributors. Map library: Leaflet.
```

### Entwürfe für die Abgabe (für Edgar; Zeichen mit Leerzeichen gezählt)

1. **Project name** (45/60): `Call a Tree – Vienna's street trees talk back`
2. **One sentence** (130/140): `Say where you are in Vienna: the real street tree next to you talks, sees your camera and can be adopted on the Avalanche testnet.`
3. **Track:** Empfehlung **Web3 & beyond** ⚠️. Warum: Auffang-Track, passt zu einem Stadt-Projekt; die Patenschaft läuft echt auf Avalanche, „the chain proves it“ begründet die Blockchain, Brücke zur Crypto-Challenge. Verworfen: „Life sciences & biology“ (Juroren erwarten dort eher Gesundheit), „Business workflows“, „Chemistry & engineering“. Klappt um 16:00 keine Transaktion → „Life sciences“. Zeigt das Formular die Challenges aus der Mail → „Build something that can see and talk“.
4. **Team:** `Nils – @[github]`, `Lukas – @[github]`, `Dean – @[github]`, `Edgar – @[github]`
5. **What does it do, and how does it work?** (933/1.000; ohne Impact proof „and an impact proof per company“ streichen):
```
Call a Tree lets anyone talk to a real street tree in Vienna. You open the talk page and say where you are, e.g. "I'm at Argentinierstraße 20". A voice-and-vision agent (Percept-1 by Mazed, running in LiveKit) calls our find_tree tool: it geocodes the address (OpenStreetMap Nominatim) and returns the nearest real tree from Vienna's open tree register (over 230,000 trees). The agent then speaks as that tree, with a personality built from its real species, age and size, and reacts to what your camera shows, like a leaf or bark. If you want to adopt the tree, it asks for your name (and company, if any) and an amount, confirms, and calls the adopt tool, which writes the sponsorship to the Avalanche Fuji testnet. A live web page shows the tree on a map, each certificate with its public transaction link (or "pending") and an impact proof per company. Companies fund, citizens care, the chain proves it. Testnet play money only.
```
6. **Video:** `[YouTube-Link, nicht gelistet]`
7. **Vermutlich „AI models used“ ⚠️** (267): `Percept-1 (Mazed) for the tree's voice and vision; Grok Build with its default model for the web page, the tree's personality and the blockchain part; Claude Code for the server and the voice agent; [Claude / ChatGPT for planning and text drafts – keep only if used].` (Seit 13:30 baut Claude Code Nils' Teil, darum nicht „all code“; ⚠️ Zeichengrenze im Formular prüfen.)

**KI-Zusatzfragen** (Wortlaut erst im Formular ⚠️):
- *Agent alone, trigger to result* (376): `Trigger: a visitor says where they are. Then the agent works alone: it calls find_tree, becomes the nearest real tree, talks about its real data, reacts to the camera and, if asked, runs the adoption: name and amount, confirmation, adopt call, Fuji transaction, result. The web page updates itself from /api/state. No human acts between the first sentence and the certificate.`
- *Decisions without humans* (371): `When an address is clear enough to search or needs a follow-up question; how to present the tree (personality from age and species, honest note for a demo tree); what it sees in the camera and whether a leaf fits; whether an adoption is valid (name, optional company, 1–50 €, explicit yes) before calling adopt; and to report "pending" honestly when the chain step fails.`
- *What it works with* (361): `Percept-1 (Mazed), real-time voice and vision, in LiveKit Agents. Tools on our FastAPI server: find_tree (Nominatim + Vienna's open tree register, data.wien.gv.at) and adopt (web3.py, Avalanche Fuji, note in the transaction data). Web pages: Leaflet map with certificates; talk page with browser camera and mic. Every external call has a timeout and a fallback.`
- *How the team used Grok Build* (497): `We are four students with little or no coding experience. Claude Code built the server and the voice agent (role A); the web page, the tree's personality and the blockchain part were built in Grok Build. AGENTS.md gives every agent the same rules: one folder per role, a data contract (docs/vertrag.md + web/sample.json), two fixed git sentences, keys only in .env. Each of us ran one or two Grok Build agents in our own folder. Best prompts per role: backend/, agent/, web/ and crypto/prompts.md.`

Vor dem Absenden: Was um 16:00 nicht lief, kommt raus. „Four students without coding experience“ ⚠️ mit dem Team prüfen.

---

## Kurz-Abstimmungen leiten (13:00 · 14:00 · 15:00 · 16:00 · 17:00)

Im Stehen, Stoppuhr 5 Minuten, je Person eine Minute, drei Fragen:
1. Was läuft seit der letzten Runde? Zeigen, nicht erzählen.
2. Was ist bis zur nächsten Runde fertig?
3. Was blockiert dich, wen brauchst du?

Letzte Minute: Frage der Runde. Ergebnis als eine Zeile in den Gruppenchat.

| Zeit | Frage der Runde |
|---|---|
| 13:00 | Nils: Spricht Percept-1? (Sonst 13:20 Plan B Skript.) Wer holt wann Essen? |
| 14:00 | Durchstich ja/nein? Wenn nein: kleinster Weg bis 14:30. Edgar: Krypto bei Nils drin? |
| 15:00 | Echter Link? Firmen-Patenschaft im Agenten? Lukas: Bühnenskript da? Track vorläufig? |
| 16:00 | Feature-Stopp. Was steht in „Works now“? Geheimnis-Prüfung grün? Wer spricht im Pitch? Wo läuft `talk.html` auf der Bühne, und wie hört der Saal den Baum? |
| 17:00 | Repo öffentlich? Video ohne Login abspielbar? Wer liest welche Antwort gegen? |

---

## Notfallkarten

1. **Seite leer:** F12 → „Konsole“ → rote Zeile an Grok (Ursache in zwei Sätzen, dann beheben). Sofort: `?data=sample.json` an die Adresse hängen.
2. **Karte grau:** Steckbrief genügt; neu laden, Handy-Hotspot, sonst Link „Open in OpenStreetMap“.
3. **Alter Baum bei Nils:** Port 8000? Neuester Stand geholt? `Strg+F5`.
4. **`talk.html` verbindet nicht:** nicht selbst reparieren (Logik von Nils), Status-Text an Nils. Kamera nur über https (Tunnel) oder localhost.
5. **Push scheitert:** „Hol den neuesten Stand“, Konfliktregel aus AGENTS.md; nach 10 Minuten Nils holen.
6. **Demo hängt auf der Bühne > 20 s:** Satz aus dem Pitch, Video vom Demo-Laptop starten.
7. **Aufnahme ohne Ton:** Handy filmt den Bildschirm.
8. **Demo-Laptop fällt aus:** Ersatz-Laptop (geprobt 16:00).
9. **Jury: „Is this carbon offsetting?“** – „No. It funds the care of specific street trees. The chain proves payment, tree number and time, nothing more.“
10. **Jury: „Who pays?“** – „Nobody yet, honestly. Our hypothesis: companies fund the care of street trees as visible, checkable local engagement, and districts with tree sponsorship programmes pay for the service. Next step: a small pilot with one company or one district.“ Keine Kosten-Zahlen aus der Bot-Recherche: die gelten für ein Mazed-Telefon, nicht für unseren Aufbau ⚠️.
11. **Percept-1 spricht nicht (Nils meldet Plan B):** Vorlesen im Browser, deine Idee. Auftrag: „Ändere nur web/index.html und web/app.js: Mit ?speak=1 erscheint ein Knopf ‚🔊 Enable voice‘ (einmal klicken, sonst blockiert der Browser den Ton). Danach liest die Seite bei jedem neuen current_tree.tree_id mit speechSynthesis (lang en-GB) vor: ‚Hello, I'm a <englischer Name>, I've stood on <street> since <planted>.‘ Nur Felder aus /api/state.“ Im Pitch: „We simulate the conversation here.“
12. **Percept-1 meldet ‚limit is 5 concurrent sessions‘** (Schlüssel erlaubt 5 Gespräche gleichzeitig ✅): alle anderen drücken „End“ und schließen `talk.html`, 30 s warten, neu starten.

## Streichliste (in dieser Reihenfolge)

1. Hervorhebung neuer Urkunden
2. Impact proof (fällt vor Urkunden und Karte weg)
3. Aussehen von `talk.html` (bleibt wie von Nils gebaut)
4. Knopf „Talk to the tree“ (Lukas öffnet den BAUM-LINK direkt)
5. Bühnenansicht → normale Seite mit Strg+Plus
6. Englische Baumnamen → lateinisch + deutsch
7. Karte → Steckbrief + Link „Open in OpenStreetMap“
8. Finales Video → Rohvideo hochladen

Nie streichen: Quellenangabe, Urkunde mit „Pending“, ehrliches „Works now“, ein Video, Abgabe bis 17:30. Faustregel: 15 Minuten hinter dem Plan → nächsten Punkt streichen und in der Abstimmung sagen.

## Annahmen

- ✅ Feldnamen, `/api/state`, optionales `company`, Server liefert `web/` aus (`docs/vertrag.md`, `backend/main.py`, `web/sample.json` mit Acme GmbH).
- ✅ `talk.html` im Repo: Farb-Variablen, Status ■ ▶ ?, IDs `status`, `preview`, `start`, `flip`, `stop`, `audio`.
- ✅ Über 230.000 Bäume im Kataster; Melbourne über 3.200 Mails; EU-Richtlinie 2024/825 gilt seit 27.09.2026 (laut Brief).
- ⚠️ CSRD-Pflicht nach „Omnibus I“ nur für sehr große Firmen (über 1.000 Beschäftigte und über 450 Mio. € Umsatz) – darum nicht im Pitch; Zielgruppe auch Wiener Firmen mit lokalem Engagement.
- ✅ Urkunden haben `lat` und `lon` (Vertrag 12:50, Commit ea0dfc5); `null`, wenn der Baum beim Adoptieren nicht der aktuelle war.
- ⚠️ „230,000 city trees“: Der Kataster zählt über 230.000 Bäume, aber nicht alle sind Straßenbäume (auch Park- und Anlagenbäume) – darum nicht „street trees“ sagen.
- ⚠️ Leaflet und OSM-Kacheln im Event-WLAN erreichbar; englische Namen nur je Gattung („Ash“).
- ⚠️ Aufnahme-Kürzel je Gerät verschieden → Tonprobe 15:25.
- ⚠️ Track-Empfehlung; 7. Frage; Wortlaut der KI-Zusatzfragen; Rollen im Pitch.
- ⚠️ Ersatz-Laptop: Auf Nils' Laptop blockierte eine Windows-Sicherheitsregel Python-Teile; bei Dean möglich → dann Video als Ersatz.
- ❓ Hat Dean ein YouTube-Konto? GitHub-Namen aller vier. Zeigt das Formular Tracks oder Challenges?

---

## Anhang: Wenn ihr nur 3 seid

- C übernimmt zusätzlich `docs/abgabe.md` und das Formular (17:00–17:30); A und B lesen gegen.
- 16:00–16:30: Entwürfe nach `docs/abgabe.md`; README final schon um 15:00.
- Streichliste Punkte 2–4 fallen von Anfang an weg. Krypto macht B (Frage um 14:00 an B).
