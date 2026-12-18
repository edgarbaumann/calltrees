# Call a Tree

**Vienna's trees can talk now. Point your phone at one.**

Say where you are, and the real street tree next to you answers: its species, age and size come live from Vienna's open tree register (over 230,000 trees). Show it a leaf with your camera and it reacts. Adopt it, and the sponsorship is written to the Avalanche Fuji testnet with a public link.

Built at the Grok Build Hackathon Vienna, 18 Dec 2026.

## Works now
- _(role C fills this in during the day: only what really runs)_

## Planned
- _(role C)_

## How it works
- **Voice + vision agent:** Percept-1 (Mazed) via LiveKit, English only, decides which tree you mean, speaks as that tree, reacts to the camera, calls tools.
- **Tools:** `find_tree` (address → nearest real tree) and `adopt` (sponsorship on Avalanche Fuji).
- **Server:** FastAPI (`backend/`), serves the web page and `/api/state`.
- **Web page:** map, tree profile, adoption certificate (`web/`).

## Run it
See `docs/setup.md` (setup per role) and `docs/vertrag.md` (data contract).

## Team
- _(names and GitHub handles)_

## Data
Data: City of Vienna – data.wien.gv.at (CC BY 4.0). Address search: © OpenStreetMap contributors (Nominatim).
