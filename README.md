# Call a Tree

**Watch this first (48 seconds, English).** [Trailer](web/trailer.mp4)

Then open the live page: [calltrees.vercel.app](https://calltrees.vercel.app)

You phone a street tree in Vienna. Percept-1, by Mazed, picks up over LiveKit. It hears you, looks through the phone camera, and decides on its own when to call a tool. The film is that call. What comes out the other end is a real tree from the city's register, speaking as itself, and a public sponsorship record anyone can check.

Built at the Grok Build Hackathon Vienna, 18 Dec 2026.

## What the agent does

| The agent decides | What you get |
|---|---|
| Whether the place you named is clear enough to search. | `find_tree` turns a street, house number, or landmark into the nearest tree in Vienna's open register (Nominatim, then the city register). It answers with the species, street, district, year planted, size, and distance. If the place is unclear, it asks again. |
| Which tree it becomes, from those register facts. | It speaks as that tree. The personality comes from the species and the year planted, not from an invented biography. |
| What the camera shows. | Hold up a leaf or the bark. It says what it sees. That is an impression, not a health check and not a measurement. |
| Whether it needs one fact the register does not have. | `lookup` fetches one short public botanical answer. `city_page` reads one public page on wien.gv.at about the street. It keeps the source and does not invent a number. |
| Whether a sponsorship is complete. | It asks for a first name, an amount from 1 to 50 euros, and a clear yes. A company name is optional. Only then does it call `adopt`. |

## The sponsorship, on a test chain

`adopt` is the onchain step. It is play money on the Avalanche Fuji testnet, not a payment to the city and not a purchase of the tree.

- The certificate appears on the live page at once: sponsor, tree, amount, and time. A company is stored with the gift, so the impact board can list who funded the care of how many street trees.
- In the background the server sends one Fuji transaction. A fixed 0.001 test AVAX moves from the project wallet back to itself. The euro amount is only text in the public note, together with the tree number and the sponsor.
- When Fuji accepts it, the certificate links to Snowtrace. Until then the page says pending. Anyone can open the link and read the note. No account on our side is required.
- The city still owns the tree. Several people may sponsor the same tree. Nothing is leased, sold, or reserved.
- The chain proves the record: payment, tree number, and time. It does not prove that the tree is healthy, watered, or that this offsets CO2.

## After the call

The live page shows the tree on the map, the certificate, and the company proof with its Snowtrace links. `?stage=1` is the same proof, large, for a projector.

Data: City of Vienna – data.wien.gv.at (CC BY 4.0). Addresses and the map: © OpenStreetMap contributors. This is not a City of Vienna service.

## The problem

Vienna maintains over 393,000 documented trees, including over 99,000 street trees. Around 150 staff and 50 watering trucks deliver roughly 400,000 liters of water per day. Young trees without automatic irrigation must be watered by hand for four years (wien.gv.at/umwelt/stadtbaeume).

Vienna publishes about 234,000 entries in its open tree register (WFS `ogdwien:BAUMKATOGD`, queried 18 Dec 2026, including park trees). Citizens still have no personal connection to the tree outside their door.

## What the agent decides autonomously

| Step | What the agent decides alone |
|---|---|
| Trigger | A spoken Vienna address or landmark, plus an optional camera frame. |
| Address | Whether the place is clear enough to call `find_tree`, or whether to ask once for the street. |
| Identity | Which real tree it becomes, and a personality drawn from species and planting year. |
| Camera | What a leaf or bark looks like. It does not comment on faces. |
| Adoption | Whether a first name, optional company, an amount from 1 to 50 euros, and a clear yes are present before it calls `adopt`. |
| Fallback | It says so when the register is slow (demo tree) or the testnet link is still pending. |

## Architecture

```mermaid
flowchart LR
  Browser["Browser talk.html"] --> LiveKit
  LiveKit --> Percept["Percept-1 Mazed"]
  Percept --> API["FastAPI backend"]
  API --> Nominatim
  API --> WFS["Vienna tree register"]
  API --> Fuji["Avalanche Fuji"]
  API --> Stage["Live map and Impact proof"]
```

## Works now

- Percept-1 voice and vision agent (German voice calls) through LiveKit (`web/talk.html`).
- `find_tree` against Vienna's open tree register, plus `find_pothole` (OpenStreetMap rough roads), `lookup`, and `city_page`.
- `adopt` and `fix_pothole` on the Avalanche Fuji testnet, including optional company sponsorships, accounts, and batch sponsorships.
- Interactive 3D Vienna map (`web/live.html`, redirected from `web/index.html`) using MapLibre GL JS + OpenFreeMap 3D buildings + a procedural Three.js 3D hero tree, with a 2D/3D toggle, 360° rotation, fullscreen mode, and 230,330+ selectable trees indexed in a Web Worker.
- Tree-ring cross-section certificates (growth rings scaled to tree age, up to 40 rings), "Top sponsors" leaderboard (testnet play money only), "What the agent did" log, and a projector view at `?stage=1`.
- Company Impact proof with a downloadable JSON audit record. Testnet play money only.

## Planned

- Real funding and payment rails.
- Direct routing to City of Vienna departments (MA 28 for street trees, MA 42 for parks).
- Damage reports via the camera.
- NFT certificates.

## Business model and honest status

Companies fund, citizens care, the chain proves it. A company funds the care of specific street trees and gets a public proof per tree: payment, tree number, and time, plus a JSON file it can keep.

Honest status: nobody pays yet. The next step is a small pilot with one Vienna company or one district that already runs a tree sponsorship programme.

## Honest limits

- German voice calls today (web interface in English).
- Avalanche Fuji testnet play money. No real funds.
- The chain proves payment, tree number, and time. It does not prove that the tree is doing well.
- The register has no health or moisture data. The tree reports the planting year ("has stood here since…") and never claims to be unwell.
- Camera reactions are the model's impression, not a botanical diagnosis.
- Federal gardens (Schönbrunn, Belvedere, Augarten, Burggarten, Volksgarten) are not in the municipal street-tree register.
- A data protection impact assessment is required before any real pilot. This is not an official City of Vienna service.

## How it works

- **Talk page:** browser camera and microphone through LiveKit (`web/talk.html`).
- **Tools:** `find_tree` (Nominatim, then the nearest tree) and `adopt` (a small Fuji transfer with a public note).
- **Server:** FastAPI in `backend/`. It serves the site and `/api/state`.
- **Stage:** `web/live.html` (default from `web/index.html`) polls `/api/state` every 2 seconds. On port 5500 it reads `web/sample.json` instead.

## Built with Grok Build and AI tools

Claude Code built the FastAPI server and the voice-agent skeleton (role A). Grok Build built the web stage and Impact proof (role C), the tree personality and stage script (role B), and the Avalanche Fuji adoption module (role D). Business research drafts by AI agents, reviewed by the team. Shared rules live in `AGENTS.md`, the data contract in `docs/vertrag.md`, and the best prompts in each `prompts.md`.

## Team

- Nils (`@nilsvonchossy-arch`) – backend and agent
- Lukas – voice and stage script
- Dean (`@Petertt1`) – web stage, 3D map, pitch, and video
- Edgar (`@edgarbaumann`) – crypto and submission

## Run it

See `docs/setup.md` for each role and `docs/vertrag.md` for the data contract.

The stage alone, with sample certificates:

```bash
cd web && python3 -m http.server 5500
```

Open `http://localhost:5500`. Beamer: `http://localhost:5500/?stage=1`.

## Data and licences

Data: City of Vienna – data.wien.gv.at (CC BY 4.0). Map tiles, 3D buildings, and address search: OpenFreeMap & © OpenStreetMap contributors (Nominatim). 3D map & rendering libraries: MapLibre GL JS 5.5.0 and Three.js 0.169.0.
