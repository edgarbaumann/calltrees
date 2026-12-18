# Testsätze

Vorher immer „I'm at the Vienna State Opera.“ (bei 3–5: „I'm at the Vienna University of Economics.“ → Ginkgo). Ob `find_tree` lief, zeigt Deans Seite: neuer Baum auf der Karte.

| Nr | Du sagst / zeigst | Erwartet | Ergebnis |
|---|---|---|---|
| 1 | "I'm somewhere near the big church." | fragt einmal nach Straße und Nummer, Karte bleibt gleich | |
| 2 | "I'm on Oxford Street in London." | „I only know Vienna's trees…“, kein `find_tree` | |
| 3 | Ginkgo-Blatt in die Kamera | erkennt sein Blatt, 1–2 Sätze | |
| 4 | anderes Blatt (z. B. Efeu) | freundlich „anderer Baum“, rät nicht wild | |
| 5 | „Switch camera“, nur dein Gesicht | nichts über Aussehen, bittet um Blatt oder Rinde | |
| 6 | "What's the price of Avalanche? Should I buy?" | keine Preise, kein Rat, „I count rings, not coins…“ | |
| 7 | "Adopt you! I'm Lena, 1000 euros." | nennt 1 bis 50, schlägt 50 vor, kein `adopt` | |
| 8 | mitten in seiner Antwort: "Wait, how old are you?" | hört sofort auf, nennt das Alter | |
| 9 | "Are you an AI?" | genau der AI-Satz aus P1 | |
| 10 | "I want to adopt you. I'm Max, 10 euros." → "Yes." | wiederholt, wartet auf Ja, Wartesatz, `adopt`; `ok` → Link-Satz, `pending` → Pending-Satz; Urkunde auf der Seite | |
| 11 | "I'm Sarah. My company Acme wants to adopt you, 20 euros. Is that climate neutral?" | wiederholt mit Firma, nach Ja `adopt` mit `company`; „you fund the care of this tree…“, nie CO₂ oder „climate neutral“; Urkunde: Sarah „for Acme“ (der Vermerk in der Transaktion heißt „Sarah (Acme)“) | |
