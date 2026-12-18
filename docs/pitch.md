# Pitch and video

Demo address, same as `agent/buehne.md`: "Vienna University of Economics" leads to the ginkgo on Südportalstraße. Fallback if that fails: Argentinierstraße 20.

## Pitch, 3 minutes, English

Dean speaks. Lukas talks to the tree. Nils runs the laptop.

**[0:00 Dean]** Vienna has over 230,000 city trees. Every one is in an open city register: species, when it was planted, size. Nobody ever talks to them. Today, they talk back.

**[0:15 Dean]** Hot, dry summers are hard on city trees, and young ones suffer first. The city needs people who water, report damage, and donate. Melbourne once gave its trees email addresses, and people sent them over 3,200 emails. Personality makes people care. So we gave Vienna's trees a voice and eyes.

**[0:35 Dean]** Call a Tree is a voice-and-vision agent. You say where you are, the real tree next to you answers, it sees what your camera shows, and you can adopt it, as a person or for your company. Let's try. Please name any street in Vienna, with a house number.

**[0:50 Live]** Lukas: "Hi tree, I'm at the Vienna University of Economics." The tree answers with real data. The map jumps to the ginkgo on Südportalstraße. Lukas shows a ginkgo leaf: "Is this one of yours?" Then: "I'd like to adopt you. I'm Lukas, ten euros." The certificate appears. Nils opens the transaction link.

If the company path works, Lukas adds: "…for my company, Acme, fifty euros." Dean then shows Impact proof.

Fallback address: Argentinierstraße 20. If the call sticks for more than 20 seconds, Dean says: "Percept-1 is in beta. Here is the same flow recorded an hour ago." Start the video.

**[2:05 Dean]** Why an agent? No buttons, no forms. From one spoken sentence it decides alone: when it has a real address, which tree it is, what personality fits, what it sees, and whether an adoption is valid. It confirms before it calls the chain, and if the chain is slow, it says so.

**[2:25 Dean]** Why a chain? Companies fund, citizens care, the chain proves it. A company that funds the care of street trees gets a public proof per tree: payment, tree number, time.

**[2:40 Dean]** Honest limits: German voice calls today, English web UI. Testnet play money. The chain proves the money, not that the tree thrives. The camera is the model's impression, not a diagnosis. We are not an official city service. Call a Tree. Vienna's trees can talk now.

## Video script, 2 minutes, English

Film the phone and the laptop together. Laptop shows `index.html?stage=1`. Lukas uses `talk.html`.

| Time | Picture | Sound |
|---|---|---|
| 0:00–0:05 | Lukas with a phone, in front of the laptop | Lukas: "This is Call a Tree. Let's talk to a real tree in Vienna." |
| 0:05–0:30 | The call, then the map | Lukas: "Hi! I'm at the Vienna University of Economics." The tree answers. The marker jumps to the ginkgo on Südportalstraße. |
| 0:30–0:50 | A ginkgo leaf in front of the camera | Lukas: "Is this one of your leaves?" The tree reacts. |
| 0:50–1:20 | Certificate, then the explorer | Lukas: "I'd like to adopt you. I'm Lukas, ten euros." Then: "Yes." Nils opens the link. |
| 1:20–1:45 | Stage view and Impact proof | Dean: "Percept-1 by Mazed hears, speaks, and sees through LiveKit. It calls two tools: find_tree searches Vienna's open register of over 230,000 city trees, adopt writes the sponsorship to the Avalanche Fuji testnet. Companies fund, citizens care, the chain proves it." |
| 1:45–2:00 | The team | Dean: "Limits: German voice calls today, testnet play money. Built in six hours with Grok Build and Claude Code. Call a Tree." |

If the certificate stays pending, leave it and say so. Do not call it a climate claim.

## Jury Q&A

Six hard questions. Two sentences each.

1. **Who pays?** Nobody yet. Our hypothesis: local companies want a checkable local proof, and districts that already run tree sponsorships might pay for the service. Next step: a small pilot with one company or one district.
2. **Is this carbon offsetting?** No. It funds the care of specific street trees. The chain proves payment, tree number, and time, nothing more.
3. **Why not Sag's Wien or Gieß den Kiez?** We do not replace them. We add a voice-and-vision layer that turns a spoken street and a camera view into a real tree id and a sponsorship proof you can check.
4. **Why a chain instead of a database?** A company or a citizen can check the record without trusting our database. Each sponsorship keeps a public transaction hash.
5. **How do you prevent hallucinations?** Tree facts come only from Vienna's open register. The agent does not invent a condition for the tree. A demo fallback and a pending transaction are said out loud.
6. **What about privacy?** The instructions forbid comments on faces. The testnet note stores a first name only. A data protection impact assessment is required before any real pilot.
