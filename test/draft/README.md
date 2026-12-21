# Draft Night (test site)

A draft-night show for the Dynasty PPR league: pre-draft meetings, a weighted lottery and a live draft on a 3D stage.

This folder is a **test copy**. It is not linked from the Group Parlay app and does not touch its files or its Firebase data. Once the repo's main branch has it, the test home screen is at `/group-parlay/test/` and this app is at `/group-parlay/test/draft/`.

The show is saved in the browser that runs it. When Keegan turns on the broadcast in Setup, everyone can watch the lottery live at `test/draft/?watch` (section `draft` of `firestore.rules`).

The draft itself is a separate page, `test/room/`: a plain draft room where each person signs in and picks from their own phone (section `draftroom` of `firestore.rules`). The commissioner opens the room from the device that ran the lottery, which copies in the teams, the lottery order, traded picks and the player list.

| File | What it is |
|---|---|
| `index.html` | The app: setup, meetings, lottery, draft, results, broadcast graphics |
| `stage.js` | The 3D stage, cameras and draft board |
| `people.js` | The characters and how they move |
| `assets/` | Character models, motion data and the stage backdrop |
| `vendor/` | three.js (3D library) |

The character models are free for non-commercial use.
