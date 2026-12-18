# Dein Tag als D (Krypto und Abgabe) – Edgar

Call a Tree · Grok Build Hackathon Vienna · 18.12.2026 · Stand 12:50
Team: A Technik = Nils · B Stimme = Lukas · C Bühne = Dean · **D Krypto und Abgabe = Edgar (du)**

## Anweisung an deine KI

> Du bist mein Coach für den Hackathon. Ich bin Edgar, Rolle **D (Krypto und Abgabe)**, wir sind 4 Personen (A = Nils, B = Lukas, C = Dean). Führe mich Schritt für Schritt durch den Plan unten: immer nur den nächsten Block zeigen, den fertigen Auftrag für Grok Build zum Kopieren geben, auf mein „geklappt“ oder meine Fehlermeldung warten, bei Fehlern erst die Ursache in 2 Sätzen, dann die Lösung. Frag mich zu Beginn jedes Blocks nach der Uhrzeit. Bin ich hinter dem Plan, sag mir, was ich laut Streichliste weglasse. Halte dich an `AGENTS.md` und `docs/vertrag.md`. Ich ändere nur `crypto/` und `docs/abgabe.md`. Nie Schlüssel erfragen oder ausgeben, die `.env` nie lesen. Bist du selbst Grok Build: Zeig den Auftrag zuerst, führ ihn erst nach meinem „los“ aus. Erkläre Fachwörter in einem Halbsatz, antworte kurz auf Deutsch.

## Kurzfassung

Du baust die Patenschaft auf der Blockchain: Eine Python-Funktion schickt je Patenschaft eine kleine Überweisung mit Notiz ins Avalanche-Testnetz und gibt einen öffentlichen Link zurück. Um 13:50 übergibst du sie an Nils; danach prüfst du Links und schreibst die Abgabetexte. Von 17:00 bis 17:30 füllst du das Abgabeformular aus – die wichtigste Aufgabe des Tages.

## Wörter, die heute fallen

- **Testnetz Fuji:** Kopie der Blockchain Avalanche mit Spielgeld (Test-AVAX).
- **Wallet:** Schlüsselpaar. Die **Adresse** ist öffentlich wie eine Kontonummer, der **Schlüssel** geheim wie eine PIN.
- **Faucet:** Webseite, die Testgeld verschenkt.
- **RPC:** Internet-Adresse, über die das Programm mit dem Netz spricht.
- **Hash:** eindeutige Nummer einer Transaktion (Überweisung), beginnt mit `0x`.
- **Gas:** Gebühr je Transaktion; **EIP-1559** = Grundgebühr plus Trinkgeld.
- **Nonce:** laufende Nummer jeder Transaktion eines Wallets; doppelt = Fehler.
- **Explorer:** Webseite, die jede Transaktion öffentlich zeigt (Snowtrace).
- **Trockenlauf:** Transaktion bauen und unterschreiben, aber nicht senden.

## Werkzeuge

| Werkzeug | Wofür | Einrichtung | Dauer | Konto legt an |
|---|---|---|---|---|
| Grok Build | Code schreiben und starten | `docs/setup.md` „Für alle“ | 15 min | du |
| Python 3.10+ mit `.venv` | Krypto-Code laufen lassen | Block 1 | 5 min | – |
| Test-Wallet Fuji | Absender aller Patenschaften | angelegt ✅, Adresse `0xCef1F8719F2c5636fF6557DABb5D19c31904273D`, 12:50 noch 0 AVAX | – | kein Konto |
| Faucet https://build.avax.network/console/primary-network/faucet | 0,5 Test-AVAX | Login | 5 min | **nur Nils** |
| Explorer https://testnet.snowtrace.io | Transaktion ansehen | – | – | keins |
| Formular https://cursor.julianschmidt.cv/submit | Abgabe bis 18:00 | Login mit GitHub | 30 min | dein GitHub ⚠️ (Block 8) |

**Deine Ordner:** `crypto/` und `docs/abgabe.md`. Dazu deine `.env` im Hauptordner – nie ins Repo.
**Schlüssel:** steht nur in Nils' `.env`. Du bekommst ihn **persönlich von Nils** (er tippt ihn bei dir ein oder bringt einen USB-Stick). Nie über Chat oder Prompt.

## Dein Plan

### Block 1 · 12:30–12:50 · Einrichtung (20 min)

- **Auftrag** (nach „Für alle“ in `docs/setup.md`):
  ```
  Ich bin Rolle D, wir sind 4 Personen. Lies AGENTS.md, docs/vertrag.md und crypto/README.md und fass in drei Sätzen zusammen, was ich baue. Leg dann im Hauptordner eine .venv an, aktiviere sie, installiere nur web3==8.0.0 (gleiche Version wie auf Nils' Server-Laptop) und python-dotenv und zeig die Version mit python -c "import web3; print(web3.__version__)". Leg eine .env im Hauptordner an mit genau zwei Zeilen:
  FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc
  FUJI_PRIVATE_KEY=
  Den Schlüssel trägt Nils ein. Lies die .env danach nie wieder. Zeig zum Schluss git status – .env darf dort nicht stehen.
  ```
- **Geklappt, wenn:** Version 8.0.0 (wie bei Nils ✅; geht 8.0.0 nicht zu installieren, die neueste 8.x nehmen und Nils sagen), `git status` ohne `.env`.
- **Melden:** Nils: „Meine .env wartet auf den Schlüssel.“
- **Plan B:** `ImportError: DLL load failed … Anwendungssteuerungsrichtlinie` → Notfallkarte 1. Kein Python → Grok Build hilft, Python 3.12 von python.org zu installieren.
- **Warten / Agenten:** auf den Schlüssel – solange Block 2 beginnen · ein Agent.

### Block 2 · 12:50–13:20 · Funktion bauen, Trockenlauf (30 min)

- **Auftrag 1:**
  ```
  Ich bin D. Baue crypto/adoption.py genau nach docs/vertrag.md und crypto/README.md. Ändere nur crypto/. Lies die .env nie, gib nie Werte daraus aus. Code und Kommentare englisch.
  1. send_adoption(tree_id: int, amount: float, sponsor: str) -> str, normale Funktion (nicht async), fertig in unter 20 s. Fehler als Exception nach oben; der Server macht daraus "pending".
  2. Erst in der Funktion, nicht beim Import: .env aus dem Hauptordner laden (python-dotenv, Path(__file__).resolve().parent.parent / ".env"), FUJI_RPC_URL und FUJI_PRIVATE_KEY lesen. Fehlt einer: RuntimeError ohne Wert.
  3. web3.py: Prüf zuerst die installierte Version (bei Nils 8.0.0). Die Namen hier stammen aus v7; fehlt einer, schlag in der installierten Bibliothek nach und sag mir, was du geändert hast. Web3.HTTPProvider(url, request_kwargs={"timeout": 3}, exception_retry_configuration=None) – sonst wiederholt web3 bis zu 5-mal und ein Aufruf dauert über 40 s. Ist chain_id nicht 43113: RuntimeError – nie im echten Netz senden.
  4. Konto per w3.eth.account.from_key. Selbst-Überweisung an die eigene Adresse, Konstante VALUE_AVAX = 0.001.
  5. Eigene Funktion build_note(tree_id, amount, sponsor): "CallATree|tree:<id>|sponsor:<name>|eur:<amount>", amount mit :g. Im Namen "|" und Zeilenumbrüche entfernen, Klammern bleiben (Firmen kommen als "Anna (Acme GmbH)"). Notiz höchstens 200 Zeichen, sonst Namen kürzen. Ins data-Feld per Web3.to_hex(text=note).
  6. Nonce per get_transaction_count(address, "pending"); threading.Lock um Bauen und Senden.
  7. Gas per estimate_gas({from, to, value, data}) × 1,2 (int). Nie 21000 fest.
  8. EIP-1559: type 2, chainId 43113, maxPriorityFeePerGas = w3.eth.max_priority_fee (bei Fehler 1 gwei), maxFeePerGas = 2 × baseFeePerGas des letzten Blocks + Priority Fee.
  9. Guthaben < Wert + Gas × maxFeePerGas: RuntimeError("not enough test AVAX, faucet needed").
  10. account.sign_transaction(tx), dann send_raw_transaction(signed.raw_transaction).
  11. Beleg höchstens 15 s abwarten. Status 0: RuntimeError. Zeit abgelaufen: trotzdem den Link zurückgeben.
  12. Hash per Web3.to_hex (mit 0x). Rückgabe "https://testnet.snowtrace.io/tx/" + Hash.
  13. Dazu dry_run(tree_id, amount, sponsor) -> str: baut und signiert, sendet nicht. Gas mit value 0 schätzen (geht auch mit leerem Wallet), Guthaben nur anzeigen. Rückgabe "DRY RUN - not sent: " + signierter Hash.
  14. Den Schlüssel nie ausgeben: nicht in print, Log oder Fehlermeldung.
  15. if __name__ == "__main__": send_adoption(395521, 5, "Test") und Link drucken; mit --dry-run stattdessen dry_run(...) plus Chain-ID, Adresse, Guthaben, Gas, Notiz drucken.
  Führ dann python crypto/adoption.py --dry-run aus, zeig Befehl und Ausgabe, erklär die Datei in drei Sätzen.
  ```
- **Geklappt, wenn:** Trockenlauf zeigt Chain-ID 43113, Adresse `0xCef1…273D`, Gas um 25.000 (21.342 × 1,2) und `CallATree|tree:395521|sponsor:Test|eur:5`. Ohne Schlüssel zählt die klare Meldung „FUJI_PRIVATE_KEY missing“.
- **13:00 Kurz-Abstimmung** (Dean leitet): „Trockenlauf / Schlüssel / Testgeld: ja/nein.“ Essen holen, während Grok Build arbeitet ⚠️.
- **Teilen:** Geheimnis-Prüfung, „Sichere und teile meinen Stand“, Chat `gepusht: crypto/adoption.py (dry run)`.
- **Plan B:** `AttributeError` bei `raw_transaction`, `rawTransaction` oder `.hex()` → „Prüf mit pip show web3 die Version und schau nach, wie das Feld heute heißt; Hash immer per Web3.to_hex.“ Nach 15 min: `blockiert seit 15 min: crypto`.
- **Warten / Agenten:** aufs Testgeld · **zwei Agenten** ab 13:05: Agent 1 `crypto/adoption.py`, Agent 2 `crypto/check_tx.py` (Auftrag 2).

> **Stand 13:37 (Nils' Seite):** `crypto/adoption.py` (a0afcb5) geprüft – deine Tests ALL OK, Trockenlauf mit Chain 43113 und unserer Wallet, der Server importiert die Funktion. Guthaben der Wallet: **0** → ein echter Testlauf braucht zuerst Test-AVAX vom Faucet (macht Nils). Bis dahin zeigt der Server „pending“, das ist so gewollt.
> **Abgabetext:** Seit 13:30 baut Claude Code Nils' Teil (Server und Sprach-Agent). Bitte in `docs/abgabe.md` nicht nur „starter pack“, sondern: „Claude Code built the server and the voice agent (role A); the web page, the tree's personality and the blockchain part were built in Grok Build.“ Fertige Fassung steht in C-buehne.md, Punkt 7 und „How the team used Grok Build“.

### Block 3 · 13:20–13:50 · Echter Testlauf, Link prüfen (30 min)

- **Auftrag 2:**
  ```
  Baue crypto/check_tx.py: liest nur, sendet nie. Aufruf: python crypto/check_tx.py <Explorer-Link oder Hash>. Hash aus dem Link nehmen (nach /tx/), .env wie in adoption.py laden, aber nur FUJI_RPC_URL. Transaktion und Beleg holen, Zeitlimit 8 s. Je Zeile OK oder FAIL: Chain-ID 43113 · Status 1 · Absender = Empfänger · Notiz (input als UTF-8) beginnt mit "CallATree|tree:". Notiz lesbar drucken, dann den Link. Exit-Code 0 nur bei allem OK.
  ```
- **Testen:** „Führ `python crypto/adoption.py` aus, stopp die Zeit, dann `python crypto/check_tx.py <Link>`.“ Im Browser den Link öffnen: Status „Success“, bei „Input Data“ auf UTF-8 umstellen ⚠️ (Knopf vermutlich „View Input As“) → `CallATree|tree:395521|sponsor:Test|eur:5`.
- **Geklappt, wenn:** Link zeigt Success und Notiz, `check_tx.py` alles OK, Dauer unter 20 s.
- **Teilen:** besten Auftrag als eine Zeile in `crypto/prompts.md`, Geheimnis-Prüfung, „Sichere und teile meinen Stand“.
- **Plan B:** Bis 13:45 kein Testgeld → Notfallkarte 2.
- **Warten / Agenten:** nichts · ein Agent.

### 13:50 · Übergabe an Nils

- Chat: `fertig: crypto` (ohne Testgeld: `fertig: crypto (nur Trockenlauf, pending-Modus)`). Nils holt den Stand; die FUJI-Werte hat er schon.
- **Ab jetzt sendet nur Nils' Laptop.** Du nutzt nur `--dry-run` und `check_tx.py` – sonst Nonce-Fehler (zwei Laptops, ein Wallet).

### Block 4 · 13:55–14:25 · Fehlerfälle prüfen (30 min)

- **Auftrag 3:**
  ```
  Schreib crypto/test_adoption.py, nur mit assert, ohne echte Transaktion. Prüfe: 1) build_note(395521, 5, "An|na") == "CallATree|tree:395521|sponsor:Anna|eur:5". 2) build_note(303658, 50, "Anna (Acme GmbH)") == "CallATree|tree:303658|sponsor:Anna (Acme GmbH)|eur:50"; mit 300 Zeichen Namen bleibt die Notiz ≤ 200 Zeichen. 3) Leerer FUJI_PRIVATE_KEY → RuntimeError ohne Schlüssel in der Meldung. 4) FUJI_RPC_URL=http://127.0.0.1:9 → Exception in unter 10 s. 5) send_adoption hat genau tree_id, amount, sponsor. Werte nur über os.environ setzen und danach zurücksetzen, .env nicht ändern. Am Ende "ALL OK". Ausführen, Befehl und Ausgabe zeigen.
  ```
- **Geklappt, wenn:** `ALL OK`. Dann gilt: Scheitert die Krypto, kommt schnell ein Fehler, der Server speichert „pending“.
- **14:00 Durchstich:** Stand in einem Satz sagen.
- **Teilen:** Geheimnis-Prüfung, „Sichere und teile meinen Stand“.
- **Plan B:** Test 4 hängt → Zeitlimit im HTTPProvider prüfen lassen.
- **Warten / Agenten:** Nils verbindet `adopt` (14:00–14:30), solange Block 4–5 · ein Agent.

### Block 5 · 14:25–14:55 · Nachprüfbar machen (30 min)

- **Auftrag 4:**
  ```
  Ergänze nur crypto/README.md (englisch). 1) Abschnitt "Why blockchain": "Companies fund, citizens care, the chain proves it." Dann: Every adoption is a public record of who paid how much for which tree and when – anyone can check it without trusting us. The chain proves money flow, tree id and time, not that the tree thrives. Today: Fuji testnet, play money; companies appear as "Name (Company)"; real funds are planned, not built. 2) Abschnitt "Verify yourself": https://testnet.snowtrace.io/address/0xCef1F8719F2c5636fF6557DABb5D19c31904273D 3) Die ⚠️ bei RPC und Explorer durch "checked 18.12.2026" ersetzen. Nie "carbon offset", "climate neutral", "CO2" oder "klimaneutral" schreiben.
  ```
- **An Dean** (Chat; die Adresse ist öffentlich): Adress-Link und „Why blockchain“ für README und Pitch.
- **Sobald `adopt` läuft:** einen `tx_url` aus `/api/state` auf Nils' Laptop mit `check_tx.py` und im Browser prüfen.
- **Nebenbei:** Veranstalter fragen, wie man sich für Crypto- und Mazed-Challenge meldet ❓.
- **Geklappt, wenn:** README geteilt, Dean hat Link und Text.
- **Plan B:** Adress-Seite leer → nur Einzel-Links nehmen.
- **Warten / Agenten:** nichts · **zwei Agenten:** Agent 1 `crypto/README.md`, Agent 2 `docs/abgabe.md` (Auftrag 5).

### Block 6 · 14:55–15:25 · Abgabetexte, erste Fassung (30 min)

- **Auftrag 5:**
  ```
  Fülle nur docs/abgabe.md: Antworten englisch, Hinweise deutsch. Lies dafür README.md, docs/pitch.md, docs/vertrag.md, agent/instructions.md, crypto/README.md. Je Frage ein Entwurf mit Zeichenzahl in Klammern: 1 Project name (≤60) · 2 One-sentence description (≤140) · 3 Track: "Web3 & beyond" ⚠️ · 4 Team + GitHub handles: Nils = nilsvonchossy-arch, Lukas ❓, Dean = Petertt1, Edgar = edgarbaumann (aus den Repo-Einladungen; im Team bestätigen) · 5 What does it do, and how does it work? (≤1,000): Adresse sagen → find_tree → Baum spricht mit echten Katasterdaten → reagiert auf die Kamera → adopt (auch für Firmen) → Fuji-Transaktion → Urkunde mit Explorer-Link; "Companies fund, citizens care, the chain proves it."; ehrlich: Testnetz, Spielgeld, die Chain belegt Geldfluss, Baum und Zeit, nicht das Gedeihen; Datenquelle nennen · 6 Video: leer · 7 ⚠️ vermutlich KI-Modelle: Percept-1 (Mazed) und das Modell in Grok Build. Dann Abschnitt "Notes for the extra questions": was der Agent allein tut und entscheidet, welche Werkzeuge er nutzt, wie wir Grok Build genutzt haben (AGENTS.md, prompts.md, mehrere Agenten; ehrlich: das Startpaket hat Claude Code gebaut). Nichts erfinden; was nicht läuft, steht unter "planned". Keine Klima-Wörter (carbon offset, climate neutral, CO2-Ausgleich, klimaneutral).
  ```
- **Entwürfe zum Vergleich** (Dean schreibt auch welche in `C-buehne.md`; nimm die besseren): Name (46 Zeichen) `Call a Tree – Vienna's street trees talk back` · Satz (119 Zeichen) `Talk to any street tree in Vienna: it sees your camera, knows its real data and lets you adopt it on Avalanche testnet.` (nicht „sees you“: der Baum kommentiert nie Gesichter)
- **Track „Web3 & beyond“ ⚠️:** laut Regeln der Auffang-Track für alles andere und passend zum Testnetz; „Life sciences & biology“ passt nur schwach.
- **Keine Klima-Wörter:** Die EU-Richtlinie 2024/825 verbietet seit 27.09.2026 Aussagen wie „klimaneutral“, die auf Ausgleich beruhen ⚠️.
- **15:00 Kurz-Abstimmung:** Track entscheiden, GitHub-Namen von Lukas, Dean und dir einsammeln.
- **Geklappt, wenn:** 7 Punkte gefüllt, alle unter den Grenzen. **Teilen:** „Sichere und teile meinen Stand“.
- **Plan B:** Deans Entwürfe fehlen → deine gelten.
- **Warten / Agenten:** auf GitHub-Namen, solange ❓ lassen · ein Agent.

### Block 7 · 15:25–15:55 · Kern-Check und Rohvideo (30 min)

- **Was du tust:** Bei allen drei Durchläufen (15:30) den Link auf der Urkunde öffnen: Success, richtiger Baum und Name in der Notiz, von „adopt“ bis Link auf der Seite unter 25 s (der Server sendet im Hintergrund, die Seite lädt alle 2 s). Explorer-Tab offen lassen – Dean filmt ihn als Beweis.
- **Geklappt, wenn:** 3 von 3 Links stimmen. **Melden:** Fehler sofort an Nils, mit Ursache.
- **Plan B:** „pending“ statt Link → Notfallkarte 2 oder 5.
- **Warten / Agenten:** auf den Kern-Check, solange Texte kürzen · ein Agent.

### Block 8 · 15:55–16:25 · Feature-Stopp, Formular ansehen (30 min)

- **Kann:** Urkunde als NFT (ERC-721, digitales Sammelstück) – ehrlich: in der Zeit eher nicht (1–2 h, neues Risiko). Der Adress-Link zeigt schon alle Patenschaften öffentlich.
- **16:00 Feature-Stopp:** Geheimnis-Prüfung, „Sichere und teile meinen Stand“.
- **Formular ansehen:** mit deinem GitHub anmelden (deine Entscheidung), alle Fragen lesen, die 7. wörtlich in `docs/abgabe.md` übernehmen. **Nicht absenden.** Zeigt die Repo-Auswahl nur eigene Repos ❓, meldet sich um 17:00 Nils an und du tippst.
- **Crypto Challenge:** Laut Dean wird sie zusätzlich im **Team1 Hub** eingereicht; den Link hat Dean (seine Datei `SO-GEHTS-WEITER.md`) ❓. Bis 16:25 bei Dean holen, Felder ansehen, nach dem Hauptformular (17:30) dort einreichen.
- **Geklappt, wenn:** du alle Fragen kennst und weißt, wer sich anmeldet.
- **Plan B:** Formular lädt nicht → 16:30 nochmal.
- **Warten / Agenten:** Rest der Zeit: Abgabe-Prüfliste vorbereiten, Antworten auf die Zeichengrenzen kürzen · ein Agent.

### Block 9 · 16:25–16:55 · Abgabetexte final (30 min)

- **Auftrag:** „Übernimm in docs/abgabe.md die besten Sätze aus Deans Entwürfen (C-buehne.md, docs/pitch.md, README.md). Zeichen neu zählen, kürzen, jede Aussage gegen das Repo prüfen, keine Klima-Wörter.“
- **Video:** Dean filmt 16:30–17:00; hilf, wenn gefragt.
- **Geklappt, wenn:** Grenzen eingehalten, Track entschieden, alle GitHub-Namen da. **Teilen:** „Sichere und teile meinen Stand“, Chat `fertig: abgabetexte`.
- **Plan B:** GitHub-Name fehlt → Person direkt fragen.
- **Warten / Agenten:** auf Deans Video-Link, solange Prüfliste abhaken · ein Agent.

### Block 10 · 16:55–17:30 · Formular ausfüllen und absenden (35 min)

- **17:00:** Nils schaltet das Repo öffentlich. Öffne https://github.com/nilsvonchossy-arch/call-a-tree im privaten Fenster ohne Login: sichtbar, README oben, keine `.env`.
- **17:00–17:20:** Formular aus `docs/abgabe.md` füllen, Video-Link im privaten Fenster testen.
- **17:20–17:30:** Nils und Lukas lesen gegen, dann absenden. Foto der Bestätigung, Chat `fertig: abgabe`.
- **Plan B:** Repo fehlt in der Auswahl → Nils meldet sich an. Formular kaputt → sofort zu den Veranstaltern, Foto mit Uhrzeit.

**17:30–18:00 Puffer:** Abgabe hat Vorrang, sonst Probe für die Live-Runde.

## Geheimnis-Prüfung (vor jedem „Sichere und teile“)

Sag deiner KI: „Mach die Geheimnis-Prüfung aus D-krypto.md, zeig Befehle und Ausgaben.“

```
git status
git ls-files "*.env*"
git check-ignore -v .env
git diff --cached --name-only
git grep --untracked -l -I -E "[0-9a-fA-F]{64}" -- crypto docs/abgabe.md
git grep --untracked -l -I -i "private_key" -- crypto docs/abgabe.md
```

Erwartet: (1) keine `.env` · (2) nur `.env.example` · (3) `.gitignore:2:.env` · (4) nach `git add` nur `crypto/` und `docs/abgabe.md` · (5) keine Dateinamen, außer Dateien mit `snowtrace.io/tx/0x…`-Links (die Befehle zeigen bewusst nur Dateinamen; dann die Datei selbst ansehen: nur Links?) · (6) nur Zeilen, die den Namen lesen (`os.getenv("FUJI_PRIVATE_KEY")`), nie mit Wert. Sonst: nicht pushen, Nils holen.

## Abgabe-Prüfliste

- [ ] Repo öffentlich, README mit „works now / planned“ und „Data: City of Vienna – data.wien.gv.at (CC BY 4.0)“
- [ ] `git ls-files "*.env*"` zeigt nur `.env.example`
- [ ] Name ≤ 60, Satz ≤ 140, Beschreibung ≤ 1.000 Zeichen
- [ ] Track von allen bestätigt, 4 Personen mit GitHub-Namen
- [ ] Video ≤ 2 min, „nicht gelistet“, Link geht im privaten Fenster
- [ ] 7. Frage beantwortet, Notizen für die Zusatzfragen bereit
- [ ] keine Klima-Wörter; Blockchain belegt nur Geldfluss, Baum, Zeit
- [ ] Nils und Lukas haben gegengelesen, abgesendet vor 17:30

## Notfallkarten

1. **Windows blockiert web3** (`ImportError: DLL load failed … Anwendungssteuerungsrichtlinie`). Ursache: „Intelligente App-Steuerung“ sperrt eine Datei von bitarray, einem Baustein von web3 – bei Nils passiert ✅. Sofort Chat: `blockiert: web3 DLL`. **Sicherheitseinstellungen NICHT ausschalten.**
   - Ausweg 1, falls Ubuntu (WSL, ein Linux im Windows) da ist: im Ubuntu-Terminal in den Repo-Ordner unter `/mnt/c/…`, dann `python3 -m venv ~/.venvs/call-a-tree`, `~/.venvs/call-a-tree/bin/pip install web3==8.0.0 python-dotenv`, testen mit `~/.venvs/call-a-tree/bin/python crypto/adoption.py --dry-run`. Fehlt venv: `sudo apt install python3-venv`.
   - Ausweg 2: Du schreibst den Code in Grok Build und teilst ihn, Nils testet in seinem Ubuntu (WSL) unter `~/.venvs/call-a-tree`, wo web3 läuft ✅. Du prüfst seine Links im Browser.
2. **Kein Testgeld** („not enough test AVAX“). Ursache: Faucet noch nicht geholt oder Login klemmt. Solange Trockenlauf. Ab 13:45 **Plan B:** Die Funktion wirft, der Server speichert „pending“, die Urkunde erscheint ohne Link. Chat: `fertig: crypto (pending-Modus)`. Die Chance auf den Krypto-Preis sinkt – im Pitch offen sagen: „Signing works, sending needs testnet funds.“
3. **Faucet-Tagesdeckel erreicht** (40 AVAX für alle ✅). Ursache: andere Teams waren schneller. Nils fragt am Stand von Avalanche/Team1 oder Crypto Club Vienna nach Test-AVAX für unsere Adresse ⚠️. Nur mit Nils' Ja holt eine zweite Person mit eigenem Login. Sonst Plan B.
4. **RPC langsam** („ReadTimeout“). Ursache: öffentliche Adresse überlastet. Einmal neu versuchen; kein Beleg nach 15 s ist kein Fehler, der Link kommt trotzdem. Bleibt es langsam: bei dir und Nils `FUJI_RPC_URL=https://avalanche-fuji-c-chain-rpc.publicnode.com` ⚠️ ungeprüft.
5. **Nonce-Fehler** („nonce too low“, „replacement transaction underpriced“). Ursache: zwei Laptops senden gleichzeitig vom selben Wallet oder eine Transaktion hängt. 30 s warten, neu versuchen. Ab 13:50 sendet nur Nils.
6. **Explorer zeigt nichts.** Ursache: Snowtrace hinkt Sekunden hinterher. 30 s warten; `check_tx.py` fragt direkt das Netz. Ersatz: https://subnets-test.avax.network/c-chain/tx/<hash> ⚠️, zweiter Ersatz aus Deans Tests: https://build.avax.network/explorer/fuji/c-chain/tx/<hash> ⚠️ (beide ungeprüft; vorher einmal mit einem echten Hash testen).
7. **Schlüssel im Chat, Prompt oder Repo.** Sofort Nils sagen: Schlüssel verbrannt, neues Wallet, neues Testgeld. Kein force push (verboten).

## Streichliste (in dieser Reihenfolge)

1. NFT-Urkunde · 2. „Why blockchain“ im README (Text nur per Chat an Dean) · 3. `test_adoption.py` · 4. `check_tx.py` (Browser reicht) · 5. echte Überweisung → Plan B „pending“.
**Nie streichen:** Geheimnis-Prüfung · `send_adoption` mit Vertrags-Signatur (zur Not wirft sie nur) · Abgabe bis 17:30.

## Annahmen

- ✅ RPC, Chain-ID 43113, Link-Form `testnet.snowtrace.io/tx/<hash>`, Faucet (Login, 0,5 AVAX, 1× je 24 h, Deckel 40), Gas etwa 21.342 – geprüft 18.12.2026.
- ✅ Server speichert die Urkunde sofort, sendet im Hintergrund (eine Überweisung nach der anderen), fängt jeden Krypto-Fehler ab und trägt den Link nach (`backend/main.py`).
- ✅ Abgabe: GitHub-Login, öffentliches Repo, sieben Fragen plus 5–6 KI-Zusatzfragen (`hackathon-kontext.md`).
- ✅ Wallet auf Nils' Laptop angelegt, Schlüssel nur in seiner `.env`, Kontostand 12:50 noch 0. Bei Nils web3 8.0.0 in Ubuntu (WSL), getestet. Nils gibt dir den Schlüssel direkt nach der 13:00-Abstimmung.
- ⚠️ Firmen-Patenschaft ist Soll: Der Server übergibt `sponsor` als „Name (Firma)“, der Vertrag bleibt gleich.
- ⚠️ 7. Frage = KI-Modelle · Track · UTF-8-Knopf bei Snowtrace · Adress-Link-Form · Ersatz-RPC und Ersatz-Explorer · Richtlinie 2024/825 nicht selbst geprüft · Essen ab 13:00.
- ❓ GitHub-Namen · ob das Formular fremde Repos zeigt · Anmeldung für Crypto- und Mazed-Challenge · wann Testgeld kommt · ob Edgars Laptop dieselbe Sperre hat.
