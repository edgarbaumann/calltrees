# Call a Tree – Gesamtplan fürs Team

Grok Build Hackathon Vienna · Freitag 18.12.2026 · Stand 12:55 · Abgabe bis 18:00 (Ziel 17:30)
Repo: https://github.com/nilsvonchossy-arch/call-a-tree (privat, Nils schaltet um 17:00 öffentlich) · Claude Doc: https://claude.ai/artifact/QvivE9ZBHdyNn4xy9w7Ubo

## Kurzfassung-5

- **Was:** Wiens Straßenbäume sprechen. Man sagt, wo man steht, und der echte Baum daneben antwortet mit echten Daten aus dem offenen Baumkataster (233.911 Bäume ✅). Er sieht über die Kamera (Percept-1) und kann adoptiert werden: Die Patenschaft geht als Überweisung ins Avalanche-Testnetz Fuji (Spielgeld) und erscheint als Urkunde mit öffentlichem Link.
- **Stand 13:37:** Baum spricht (ruckelt im Venue-WLAN → Cloud-Agent wird gebaut), Tunnel läuft, Adressen per Sprache 5/5, 18 Bühnen-Bäume als Ersatz, Plan B `simulate.py`, Ersatz-Seite `web/live.html`, Edgars Krypto im Server (Trockenlauf OK). **Fehlt: Test-AVAX in der Wallet (Faucet, Nils).** Seit 13:30 baut Claude Code Nils' Code-Teil.
- **Kann schon (12:55):** Server mit `find_tree` (echter Baum in 1–2 s, spätestens nach 4,5 s Demo-Baum) ✅, Sprech-Seite `talk.html` mit `/api/token` ✅, Prüfbefehl `ALL OK` ✅, Ubuntu-Umgebung mit allen Paketen ✅, Test-Wallet ✅ (noch ohne Testgeld).
- **Nie:** Schlüssel in Repo, Chat oder KI-Prompt. Konten und Geld nur Nils. Öffentlich schaltet nur Nils um 17:00. Kein „CO₂-Ausgleich“, kein „klimaneutral“.
- **Womit:** Grok Build (alle), GitHub, Python-Server (FastAPI), Percept-1 über LiveKit Cloud (gratis), offene Daten Wien und Nominatim, web3 im Fuji-Testnetz, cloudflared-Tunnel ohne Konto.
- **Entscheidung:** Baumtelefon ohne Grok API (T-15, T-16). Auf Nils' Laptop laufen Server und Agent in Ubuntu (WSL), weil Windows dort zwei Bausteine sperrt (D-101).

**Bühnenmoment in einem Satz:** Eine Jurorin nennt eine Wiener Straße, der Baum dort meldet sich mit echten Daten, erkennt ein Blatt in der Kamera und bekommt live eine Patenschaft mit Link zur Blockchain.

## Wer macht was

| Person | Rolle | Eigene Ordner | Datei für deine KI |
|---|---|---|---|
| Nils | A Technik | `backend/`, Hauptordner außer README, `docs/vertrag.md`, `docs/setup.md`, `docs/plan/` | `docs/plan/A-technik.md` |
| Lukas | B Stimme | `agent/` | `docs/plan/B-stimme.md` |
| Dean | C Bühne | `web/`, `README.md`, `docs/pitch.md` | `docs/plan/C-buehne.md` |
| Edgar | D Krypto und Abgabe | `crypto/`, `docs/abgabe.md` | `docs/plan/D-krypto.md` |

Rollen nach Schwierigkeit verteilt (Nils' Vorgabe): Krypto ist am schwersten (Edgar), dann Webseite (Dean), dann Stimme (Lukas).

**So startest du mit deiner KI:** Repo in Grok Build öffnen und schreiben: „Hol den neuesten Stand. Lies AGENTS.md und docs/plan/<meine Datei> und führe mich Schritt für Schritt durch, immer nur den nächsten Block.“ Wer lieber Claude oder ChatGPT als Coach nutzt, fügt dort die eigene Datei ein. Code kommt trotzdem nur aus Grok Build.

## Wie die Teile zusammenhängen

Sprech-Seite mit Kamera (`talk.html`, Aussehen Dean) → LiveKit Cloud (Konto Nils) → Percept-1-Agent (`backend/agent.py`, Nils; Persönlichkeit `agent/instructions.md`, Lukas) → Werkzeuge `find_tree` und `adopt` → unser Server (`backend/main.py`, Nils) → Baumkataster, Adresssuche, Krypto-Funktion (`crypto/adoption.py`, Edgar) → Webseite mit Karte (`web/index.html`, Dean) liest `GET /api/state`.

## Werkzeuge je Person

| Werkzeug | Wer | Wofür | Einrichtung | Dauer | Konto legt an |
|---|---|---|---|---|---|
| Grok Build | alle | bauen (15 % der Note) | Guthaben-Link aus der Mail einlösen | 5 min | jede Person selbst |
| GitHub | alle | gemeinsames Repo | Einladung annehmen, klonen | 5 min | jede Person (Repo: Nils) |
| Ubuntu (WSL) | Nils | Server und Agent ohne Windows-Sperre | fertig (`~/.venvs/call-a-tree`) | 0 min | – |
| LiveKit Cloud | Nils | verbindet Browser, Kamera und Agent | Konto, Projekt, Keys in `.env` | 5 min | Nils |
| Percept-1 | Nils | der Baum hört, spricht, sieht | Schlüssel aus der Mail in `.env` | 2 min | Mail (Nils) |
| cloudflared | Nils | https-Adresse für Handys und Team | Datei laden, `tunnel --url` | 5 min | ohne Konto |
| Fuji-Faucet | Nils | Testgeld (0,5 AVAX je Abruf) | Login, Adresse einfügen | 3 min | Nils |
| Test-Wallet | Edgar, Nils | Patenschaft im Testnetz | fertig; Schlüssel persönlich von Nils | 2 min | angelegt (Nils' Ja) |
| Python + web3 | Edgar | `crypto/adoption.py` | `.venv`, `pip install web3 python-dotenv` | 5 min | – |
| Python (Test-Server) | Dean | Seite ohne Server testen | `python -m http.server 5500` | 1 min | – |
| Browser mit Kamera | Lukas, alle | mit dem Baum sprechen | `BAUM-LINK` öffnen, Kamera erlauben | 1 min | – |
| eigene KI (Claude, ChatGPT) | alle | Coach, Texte, Fehler erklären | Plan-Datei einfügen | 1 min | eigene Konten |

## Tagesplan und Übergaben

| Zeit | Was | Übergabe |
|---|---|---|
| 12:30–12:50 | Einrichtung nach Karte (Start-Lotse führt) | – |
| 12:50–14:00 | Gerüste parallel, jede Person in ihrem Ordner | 13:20 Nils → Lukas `BAUM-LINK:` · 13:50 Edgar → Nils `fertig: crypto` |
| 13:00 | Kurz-Abstimmung (Dean), Essen in Schichten | – |
| **14:00** | **Durchstich:** Adresse sagen → Baum spricht mit echten Daten → erscheint auf der Karte. Den ersten Lauf, der klappt, sofort mit dem Handy filmen und „nicht gelistet“ hochladen (Ersatz-Video, Link an Edgar) | Dean stellt die Seite auf `/api/state` (läuft bei Nils) |
| 14:00–15:30 | Kern: Kamera, Patenschaft mit Testnetz, Urkunde, Bühnenansicht, README | 15:00 Lukas → Dean Bühnenskript |
| **15:30** | **Kern-Check:** ganzer Ablauf dreimal hintereinander, danach sofort Rohvideo | – |
| 15:30–16:00 | nur ein Kann, wenn der Kern läuft, sonst Fehler beheben | – |
| **16:00** | **Feature-Stopp:** Geheimnis-Prüfung, Probe auf dem Ersatz-Laptop | Nils → Ersatz-Laptop `.env` persönlich |
| 16:30–17:00 | Finales 2-Minuten-Video in einem Zug (Dean filmt, Lukas spricht, Nils bedient) | Dean → Edgar Video-Link |
| **17:00** | Repo prüfen, Nils schaltet öffentlich | – |
| 17:00–17:30 | Edgar füllt das Formular, alle lesen gegen | – |
| 17:30–18:00 | Puffer, Probe für die Live-Runde | – |

Kurz-Abstimmungen: 13:00, 14:00, 15:00, 16:00, 17:00, je 5 Minuten im Stehen, Dean leitet. Jede Person sagt: fertig seit dem letzten Mal, als Nächstes, blockiert durch.
Gruppenchat-Kürzel: `gepusht:`, `fertig:`, `blockiert seit 15 min:`, `VERTRAG:` und `BAUM-LINK:` (nur Nils). Nie Schlüssel.

## So läuft die Entwicklung (fünf Sätze)

1. Vertrag zuerst: Alle bauen gegen `docs/vertrag.md` und `web/sample.json`, nicht gegen die echten Teile der anderen.
2. Jede Person arbeitet nur in ihren Ordnern; gemeinsame Dateien ändert nur Nils.
3. Gebaut wird gegen Beispieldaten, jeder kleine Schritt wird sofort im Browser oder mit dem Prüfbefehl geprüft.
4. Spätestens alle 30 Minuten: „Hol den neuesten Stand“ und „Sichere und teile meinen Stand“.
5. Zusammengeführt wird an festen Punkten (14:00, 15:30), jedes Mal mit einem echten Gespräch mit dem Baum.

## Muss, Soll, Kann

- **Muss:** Adresse sagen → der richtige Baum spricht mit echten Daten und erscheint auf der Karte.
- **Soll:** Kamera-Reaktion (Blatt, Rinde) · Patenschaft im Testnetz mit Urkunde und Link · Firmen-Patenschaft mit Abschnitt „Impact proof“ (Feld `company`, schon im Vertrag).
- **Kann:** Schaden melden per Kamera · Standort vom Handy · CSR-Gespräch („We want to support 20 trees“, der Agent wählt die Bäume) mit CSV-Export · NFT-Urkunde.

## Gemeinsame Notfallkarten

| Fällt aus | Erste Handlung | Plan B |
|---|---|---|
| Git-Konflikt | nichts löschen, „Bei Konflikt“-Regel aus AGENTS.md der KI sagen, melden | fremde Datei: deren Fassung nehmen; Nils hilft |
| Percept-1 oder LiveKit spricht bis 13:20 nicht | Fehlermeldung an Nils' KI, Agent neu starten | Simulations-Skript ruft dieselben Werkzeuge auf; in der Demo sagen „we simulate the conversation here“; Rohvideo zeigt den Rest |
| Verbindung bricht ab (Beta) | „Start talking“ neu drücken | Video als Ersatz |
| Stimme ruckelt (13:16 passiert, Venue-WLAN) | Handy-Hotspot für Nils' Laptop testen | Agent in LiveKit Cloud betreiben (Code vorbereitet, `TOOL_KEY`); braucht Nils' Ja, weil der Percept-Schlüssel dann als Secret bei LiveKit liegt |
| „limit is 5 concurrent sessions“ (13:09 passiert) | alle drücken „End“ und schließen `talk.html`, 30 s warten; höchstens 3 testen gleichzeitig | Video |
| Percept-1 spricht gar nicht | Simulations-Skript; Deans Seite liest mit `?speak=1` vor | Video |
| Baumdaten langsam | nichts, der Server antwortet nach 4,5 s mit dem Demo-Baum | feste Bühnen-Straßen vorher testen (Lukas' Liste) |
| Kein Testgeld | Nils holt 0,5 AVAX im Faucet (Tagesdeckel 40 AVAX für alle: früh holen) | Urkunde bleibt „pending“, Krypto-Preis-Chance sinkt, offen sagen |
| Windows sperrt Bausteine („Anwendungssteuerungsrichtlinie“) | sofort `blockiert:` melden, Sicherheit nicht ausschalten | Ubuntu (WSL) oder auf Nils' Laptop testen |
| Demo-Laptop fällt aus | Ersatz-Laptop (um 16:00 geprobt), `.env` persönlich von Nils | Video |
| Grok-Build-Guthaben leer | Gratis-Plan weiter, Pause bei langen Aufträgen | eigene KI für Texte; Code-Auftrag an eine Person mit Guthaben |
| Live-Demo hängt über 20 s | Dean: „Let me show you the recording“ | Video |

## Streichliste (in dieser Reihenfolge, wenn wir hinten sind)

1. CSR-Gespräch, CSV-Export, NFT-Urkunde (Kann)
2. Schaden melden, Standort vom Handy (Kann)
3. Abschnitt „Impact proof“ für Firmen (Soll)
4. Kamera-Reaktion als Bühnenpunkt (bleibt im Agenten, wird nur nicht vorgeführt)
5. Echte Testnetz-Überweisung → Urkunde „pending“ (Soll)
6. Nie streichen: Muss, Ersatz-Video vom ersten Durchstich, Rohvideo um 15:30, Geheimnis-Prüfung, Abgabe bis 17:30.

## Bühne und Abgabe

- **Pitch 3 Minuten, Englisch:** in `C-buehne.md` (Dean), mit „Companies fund, citizens care, the chain proves it.“
- **Video 2 Minuten:** Skript in `C-buehne.md`, die ersten 30 Sekunden zeigen das Produkt; Upload YouTube „nicht gelistet“.
- **README:** „Works now“ und „Planned“, nur was wirklich läuft (Dean).
- **Abgabeformular:** Entwürfe mit gezählten Zeichen in `C-buehne.md` und `D-krypto.md`; Edgar füllt aus. Track-Empfehlung „Web3 & beyond“ ⚠️ (vor Ort prüfen). Challenges „see and talk“ und „Crypto“ vor Ort klären, wie man sich meldet ❓.
- **Jury-Frage „Who pays?“:** ehrlich „nobody yet“, Hypothese Firmen und Bezirke, nächster Schritt ein Pilot (Text in `C-buehne.md`, Notfallkarte 10).
- **Ehrliche Grenzen:** nur Englisch (Percept-1), Spielgeld im Testnetz, die Blockchain belegt Geldfluss, Baum-Nummer und Zeit, nicht das Gedeihen des Baums. Nicht post-quantum-sicher (ECDSA wie Ethereum), für ein Testnetz unerheblich.

## Entscheidungen heute

| Nr. | Entscheidung | Warum |
|---|---|---|
| D-101 | Server und Agent laufen auf Nils' Laptop in Ubuntu (WSL) | Windows-App-Steuerung sperrt `av` und `bitarray`; Ausschalten wäre nicht umkehrbar |
| D-102 | Eigene Sprech-Seite `talk.html` + `/api/token` | Gehosteter LiveKit-Playground und Sandbox sind abgeschafft ✅ |
| D-103 | Rollen: Edgar D, Dean C, Lukas B | Nils: Schwerstes zu Edgar, dann Dean, dann Lukas |
| D-104 | Test-Wallet auf Nils' Laptop erzeugt, Schlüssel nur in `.env` | Nils' Ja (12:4x) |
| D-105 | Firmen-Patenschaft als Soll (`company`), nie als CO₂-Ausgleich | Nils' Idee; EU-Richtlinie 2024/825 ⚠️ |
| D-106 | Pläne je Person auch im Repo (`docs/plan/`) | Jede KI kann die Datei direkt lesen |
| D-107 | `find_tree` mit Gesamt-Zeitlimit 4,5 s | vorher bis zu 12 s möglich |
| D-109 | `adopt` antwortet nach höchstens 4 s; die Überweisung läuft im Hintergrund, der Link erscheint danach auf der Urkunde | Baum verstummt sonst bis 25 s (Codex) |
| D-110 | Schreib-Aufrufe nur vom Laptop selbst, Token höchstens 60 je Stunde, Ersatz-Video beim ersten Erfolg | Tunnel-Link ist öffentlich; Video-Upload zu knapp vor 18:00 (Codex) |
| D-111 | Auf der Bühne englische Ortsnamen sagen („Vienna University of Economics“ → derselbe Ginkgo, 84 m) | Percept-1 hörte „Welthandelsplatz one“ als „eight hundred plus one“ (13:16) |
| D-108 | Keine Auswahl „großer Baum“; Bühnen-Baum bleibt der Ginkgo am Welthandelsplatz 1 | Lukas' Kamera-Test, Skript und Video hängen am Ginkgo (Gegenleser) |

## Ehrliches Urteil

**Machbar: ja**, Muss und Soll bis 15:30. Das größte Risiko ist Percept-1 (Beta) zusammen mit der LiveKit-Einrichtung auf Nils' Laptop: Alles hängt daran, dass der Baum bis etwa 13:20 einen Satz spricht. Dagegen: Ubuntu ist schon getestet, die Sprech-Seite steht, der Auftrag für Plan B (Simulations-Skript) liegt fertig in Block 2 von Nils' Plan, das Rohvideo um 15:30 sichert die Abgabe. Zweites Risiko ist das Testgeld; ohne es läuft alles außer dem Link auf der Urkunde. Drittes Risiko ist Zeit bei Nils, der am meisten zu tun hat: Darum hat er die wenigsten Texte und schreibt keine Abgabe.

## Offen ❓

- Einladungen (Stand 12:52): Lukas ✅ angenommen · Edgar (`edgarbaumann`) offen · Dean (`Petertt1`) offen. Annehmen unter https://github.com/nilsvonchossy-arch/call-a-tree/invitations
- Erlaubt der Veranstalter andere KI-Werkzeuge? Bis dahin: Code nur aus Grok Build.
- Wie man sich für die Challenges „see and talk“ und „Crypto“ meldet, und welcher Track. Laut Dean: Crypto Challenge zusätzlich im Team1 Hub, Link hat Dean ❓.
- Lässt das Event-WLAN den Tunnel durch? Sonst Handy-Hotspot.
- Haben Edgars oder Deans Laptops dieselbe Windows-Sperre?
