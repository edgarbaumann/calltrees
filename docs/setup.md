# Einrichtung je Person

Stand: 18.12.2026, 12:40 · Repo: https://github.com/nilsvonchossy-arch/call-a-tree (privat, Nils schaltet es um 17:00 öffentlich)

Erst „Für alle“, dann den eigenen Teil. Wer 15 Minuten festhängt, schreibt in den Gruppenchat: `blockiert seit 15 min: <was>`.

## Für alle (etwa 15 Minuten)

1. **Grok Build öffnen und Guthaben holen (5 min).** Den Einlöse-Link aus der Mail der Veranstalter selbst öffnen. Bestehende Nutzer: 30 $ Guthaben. Neue Nutzer: Premium-Monat, braucht eine Kreditkarte; ob du das willst, entscheidest du selbst. Ohne Guthaben geht der Gratis-Plan.
2. **Einladung annehmen (2 min).** Mail von GitHub „invited you to collaborate on nilsvonchossy-arch/call-a-tree“ öffnen und „Accept“ drücken. Keine Mail? https://github.com/notifications öffnen.
3. **Git prüfen (1 min).** In Grok Build ein Terminal öffnen (Menü „Terminal“ → „New Terminal“) und `git --version` eingeben. Steht eine Zahl da, weiter. Sonst Windows: „Git for Windows“ von https://git-scm.com installieren; Mac: `xcode-select --install` (dauert länger, sofort melden).
4. **Repo holen (3 min).** In Grok Build `Strg+Umschalt+P` (Mac: `Cmd+Umschalt+P`) → „Git: Clone“ → „Clone from GitHub“ → im Browser bei GitHub anmelden → `call-a-tree` wählen → Ordner „Dokumente“ → „Open“.
5. **Rolle sagen (1 min).** Im Agenten-Chat von Grok Build schreiben: „Ich bin Rolle X, wir sind N Personen. Lies AGENTS.md und docs/vertrag.md und fass mir in drei Sätzen zusammen, was ich baue.“ Grok Build liest `AGENTS.md` von selbst.
6. **Die zwei Git-Sätze üben (2 min).** „Hol den neuesten Stand.“ und später „Sichere und teile meinen Stand.“ Nach jedem Schritt, der läuft, spätestens alle 30 Minuten.

**Schlüssel:** stehen nur in der Mail und in deiner eigenen `.env`. Nie ins Repo, nie in den Gruppenchat, nie in einen KI-Prompt. Die `.env` legst du nur an, wenn deine Rolle sie braucht (siehe unten).

## A Technik (Nils) – etwa 25 Minuten

Werkzeuge: Grok Build, Ubuntu (WSL) mit Python, LiveKit Cloud (Konto von Nils, Gratis-Stufe „Build“, ohne Kreditkarte), Percept-1-Schlüssel aus der Mail.

**Wichtig auf Nils' Laptop:** Windows blockiert dort zwei Programmteile von Percept-1 (`av`) und web3 (`bitarray`) („Anwendungssteuerungsrichtlinie“). Darum laufen Server und Agent in **Ubuntu (WSL)**. Die Umgebung liegt schon unter `~/.venvs/call-a-tree`.

1. LiveKit-Konto und Projekt anlegen (nur Nils, 5 min): https://cloud.livekit.io → Sign up (mit GitHub) → Projekt `call-a-tree` → Settings → Keys.
2. `.env` im Repo-Hauptordner: Sie existiert schon (Test-Wallet). Nie mit `.env.example` überschreiben; nur falls sie fehlt, in Ubuntu `test -e .env || cp .env.example .env`. Werte selbst eintragen: `MAZED_API_KEY` (Mail), `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (LiveKit). `FUJI_*` stehen schon drin (Test-Wallet).
3. Ubuntu-Terminal 1: `cd /mnt/c/dev/projekte/call-a-tree && source ~/.venvs/call-a-tree/bin/activate && python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000`
4. Ubuntu-Terminal 2: in jedem neuen Ubuntu-Terminal zuerst `cd /mnt/c/dev/projekte/call-a-tree && source ~/.venvs/call-a-tree/bin/activate`, dann `python backend/check.py` → am Ende `ALL OK` (`DEGRADED` = läuft, aber Demo-Baum oder Urkunde ohne Link; Grund steht über `[WARN]`).
5. Ubuntu-Terminal 3 (wieder erst `cd` und `source` wie oben): `python backend/agent.py dev`
6. Test: im Browser http://localhost:8000/talk.html → „Start talking“ → „I'm at Argentinierstraße 20“. Alternativ: Agent Console in LiveKit Cloud (Projekt → Agents → Console; braucht Nils' Login).
7. Für alle anderen Geräte (Kamera braucht https): Tunnel ohne Konto in Ubuntu mit `~/bin/cloudflared tunnel --url http://localhost:8000` (fehlt die Datei: Linux-Datei `cloudflared-linux-amd64` von https://github.com/cloudflare/cloudflared/releases nach `~/bin/cloudflared` laden, `chmod +x`) → Adresse im Gruppenchat als `BAUM-LINK: https://…/talk.html`.

**Fertig, wenn:** `check.py` `ALL OK` zeigt und der Baum auf `talk.html` antwortet. Dann `BAUM-LINK:` posten.

## B Stimme – etwa 10 Minuten (bei 3 Personen 20, wegen Krypto)

Werkzeuge: Grok Build, Browser mit Mikrofon und Kamera, eigene KI-Konten für Texte. Bei 3 Personen zusätzlich Python und das Test-Wallet (siehe D).

1. „Für alle“ abarbeiten.
2. `agent/instructions.md` und `agent/keyterms.txt` öffnen und lesen. Das ist die Persönlichkeit des Baums, Englisch.
3. Bis A `BAUM-LINK:` meldet: Testsätze schreiben (`agent/testsaetze.md`) und die Persönlichkeit verbessern.
4. Mit dem Link von A im Browser mit dem Baum sprechen, Mikrofon und Kamera erlauben.

**Prüfbefehl:** ein Testgespräch, Ergebnis in `agent/testsaetze.md` abhaken.
**Fertig, wenn:** das Repo in Grok Build offen ist und Grok Build deine Rolle in drei Sätzen erklärt hat.

## C Bühne – etwa 10 Minuten

Werkzeuge: Grok Build, Browser, Python nur für den kleinen Test-Server (Mac: `python3`).

1. „Für alle“ abarbeiten.
2. Seite ohne Server starten: Terminal, `cd web`, dann `python -m http.server 5500` (Mac: `python3 -m http.server 5500`). Im Browser http://localhost:5500 öffnen. Gibt es kein Python: Grok Build bitten, „einen kleinen lokalen Webserver für den Ordner web“ zu starten.
3. In `web/index.html` steht oben `const DATA_URL`. Dein Plan (`docs/plan/C-buehne.md`) stellt ihn automatisch je Port um: Port 5500 → `"sample.json"`, sonst `"/api/state"`. Bis das gebaut ist, von Hand auf `"sample.json"`.

**Prüfbefehl:** Seite im Browser neu laden, Baum aus `sample.json` ist sichtbar.
**Fertig, wenn:** die Seite die Daten aus `sample.json` anzeigt.

## D Krypto und Abgabe (nur bei 4 Personen; bei 3 Personen macht B das) – etwa 20 Minuten

Werkzeuge: Grok Build, Python 3.10 oder neuer, Test-Wallet im Avalanche-Testnetz Fuji (legt Nils an, Schlüssel bekommst du persönlich).

1. „Für alle“ abarbeiten.
2. Umgebung: `python -m venv .venv`, aktivieren (Windows: `.venv\Scripts\activate`, Mac: `source .venv/bin/activate`), dann `pip install web3==8.0.0 python-dotenv`.
3. `.env` anlegen mit nur zwei Zeilen: `FUJI_RPC_URL` und `FUJI_PRIVATE_KEY` (Wert von Nils persönlich, nie im Chat).
4. `crypto/README.md` lesen. Dort steht, was `send_adoption` bekommt und zurückgibt.

**Achtung Windows:** Meldet Python „Eine Anwendungssteuerungsrichtlinie hat diese Datei blockiert“, sofort `blockiert:` melden. Dann testet D über Ubuntu (WSL) oder am Laptop von A.

**Prüfbefehl:** `python crypto/adoption.py --dry-run` (baut und signiert, sendet nicht). Echte Überweisung mit `python crypto/adoption.py` nur bis 13:50; danach sendet nur Nils' Laptop.
**Fertig, wenn:** Umgebung steht und `.env` die zwei Werte hat (oder Nils gesagt hat, dass das Wallet noch fehlt).
