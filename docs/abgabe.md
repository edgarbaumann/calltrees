# Abgabe (C bei 3 Personen, D bei 4)

https://cursor.julianschmidt.cv/submit · bis 18:00 · Repo muss öffentlich sein

Hinweise: Antworten englisch. Nichts absenden vor 17:20. Video-Link kommt von Dean. Frage 7 noch wörtlich aus dem Formular übernehmen.

1. Project name (max. 60):
Call a Tree – Vienna's street trees talk back
(45)

2. One-sentence description (max. 140):
Talk to any street tree in Vienna: it sees your camera, knows its real data and lets you adopt it on Avalanche testnet.
(119)

3. Track:
Web3 & beyond

4. Team members + GitHub handles:
Nils – nilsvonchossy-arch
Lukas – lukaskraussvienna-design
Dean – Petertt1
Edgar – edgarbaumann

5. What does it do, and how does it work? (max. 1,000):
You say where you are in Vienna. Percept-1 calls find_tree: the address is geocoded and the nearest real tree comes from Vienna's open register of over 230,000 street trees. The tree speaks those facts and reacts to the camera, for example a leaf. To adopt it, you give a name, an optional company, and an amount. adopt writes one Fuji testnet transaction; the page shows a certificate with a public explorer link, or "pending" if the send is still running. Companies fund, citizens care, the chain proves it. This is play money on a testnet. The chain records who paid how much for which tree and when. It does not prove that the tree thrives. Real funds are planned, not built. Data: City of Vienna – data.wien.gv.at (CC BY 4.0).

6. Video link (2 min):

7. AI models:
Percept-1 (Mazed), and the model used inside Grok Build.

## Notes for the extra questions

The agent decides on its own when to call a tool. It asks for a Vienna address, then calls find_tree, and speaks only the facts in that result. It calls adopt only after the visitor confirms name and amount. It does not invent tree data and it does not comment on faces.

Tools: find_tree (address search plus the Vienna tree register) and adopt (one Fuji testnet transaction, explorer link or pending).

We used Grok Build with AGENTS.md, the role plans and prompts.md. Each of us ran one or two agents in our own folder. The web page, the tree's personality and the blockchain part were built in Grok Build.

Planned, not built: real funds (today is play money) and an NFT certificate.
