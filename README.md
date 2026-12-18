# Call a Tree

**Vienna's trees can talk now. Point your phone at one.**

Say where you are in Vienna. The real street tree next to you answers from the city's open tree register, looks at a leaf through your camera, and can be adopted on the Avalanche Fuji testnet. The live page shows the tree, the certificate, and a public proof.

Built at the Grok Build Hackathon Vienna, 18 Dec 2026.

Demo video (2 min): [INSERT YOUTUBE LINK BEFORE 17:00]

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

- Percept-1 voice and vision agent, English only, through LiveKit.
- `find_tree` against Vienna's open tree register.
- `adopt` on the Avalanche Fuji testnet, including an optional company name.
- Live web map with the current tree and nearby trees coloured by planting year (`web/index.html`).
- Interactive Vienna tree explorer (`web/explore.html`) across all 23 districts, veteran trees planted before 1900, and live zoom-in register view.
- "What the agent did" log, adoption certificates, and a beamer view at `?stage=1`.
- Company Impact proof with a JSON audit download. Testnet play money only.

## Planned

- Real funding and payment rails.
- Direct routing to City of Vienna departments (MA 28 for street trees, MA 42 for parks).
- Damage reports via the camera.
- NFT certificates.

## Business model and honest status

Companies fund, citizens care, the chain proves it. A company funds the care of specific street trees and gets a public proof per tree: payment, tree number, and time, plus a JSON file it can keep.

Honest status: nobody pays yet. The next step is a small pilot with one Vienna company or one district that already runs a tree sponsorship programme.

## Honest limits

- English only today.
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
- **Stage:** `web/index.html` polls `/api/state` every 2 seconds. On port 5500 it reads `web/sample.json` instead.

## Built with Grok Build and AI tools

Claude Code built the FastAPI server and the voice-agent skeleton (role A). Grok Build built the web stage and Impact proof (role C), the tree personality and stage script (role B), and the Avalanche Fuji adoption module (role D). Business research drafts by AI agents, reviewed by the team. Shared rules live in `AGENTS.md`, the data contract in `docs/vertrag.md`, and the best prompts in each `prompts.md`.

## Team

- Nils (`@nilsvonchossy-arch`) – backend and agent
- Lukas (GitHub handle not confirmed yet) – voice and stage script
- Dean (`@Petertt1`) – web stage, pitch, and video
- Edgar (`@edgarbaumann`) – crypto and submission

## Run it

See `docs/setup.md` for each role and `docs/vertrag.md` for the data contract.

The stage alone, with sample certificates:

```bash
cd web && python3 -m http.server 5500
```

Open `http://localhost:5500`. Beamer: `http://localhost:5500/?stage=1`.

## Data and licences

Data: City of Vienna – data.wien.gv.at (CC BY 4.0). Map tiles and address search: © OpenStreetMap contributors (Nominatim). Map library: Leaflet 1.9.4.
