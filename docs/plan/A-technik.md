# Dein Tag als A (Technik, Nils)

Stand: 18.12.2026, 13:00 · Bauplan Baumtelefon („Call a Tree“) · 4 Personen: A Nils · B Stimme Lukas · C Bühne Dean · D Krypto und Abgabe Edgar

## Anweisung an deine KI

Kopiere diese Datei ganz in deine KI (Grok-Build-Chat oder Claude). Der Absatz richtet sich an die KI:

> Du bist mein Coach für den Hackathon. Ich bin Nils, Rolle A (Technik), wir sind 4 Personen. Ich baue mit Grok Build im Repo `call-a-tree` (auf meinem Laptop `C:\dev\projekte\call-a-tree`; das Startpaket hat Claude Code gebaut). Führe mich Schritt für Schritt durch diesen Plan: Zeig immer nur den nächsten Block. Gib mir den fertigen Auftrag für Grok Build zum Kopieren. Warte auf mein „geklappt“ oder meine Fehlermeldung. Bei Fehlern erst die Ursache in 2 Sätzen, dann die Lösung. Frag mich nach der Uhrzeit. Bin ich hinter dem Plan, sag es und sag, was ich laut Streichliste weglasse. Halte dich an `AGENTS.md` und `docs/vertrag.md`. Nie Schlüssel erfragen oder ausgeben, `.env` nie vorlesen. Antworte kurz: oben die eine nächste Handlung, darunter höchstens drei Sätze Warum. Bist du selbst Grok Build in diesem Repo, frag vor jedem Auftrag, ob du ihn gleich selbst ausführen sollst.

## Kurzfassung

Du machst den Baum lebendig: Server, Percept-1-Agent, Baumdaten, Tunnel und Demo-Laptop. Bis 13:20 spricht der Baum, um 14:00 steht der Durchstich, um 15:30 läuft der ganze Ablauf dreimal hintereinander. Ab 16:00 baust du nichts Neues mehr, sondern prüfst auf Geheimnisse, probst den Ersatz-Laptop und bedienst das Video.

| Werkzeug | wofür | Einrichtung | Dauer | Konto |
|---|---|---|---|---|
| Grok Build | bauen (15 % der Note), Git | Repo offen | – | jede Person selbst |
| Ubuntu (WSL) + `~/.venvs/call-a-tree` | Server und Agent laufen dort | fertig und getestet ✅ (Server ALL OK, livekit-agents 1.9.5, web3 8.0.0) | – | – |
| LiveKit Cloud | verbindet Browser, Kamera und Agent | Konto, Projekt, Schlüssel in `.env` | 5 min | Nils (Plan „Build“, gratis, ohne Kreditkarte ✅) |
| Percept-1 (Mazed) | Baum hört, spricht, sieht | Schlüssel aus der Mail in `.env` | 1 min | Veranstalter |
| Agent Console | zweites Testgerät für den Agenten | cloud.livekit.io → Projekt → Agents → Console | – | Nils' Login |
| cloudflared (Linux-Datei) | Tunnel = öffentliche https-Adresse für deinen Laptop | eine Datei laden, kein Installer | 5 min | ohne Konto ✅ |
| Fuji-Faucet | Testgeld (Spielgeld) | Login mit GitHub | 4 min | Nils |
| Test-Wallet | Konto im Testnetz | angelegt ✅, Werte in `.env`, Kontostand noch 0 → Faucet | – | Nils |

**Deine Ordner:** `backend/`, alle Dateien im Hauptordner außer `README.md`, `docs/vertrag.md`, `docs/setup.md`, `docs/plan/`. Nie: `agent/` (Lukas), `web/` und `README.md` (Dean), `crypto/` und `docs/abgabe.md` (Edgar).

## Wo was läuft

Windows blockiert auf deinem Laptop zwei Programmteile: `av` (für Percept-1) und `bitarray` (für web3), Meldung „Anwendungssteuerungsrichtlinie“. **Diese Sicherheitseinstellung nicht ausschalten** (lässt sich nicht rückgängig machen). Darum:
- **Windows:** Grok Build, Git, Browser.
- **Ubuntu (WSL)** (= Linux im Windows): Server, Agent, Prüfbefehl, Tunnel. Ubuntu-Terminal: in Grok Build ein Terminal öffnen, `wsl` tippen, dann `cd /mnt/c/dev/projekte/call-a-tree && source ~/.venvs/call-a-tree/bin/activate`.
  - U1 Server: `python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000`
  - U2 Prüfen: `python backend/check.py`
  - U3 Agent: `python backend/agent.py dev`
  - U4 Tunnel: `~/bin/cloudflared tunnel --url http://localhost:8000`
- Steht in einem Auftrag „in Ubuntu: X“, führt Grok Build aus: `wsl -e bash -lc "cd /mnt/c/dev/projekte/call-a-tree && source ~/.venvs/call-a-tree/bin/activate && X"`.
- Läuft noch ein Server in PowerShell, dort zuerst `Strg+C`. Sonst belegen zwei Server Port 8000.
- Merkt U1 oder U3 eine Code-Änderung nicht (Dateien liegen unter Windows), von Hand neu starten: `Strg+C`, Pfeil hoch, Enter ⚠️.
- Der Server lädt `crypto/adoption.py` nur einmal. Nach jedem neuen Stand von Edgar U1 neu starten.
- Nie `python backend/agent.py console`: geht mit Percept-1 nicht (laut percept.mazed.ai ✅). Getestet wird über `talk.html` oder die Agent Console im Browser.
- Git nur unter Windows, nie in Ubuntu.

## Klick-Anleitung für Nils (12:30–12:45)

**LiveKit (5 min)**
1. https://cloud.livekit.io → „Sign up“ → mit GitHub. Plan „Build“ (gratis, ohne Kreditkarte ✅). Der Agent läuft auf deinem Laptop und verbraucht darum keine Agent-Minuten ✅.
2. Projekt `call-a-tree` anlegen.
3. Settings → Keys → neuen Schlüssel anlegen (Menünamen können abweichen ⚠️). Du siehst URL (`wss://…`), API Key und Secret. Das Secret zeigt LiveKit vielleicht nur einmal ⚠️.
4. Alle drei selbst in `.env` einfügen (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`). Nie über einen KI-Chat.

**Testgeld (5 min, früh wegen Tagesdeckel)**
1. Wallet-Adresse: `0xCef1F8719F2c5636fF6557DABb5D19c31904273D` ✅ (öffentlich). Der Schlüssel steht nur in `.env`.
2. https://build.avax.network/console/primary-network/faucet → Login mit GitHub.
3. Fuji C-Chain wählen, Adresse einfügen, 0,5 AVAX holen. Geht 1× je 24 h; für alle Nutzer zusammen gibt es 40 AVAX am Tag ✅. Darum jetzt.
4. Prüfen: `https://testnet.snowtrace.io/address/<adresse>` zeigt das Guthaben. Eine Überweisung kostet fast nichts ✅.
5. Edgar bekommt den Wallet-Schlüssel persönlich (USB-Stick oder an seinem Laptop eintippen), nie im Chat.

## Deine Blöcke

**Stand 13:35 – Claude Code baut deinen Code-Teil (dein Wunsch 13:30), der Start-Lotse übernimmt Neustarts und Tunnel:**
- ✅ Block 4: `find_tree` versteht englisch klingende Adressen (5/5), zweiter Versuch ohne Hausnummer, Protokollzeile je Werkzeug (a81c20d).
- ✅ Block 6: 18 geprüfte Bühnen-Bäume als Ersatz in `backend/stage_trees.json`, Straßennamen gesäubert (8cc55cf).
- ✅ Plan B: `python backend/simulate.py "Vienna University of Economics"` (8cc55cf).
- ✅ Begrüßung = Lukas' Sätze (728eb09).
- ✅ Block 5: Edgars `crypto/adoption.py` (a0afcb5) in Ubuntu geprüft: Tests ALL OK, Trockenlauf OK, Import im Server OK. **Wallet hat 0 Test-AVAX → Faucet (du).**
- ✅ Ersatz-Seite `web/live.html` (6346583): Karte, Baum, „What the agent did“, Zertifikate; `?stage=1` für den Beamer.
- ⏳ Erster echter Testlauf: nach dem Faucet `python backend/check.py --adopt` (Start-Lotse).
Du: testen und sprechen, Patenschaft per Sprache, Bühne. Die Grok-Build-Aufträge unten sind für diese Blöcke nur noch Nachschlagewerk.

### Block 1 · 12:30–12:50 · Einrichtung (20 min)

1. `.env.example` als `.env` kopieren. LiveKit-Schritte (5 min), dann `MAZED_API_KEY` aus der Mail (1 min), dann Testgeld (5 min).
2. Ubuntu: Pakete liegen in `~/.venvs/call-a-tree` ✅ (getestet). Nur falls etwas fehlt: `pip install -r requirements.txt` (3–5 min).
3. U1 Server starten (1 min), U2 `python backend/check.py` (1 min).
```
Ich bin Rolle A, wir sind 4 Personen. Lies AGENTS.md, docs/vertrag.md und docs/setup.md Abschnitt A.
Öffne oder lies .env NICHT selbst. Führe in Ubuntu genau diesen Befehl aus, er zeigt nur Namen, nie Werte:
grep -E '^[A-Z_]+=.+' .env | cut -d= -f1
Vergleiche mit MAZED_API_KEY, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, FUJI_RPC_URL, FUJI_PRIVATE_KEY
und zeig je Name nur "gesetzt" oder "fehlt". Dann in Ubuntu: python backend/check.py – Ausgabe zeigen.
```
- **Geklappt, wenn:** `ALL OK`, `find_tree` unter 5 s, `demo=False`.
- **Melden:** `fertig: Server läuft` (12:50).
- **Plan B:** `demo=True` → WLAN prüfen, sonst Handy-Hotspot. Ubuntu läuft bis 13:05 nicht → Karte „Ubuntu klappt nicht“.
- **Warten:** Ubuntu ist fertig ✅. Hängt LiveKit (Bestätigungs-Mail) → Faucet und `check.py` vorziehen.
- **Zwei Agenten?** Nein.

### Block 2 · 12:50–13:15 · Percept-1 spricht (25 min)

```
In Ubuntu, eigenes Terminal: python backend/agent.py dev
Warte, bis der Worker registriert ist. Zeig mir die letzten 15 Zeilen mit dem Console-Link.
Bei Fehler: Ursache in 2 Sätzen, dann Lösung nur in backend/agent.py oder requirements.txt.
Laut Percept-1-Doku: kein stt, tts oder vad übergeben, video_input NICHT einschalten, nicht den Modus "console" nutzen.
Doku: https://percept.mazed.ai/#quickstart und https://percept.mazed.ai/#guide-tools
```
Test 1: http://localhost:8000/talk.html → „Start talking“ → Kamera und Mikrofon erlauben → *"I'm at the Vienna State Opera."* (englische Ortsnamen erkennt Percept-1 besser als deutsche Straßennamen)
Test 2: Console-Link aus U3 öffnen ✅ (oder cloud.livekit.io → Projekt → Agents → Console ✅; braucht livekit-agents ≥ 1.5.2 ✅).
- **Geklappt, wenn:** der Baum grüßt, in U1 steht `POST /api/find_tree … 200`, der Baum nennt Art und Pflanzjahr.
- **Melden:** `fertig: Baum spricht`.
- **Plan B (13:20 läuft nichts):**
```
Percept-1 läuft nicht. Schreib backend/simulate.py (Plan B, Code englisch, nur httpx):
1. POST http://127.0.0.1:8000/api/find_tree mit {"address": <Argument, Standard "Argentinierstraße 20, Wien">}
2. Druck feste englische Baum-Sätze aus species, planted und street.
3. 3 s warten, dann POST /api/adopt mit tree_id aus Schritt 1, amount 5, sponsor "Anna". Antwort drucken.
Oben als Kommentar: "Plan B: simulated conversation; tools and data are real."
In Ubuntu testen und Ausgabe zeigen.
```
  Dann `blockiert seit 15 min: Percept-1` posten. Die Seite füllt sich trotzdem. In der Demo offen sagen: *"We simulate the conversation here."*
- **Warten:** Agent startet langsam → cloudflared laden (Block 3, Schritt 1).
- **Zwei Agenten?** Nur bei Plan B: Agent 1 `backend/simulate.py`, Agent 2 sucht weiter in `backend/agent.py`.
- 13:00 Kurz-Abstimmung (Dean leitet, 5 min). Dean oder Edgar bringt dir Essen an den Platz ⚠️.
- Direkt danach (2 min): Edgar den Wallet-Schlüssel persönlich geben (an seinem Laptop in seine `.env` tippen oder USB-Stick), nie im Chat. Er braucht ihn ab 13:20 für den echten Testlauf.

### Block 3 · 13:15–13:30 · Tunnel und BAUM-LINK (15 min)

Kamera geht nur über https oder localhost. Handys und andere Laptops brauchen darum den Tunnel. cloudflared ist nicht installiert ✅. Weg ohne Installer und ohne Windows-Bestätigung: die offizielle Linux-Datei in Ubuntu (Release 2026.12.2 vom 17.12. ✅). `.gitignore` schließt `cloudflared*` schon aus ✅.
1. U4 (2 min):
```
mkdir -p ~/bin && curl -L -o ~/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 && chmod +x ~/bin/cloudflared
~/bin/cloudflared tunnel --url http://localhost:8000
```
2. Nach etwa 10 s steht `https://<zufall>.trycloudflare.com` da. Am Handy über Mobilfunk `<adresse>/talk.html` öffnen, Kamera erlauben, einen Satz sagen.
- **Geklappt, wenn:** der Baum am Handy antwortet.
- **Melden:** `BAUM-LINK: <adresse>/talk.html` und `TUNNEL: <adresse>`. Nur im Gruppenchat, nie öffentlich: Wer den Link hat, verbraucht unser Percept-Guthaben.
- **Regeln:** U4 nie schließen, Laptop am Strom, Deckel offen. Jeder Neustart gibt eine neue Adresse → neu posten.
- **Plan B:** Tunnel hängt → `--protocol http2` anhängen ⚠️. WLAN blockt → Handy-Hotspot (Handy von Dean oder Edgar), Tunnel neu, neuen Link posten. Ohne Tunnel testen die anderen nur an deinem Laptop.
- **Zwei Agenten?** Nein.

### Block 4 · 13:30–14:00 · find_tree per Sprache, Durchstich (30 min)

Agent 1 (`backend/trees.py`):
```
Percept-1 schickt Wiener Adressen oft englisch: "Argentinier Strasse 20", "Argentinierstrasse twenty", "Argentinier street 20".
Baue in backend/trees.py vor geocode eine Funktion normalize_address(address):
strasse/street/str. -> straße, Zahlwörter one bis hundred -> Ziffern.
Leerzeichen nicht pauschal entfernen ("Mariahilfer Straße" ist richtig getrennt, "Argentinierstraße" zusammen):
Straßenteil ohne Leerzeichen und klein mit den Namen in agent/keyterms.txt vergleichen (nur lesen) und bei Treffer deren Schreibweise nehmen.
Findet Nominatim nichts, nach 1 s Pause einmal ohne Hausnummer versuchen (Nominatim: höchstens 1 Anfrage pro Sekunde).
Das Gesamtlimit von 4,5 s (TOTAL_TIMEOUT_S in find_tree) bleibt, nicht erhöhen.
Druck je Aufruf eine Zeile: gehört -> gesucht -> Treffer ja/nein, Sekunden.
Teste 5 Schreibweisen über POST /api/find_tree (street, distance_m, demo zeigen), dann in Ubuntu: python backend/check.py.
```
Agent 2 (`backend/agent.py`):
```
Ergänze in backend/agent.py den Docstring von find_tree (englisch):
"Pass the address in German spelling as used in Vienna, e.g. 'Argentinierstraße 20'. If only a street is named, pass the street."
Logge jeden Werkzeug-Aufruf mit Adresse und Dauer. Ersetze im Dateikopf den Playground-Hinweis durch web/talk.html und die Agent Console.
Ersetze GREETING durch: "Greet the visitor with one of the two greetings from your instructions, word for word."
Sonst nichts ändern. Agent neu starten, Startzeilen zeigen.
```
(Die GREETING-Zeile ist Lukas' Wunsch aus B-stimme.md, Abschnitt P; erst wenn sein `agent v1` mit `## Greeting` geholt ist.)

**13:55:** „Hol den neuesten Stand“ (Deans Seite v1, Lukas' Texte). Die Seite liefert der Server ohne Neustart aus.

**14:00 Durchstich:** Lukas sagt über den BAUM-LINK eine Adresse → der Baum spricht mit echten Daten → Deans Seite (an deinem Server, `DATA_URL = "/api/state"`) zeigt ihn.
- **Geklappt, wenn:** 4 von 5 Schreibweisen treffen und der Durchstich einmal klappt.
- **Melden:** `gepusht: find_tree Sprache`, danach `fertig: Durchstich`.
- **Plan B:** Agent hakt → `simulate.py` füllt die Seite, Dean baut weiter.
- **Warten:** 13:50 `fertig: crypto` von Edgar. Kommt es nicht, Block 6 vor Block 5 ziehen.
- **Zwei Agenten?** Ja, wie oben.

### Block 5 · 14:00–14:30 · adopt mit Krypto verbinden (30 min)

`FUJI_RPC_URL` und `FUJI_PRIVATE_KEY` stehen schon in deiner `.env` (Test-Wallet).
```
Hol den neuesten Stand. Lies .env nicht selbst. In Ubuntu: grep -E '^FUJI_[A-Z_]+=.+' .env | cut -d= -f1
(zeigt nur Namen). Stehen FUJI_RPC_URL und FUJI_PRIVATE_KEY da?
Dann halt an und sag mir: "Starte jetzt U1 neu" (der Server lädt crypto/adoption.py sonst nicht frisch). Warte auf mein ok.
Dann in Ubuntu: python -c "from crypto.adoption import send_adoption; print('import ok')"
Dann in Ubuntu (Server läuft): python backend/check.py --adopt. Zeig die Ausgabe mit dem Link.
Ändere nichts in crypto/. Fehlt dort etwas, schreib mir einen kurzen Text für Edgar.
```
Danach per Sprache: *"I'd like to adopt you. My name is Anna, five euros."* Und einmal als Firma: *"I'm Anna from Acme, we want to adopt you as a company."* (Feld `company` ist schon eingebaut ✅.)
- **Geklappt, wenn:** `"ok": true`, der Link zeigt die Transaktion mit der Notiz unter „Input Data“, die Urkunde steht auf der Seite.
- **Melden:** `fertig: Patenschaft echt`.
- **Plan B:** Fehler → Urkunde kommt als `pending` ohne Link. Text an Edgar, du machst weiter mit Block 6.
- **Warten:** Edgar noch nicht fertig → Block 6 vorziehen.
- **Zwei Agenten?** Nein.

### Block 6 · 14:30–15:00 · Bühnen-Bäume und Zeitlimits (30 min)

Bühnen-Baum bleibt der Ginkgo am Welthandelsplatz 1, Auswahl „großer Baum“ entfällt (D-108). Langsame Daten bremsen nie.
Agent 1 (`backend/trees.py`):
```
Eine Änderung in backend/trees.py, der Vertrag bleibt gleich, die Auswahl (nächster Baum) bleibt gleich.
Ersatz: Das Gesamtlimit von 4,5 s gibt es schon (TOTAL_TIMEOUT_S, asyncio.wait_for in find_tree), nicht ändern.
   Ändere nur den except-Zweig: erst den Baum aus backend/stage_trees.json, wenn die Straße der Adresse dort steht
   (Schlüssel: Straße ohne Hausnummer, klein geschrieben, ß = ss), sonst DEMO_TREE wie bisher.
Teste 3 Adressen über POST /api/find_tree: Sekunden zeigen. Dann in Ubuntu: python backend/check.py.
```
Agent 2 (`backend/make_stage_trees.py`, `backend/stage_trees.json`):
```
Schreib backend/make_stage_trees.py (Code englisch). Es ruft trees.find_tree() für jede Adresse unten auf
und speichert backend/stage_trees.json, Schlüssel = Straße aus der Adresse ohne Hausnummer, klein geschrieben, ß = ss
(genau wie die Suche in trees.py).
Nur Ergebnisse mit demo = false. 1,5 s Pause zwischen Adressen (Nominatim: höchstens 1 Anfrage pro Sekunde).
Adressen: Argentinierstraße 20; Welthandelsplatz 1; Mariahilfer Straße 100; Praterstraße 20; Universitätsring 1;
Landstraßer Hauptstraße 50; Favoritenstraße 50; Neubaugasse 30.
Steht in agent/buehne.md eine Jury-Joker-Liste, nimm deren Straßen dazu. In Ubuntu ausführen, Ergebnis je Straße zeigen.
```
Ist Agent 1 fertig, das Skript noch einmal laufen lassen (1 min), damit die Tabelle die großen Bäume enthält.
- **Geklappt, wenn:** `check.py` grün und unter 5 s; die Tabelle hat mindestens 6 Straßen.
- **Achtung Lukas:** Er testet bis 14:50 die Kamera mit Welthandelsplatz 1 (Ginkgo). U1 erst nach 14:50 neu starten, danach Welthandelsplatz 1 kurz prüfen: Es muss weiter der Ginkgo kommen.
- **Melden:** `gepusht: Bühnen-Bäume`, dazu die Ergebnisse für Universitätsring 1, Rathausplatz 1, Karlsplatz 13 an Lukas (Art, Pflanzjahr; er trägt sie in `agent/buehne.md` ein, B7).
- **Plan B:** Tabelle unfertig → nur der Demo-Baum als Ersatz.
- **Zwei Agenten?** Ja, wie oben.

### Block 7 · 15:00–15:30 · Kamera und Probe des ganzen Ablaufs (30 min)

15:00 Kurz-Abstimmung. Lukas hat 14:20–14:50 die Kamera getestet (B5): Ergebnis abfragen. Klappte es, nur einmal selbst Blatt oder Rinde über `talk.html` gegenprüfen. Reagiert der Baum nicht:
```
Der Baum reagiert nicht auf die Kamera. Laut https://percept.mazed.ai braucht die Kamera KEINE Einstellung im Agenten:
video_input auf der AgentSession NICHT einschalten, kein stt, tts oder vad übergeben.
Prüfe nur: 1) Zeigt talk.html die Kamera-Vorschau (Kamera ist veröffentlicht)? 2) Was steht in U3 zu Video-Track oder Fehlern?
3) Ist livekit-plugins-mazed 0.1.0 installiert? Ursache in 2 Sätzen. Ändere backend/agent.py nur, wenn die Percept-1-Doku es verlangt.
Dann Agent neu starten.
```
Vorher die einfachen Gründe ausschließen: Licht an, Blatt 20 cm vor die Linse, 3 s ruhig halten, Rückkamera aktiv.
Danach einmal der ganze Ablauf: Adresse → Baum spricht → Blatt → Patenschaft → Urkunde mit Link.
- **Geklappt, wenn:** der Baum etwas Passendes zum Bild sagt und der Ablauf einmal durchläuft.
- **Melden:** `fertig: Kamera`.
- **Plan B:** Kamera geht nicht → Video ohne Blatt, Kamera kommt unter „planned“.
- **Warten:** Lukas testet die Patenschaft (B6) und den Jury-Joker (B7) → du testest allein über `talk.html` oder die Agent Console.
- **Zwei Agenten?** Nein.

### Block 8 · 15:30–16:00 · Kern-Check, Rohvideo, dann ein Kann

**Kern-Check:** dreimal hintereinander der ganze Ablauf. Du bedienst, Lukas spricht, Dean filmt sofort das Rohvideo. Nur wenn alle drei klappen, ein Kann. Erst den Vertrag, dann den Code.

**Kann 1 – `report_damage`:**
```
Kann-Funktion report_damage, Vertrag zuerst:
1. docs/vertrag.md ergänzen: Werkzeug report_damage -> POST /api/report_damage,
   bekommt {"tree_id": 313023, "damage": "broken branch", "severity": "low|medium|high"},
   gibt {"ok": true, "report_id": 1}; /api/state bekommt das Feld "reports":
   [{"report_id", "tree_id", "street", "damage", "severity", "time"}]. Änderung zeigen.
2. backend/main.py: Endpunkt und Feld (Liste im Speicher wie adoptions).
3. backend/agent.py: Werkzeug report_damage (englische Beschreibung: nur aufrufen, wenn der Besucher
   einen Schaden zeigt oder beschreibt), in tools=[...] aufnehmen, Zeitlimit 5 s.
4. In Ubuntu: python backend/check.py muss weiter ALL OK zeigen.
```
- **Melden:** erst `VERTRAG: report_damage + Feld reports in /api/state`, nach dem Test `gepusht: report_damage`.

**Kann 2 – Firmen-Paket (nur wenn Kann 1 vor 15:45 fertig ist):** Eine CSR-Managerin (CSR = soziale Verantwortung einer Firma) sagt: *"We want to support 20 trees."* Der Agent wählt selbst die Bäume mit dem größten Bedarf und legt ein Paket an.
```
Kann-Funktion Firmen-Paket, Vertrag zuerst:
1. docs/vertrag.md: Werkzeug adopt_package -> POST /api/adopt_package, bekommt
   {"company": "Acme GmbH", "sponsor": "Anna", "count": 20, "amount_per_tree": 5},
   gibt {"ok": true, "trees": [tree_id, ...], "tx_url": "..."}; dazu GET /api/impact.csv.
2. backend/trees.py: größter Bedarf = junge Bäume (letzte 5 Pflanzjahre), bevorzugt in heißen Bezirken,
   aber nur mit belegter Quelle der Stadt Wien (Link im Code). Höchstens 10 s, sonst Bäume aus stage_trees.json.
3. backend/main.py: je Baum ein Eintrag in adoptions mit company; EIN send_adoption-Aufruf je Paket
   (erster Baum, Summe). /api/impact.csv mit den Feldern einer Urkunde.
4. backend/agent.py: Werkzeug adopt_package, Beschreibung englisch. Nie "CO2 offset", "carbon neutral"
   oder "climate neutral" in Code oder Texten (EU-Richtlinie 2024/825).
5. In Ubuntu: python backend/check.py muss ALL OK zeigen.
```
- **Melden:** `VERTRAG: adopt_package + /api/impact.csv`. Text an Lukas für das Firmen-Gespräch in `agent/instructions.md`.
- **Geklappt, wenn:** ein gesprochener Firmenwunsch Urkunden auf der Seite und Zeilen in der CSV ergibt.
- **Plan B (für beide Kann):** Um 15:55 nicht fertig → nicht teilen, Grok Build die eigenen Änderungen seit dem letzten Commit verwerfen lassen. War `VERTRAG:` schon gepostet: `VERTRAG: <Name> zurückgenommen` posten.
- **Zwei Agenten?** Ja: Agent 1 `docs/vertrag.md`, `backend/main.py`, `backend/trees.py`; Agent 2 `backend/agent.py` (startet nach Schritt 1).

### Block 9 · 16:00–16:30 · Feature-Stopp: Geheimnisse und Ersatz-Laptop

**Geheimnis-Prüfung** (ab jetzt vor jedem Push):
```
Geheimnis-Prüfung. Führe genau diese Befehle in PowerShell (Windows) aus und zeig die vollständige Ausgabe. Lies .env nicht.
git status --short
git ls-files | findstr /I ".env cloudflared adoptions"
git grep -lIE "mzd_|PRIVATE_KEY=.|API_SECRET=.|API_KEY=." $(git rev-list --all) -- . ":(exclude)docs/plan"
Erwartet: die zweite Zeile zeigt nur .env.example, die dritte zeigt nichts.
(docs/plan ist ausgenommen, weil dieser Plan den Suchbefehl selbst enthält; ohne Ausnahme gäbe es Fehlalarm.)
Bei jedem anderen Treffer: STOPP, nichts pushen, mir Commit und Datei nennen (der Befehl zeigt bewusst nur Dateinamen), nie den Wert.
```
**Ersatz-Laptop-Probe mit Dean:** Dean hat `.venv` und `pip install -r requirements.txt` schon 14:00–14:30 vorbereitet (C-Plan). Du gibst ihm deine `.env` persönlich (USB-Stick oder selbst eintippen), nie über den Chat. Dann stoppst du deinen Agenten (U3, `Strg+C`), sonst teilen sich zwei Agenten die Gespräche. Dean startet Server und Agent und spricht unter http://localhost:8000/talk.html. Danach stoppt Dean, du startest U3 neu.
- **Geklappt, wenn:** der Baum auf Deans Laptop antwortet und die Prüfung sauber ist.
- **Melden:** `fertig: Geheimnis-Prüfung sauber`, `fertig: Ersatz-Laptop`. 16:00 Kurz-Abstimmung.
- **Plan B:** Treffer → Karte „Geheimnis im Repo“. Ersatz-Laptop klappt nicht → das Video ist der Ersatz.
- **Zwei Agenten?** Nein.

### Block 10 · 16:30–17:00 · Finales Video

Du bedienst den Demo-Laptop. Kein Code mehr. Vor jeder Aufnahme: `check.py` grün, neues Gespräch, Seite neu laden. Klappt eine Aufnahme nicht: neu verbinden, zweiter Versuch. Fällt Percept-1 aus: `simulate.py` und im Video sagen *"We simulate the conversation here."*

### Block 11 · 17:00–17:30 · Öffentlich schalten, Abgabe

1. Geheimnis-Prüfung noch einmal, Ausgabe zeigen, dazu `git log --oneline -5`. Vorher entscheiden: `docs/plan/` enthält Vornamen und interne Abläufe – bleibt es öffentlich drin oder kommt es vorher raus? ❓
2. Du selbst: GitHub → Repo → Settings → General → „Change visibility“ → Public.
3. Abgabeformular, das Edgar ausfüllt, mit Lukas gegenlesen.
4. 17:30–18:00 Puffer und Probe für die Live-Runde. Tunnel bleibt offen.

## Neustart-Routine bei Änderungen an `agent/instructions.md`

1. Lukas: „Sichere und teile meinen Stand“ → `gepusht: instructions`.
2. Du, spätestens 10 Minuten später: „Hol den neuesten Stand“ (Windows).
3. U3: `Strg+C`, Pfeil hoch, Enter (etwa 10 s). Melden: `fertig: Agent neu`.
4. Lukas lädt `talk.html` neu, das ist ein neues Gespräch.

Laut Code liest der Agent `instructions.md` bei jedem neuen Gespräch neu ⚠️. Der Neustart ist die sichere Variante.

## Server-Paket: Zeitlimits und Ersatzantworten

| Werkzeug / Adresse | Zeitlimit jetzt | Ziel | Ersatzantwort |
|---|---|---|---|
| `find_tree` (Agent → Server) | Agent 10 s; Server gesamt 4,5 s ✅ (Commit 5e30e71) | unter 5 s ✅ | jetzt Demo-Baum (Esche Argentinierstraße, `demo: true`); ab Block 6 erst Baum aus `stage_trees.json` |
| Nominatim (Adresse) | 4 s | ~1 s ✅ | → Tabelle oder Demo-Baum |
| Baumkataster | 4 s, Umkreis 150 m, dann 500 m | 0,8–1,3 s gesamt ✅ | → Tabelle oder Demo-Baum |
| `adopt` (Agent → Server) | Agent 4,8 s; Server wartet 4 s, Überweisung läuft im Hintergrund weiter (bis 60 s) ✅ | unter 5 s | `{"ok": false, "pending": true, "certificate_id": n}`, Link erscheint später auf der Urkunde |
| `send_adoption` (Edgar) | 20 s, Quittung höchstens 15 s | | Fehler → `pending` |
| `GET /api/state` | lokal, sofort | | – |
| `GET /api/token` | lokal, sofort | | 503, wenn LiveKit-Werte in `.env` fehlen ✅ |
| `report_damage` (Kann) | 5 s, nur speichern | | `{"ok": true, "report_id": n}` |
| `adopt_package` (Kann) | 4,5 s Suche, Krypto im Hintergrund wie `adopt` | | Ersatzliste, Krypto → `pending` |
| Grenze Percept-1 | 55 s je Werkzeug, Antwort höchstens 14 KB ✅ | | Fehler → der Baum entschuldigt sich |

**Geprüfte Datenquellen**
- Baumkataster Wien (WFS = Kartendienst, ohne Konto) ✅: `https://data.wien.gv.at/daten/geo`, Layer `ogdwien:BAUMKATOGD`, `bbox` mit Breite vor Länge. Heute: Argentinierstraße 20 → Garteneibisch 2024, 45 m. Pflanzjahr 0 wird übersprungen. Quelle: „Data: City of Vienna – data.wien.gv.at (CC BY 4.0)“.
- Nominatim (Adresssuche OpenStreetMap) ✅ mit eigenem User-Agent; höchstens 1 Anfrage pro Sekunde ⚠️.
- GeoSphere Austria (Temperatur, optional, nicht eingeplant) ✅ am 17.12., Station Hohe Warte (`tawes-v1-10min`, `station_ids=11035`).
- Fuji ✅: RPC `https://api.avax-test.network/ext/bc/C/rpc`, Chain-ID 43113, Explorer `https://testnet.snowtrace.io/tx/<hash>`.

## Deine Notfallkarten

- **Ubuntu klappt nicht:** Sicherheitseinstellung trotzdem nicht ändern. Edgar wird Server-Laptop: Er installiert `requirements.txt` in seine `.venv`, bekommt deine `.env` persönlich und startet Server, Agent und Tunnel (Befehle wie oben, ohne `wsl`). Du codest weiter und teilst; Edgar holt und startet neu.
- **Git-Konflikt:** Grok Build: „Absicht beider Seiten behalten, bei fremden Dateien deren Fassung nehmen.“ Meldung „unstaged changes“ → erst den eigenen Stand sichern, dann holen. Nie `--force`, nie `reset --hard`.
- **Percept-1 oder LiveKit fällt aus:** U3 neu starten. Nach 10 min ohne Erfolg → `simulate.py`, Seite zeigt echte Daten. Demo-Satz: *"We simulate the conversation here."*
- **Baumdaten langsam:** Der Ersatz greift von selbst (Tabelle, dann Demo-Baum). WLAN prüfen, sonst Hotspot.
- **Kein Testgeld:** Patenschaft bleibt `pending`, Urkunde ohne Link. Im Pitch offen sagen.
- **Demo-Laptop fällt aus:** Dean startet alles mit deiner `.env` (um 16:00 geprobt). Ohne Tunnel nur localhost.
- **Guthaben leer:** Percept-1 → `simulate.py` und Video. Grok Build → Gratis-Plan, notfalls Claude Code (zählt nicht als Grok Build). Testgeld → wie „kein Testgeld“.
- **„limit is 5 concurrent sessions“ im Agent-Log** (13:09 schon passiert ✅): Der Percept-1-Schlüssel erlaubt 5 Gespräche gleichzeitig. Alle drücken „End“ und schließen `talk.html` (die Seite gibt das Gespräch jetzt auch beim Schließen frei), 30 s warten. Im Team höchstens 3 gleichzeitig testen.
- **Verbindung bricht ab (Beta):** Das Gespräch ist dann zu Ende. `talk.html` neu laden. Auf der Bühne: *"Let me call the tree again."*
- **Geheimnis im Repo:** nicht `--force` pushen. Schlüssel beim Anbieter sperren und neu anlegen, neuen Wert in `.env`, Datei bereinigen.

## Deine Streichliste (in dieser Reihenfolge fällt weg)

1. Firmen-Paket und `/api/impact.csv` (Kann 2). Die einfache Firmen-Patenschaft über `company` bleibt.
2. `report_damage` (Kann 1).
3. Bühnen-Tabelle `stage_trees.json` → nur Demo-Baum als Ersatz.
4. Ersatz aus `stage_trees.json` → nur DEMO_TREE.
5. Zweite Schreibweisen-Runde bei `find_tree` → Lukas sagt Adressen deutlich und mit Hausnummer.
6. Tunnel für Handys → alle testen an deinem Laptop.
7. Krypto-Anbindung → Patenschaft nur `pending`.
8. Kamera-Fehlersuche → Kamera kommt unter „planned“.

Nie streichen: `find_tree` mit echten Daten, Durchstich, Kern-Check, Rohvideo, Geheimnis-Prüfung.

## Annahmen

- ✅ Heute geprüft: `talk.html`, `/api/token` und `company` sind im Repo (Commit 0da4c4a); `find_tree` gesamt höchstens 4,5 s, dann Demo-Baum (5e30e71); Urkunden in `/api/state` haben `lat` und `lon` (ea0dfc5); Ubuntu-Umgebung fertig (ALL OK, livekit-agents 1.9.5, web3 8.0.0); `.gitignore` schließt `cloudflared*` aus; Release 2026.12.2 hat die Linux-Datei.
- ✅ Percept-1 (percept.mazed.ai): Kamera braucht keine Einstellung im Agenten, `video_input` nicht einschalten, kein stt/tts/vad übergeben, `python backend/agent.py console` geht nicht.
- ⚠️ `curl` in Ubuntu vorhanden; Auto-Neustart unter `/mnt/c` unsicher; Menünamen bei LiveKit; Schlüssel-Präfix `mzd_`; Edgar testet mit web3 8.0.0 wie du (D-Plan pinnt die Version).
- ❓ Percept-Guthaben, Grenzen des LiveKit-Gratisplans, Event-WLAN und Tunnel, Windows-Sperre auch bei Edgar, Quelle für „heiße Bezirke“.
