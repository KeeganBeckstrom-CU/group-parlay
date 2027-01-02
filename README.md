# Group Parlay

The crew (Keegan, Brady, Cooper, Ashton, Devin, Zach, Ryan, Will, Randy and Jake) signs in and votes on every NFL game. The majority side of each game becomes a leg of the week's group parlay.

**Games and results update by themselves.** A GitHub job wakes every 5 minutes but only contacts ESPN's public scoreboard when there's something to do:
- **After games:** once a game is 3 hours past kickoff, it checks every 5 minutes until the final score is in, then marks the winner.
- **Once a day:** around 6 AM Eastern it picks up next week's games and any time changes.

It doesn't track live, in-progress scores. GitHub only runs a 5-minute schedule every few hours in practice, so the app also asks ESPN directly for any game that has kicked off but isn't final in `games.json` yet, and shows live and final scores on that phone right away. On Tuesdays it also refreshes team records and each team's top 3 players on offense and defense.

## How it fits together

| Piece | Job |
|---|---|
| GitHub Pages | Hosts the website (free) |
| GitHub Actions | Runs the update job (`.github/workflows/update.yml`) |
| Firebase | Stores profiles and votes |

## Files

| File | What it is |
|---|---|
| `index.html` | The app |
| `firebase-config.js` | Connection to your Firebase project |
| `firestore.rules` | Database security rules (pasted into Firebase) |
| `games.json` | Schedule and results, written by the update job |
| `teams.json` | Team records and top players, written by the update job |
| `scripts/update.mjs` | The update job |

## Running the job by hand

On GitHub, go to **Actions → Update games and publish site → Run workflow**. Tick **Re-check the schedule now** to pick up schedule changes right away, or **Also refresh team records and top players** to pull fresh stats.

## Good to know

- Results usually show up 5–10 minutes after a game ends. GitHub sometimes runs timed jobs a few minutes late.
- Votes lock **Sunday at 12:45 PM Eastern**, 15 minutes before the 1 PM games. Games that kick off earlier (Thursday night, London) lock at their own kickoff. They count toward the leaderboard but aren't on the parlay slip.
- The site has three tabs: **Vote**, **Leaderboard** (each person's record by week and overall, plus slip history) and **Parlay Slip** (projected until the lock, then locked and graded as games finish).
- If the majority pick ties its game, that leg counts as a push and doesn't bust the slip.
- A tied vote between friends keeps that game off the slip until someone breaks the tie.
- **Spread weeks:** Keegan can switch any week from **Straight up** to **Against the spread** with the switch above the games, up until that week's first kickoff. In a spread week every pick, slip leg and leaderboard result is graded against the line, and landing right on the number is a push. Lines come from ESPN with the daily update and freeze when each game locks for voting. A game with no line grades straight up. The switch needs the `settings` rule in `firestore.rules` pasted into Firebase.
- **Underdog weeks:** `DOG_WEEKS` in `index.html` turns a week's games from Sunday's lock on into an underdog pick: each person picks up to that many underdogs (+ money by moneyline; the team getting points if there's no moneyline), favorites can't be picked, the most-picked underdogs make the slip (a tie for a spot goes to the smaller underdog), and those games don't count toward the leaderboard. Week 12 of 2026 is set to 3.
- **Signing in:** tap your name. The first time, you enter a one-time invite code from Keegan and create a 4-digit PIN; after that, you enter the PIN on any new device. Each device remembers who you are. Only these 10 names exist; nobody can create other profiles.
- **Invite codes:** on Keegan's signed-in phone, each name in The Crew list has a code button. Tap it, then tap the code to copy it and text it to that person. A code works once. To make another for the same name, reload the page first.
- **Forgot a PIN, or a name is locked:** make that name a new code the same way. That unlocks it, and the code sets a new PIN. The old PIN keeps working until then.
- **Wrong PINs:** after 5 wrong tries in a row a name locks for 15 minutes, after 10 for an hour, then for a day after every 5 more. Devices already signed in aren't affected.
- **If Keegan is locked out with no signed-in device:** in Firebase, open **Firestore Database → Data**, delete `tries/keegan`, and if the PIN is forgotten too, add a document `invites/keegan` with a text field `code` holding 8 capital letters or numbers. Use that code in the app.
- **App updates:** open copies of the site check for a new version every couple of minutes and whenever they come back to the screen, then reload themselves. When you change `index.html`, bump `APP_VERSION` near the top of the script so they pick it up.
- **Changing the crew:** the names are listed in `index.html` (`ROSTER`) and `firestore.rules` (`roster()`); both need updating.
- ESPN's scoreboard isn't an official public API. If it ever changes, the job will log an error under **Actions**, and the site keeps working with the last saved results.

## Site layout (Dec 2026)

- `index.html` is the home screen ("Pick a room"): Join Lottery, Draft Room, Group Parlay.
- `parlay/index.html` is the Group Parlay app. It uses `<base href="../">`, so its data files stay at the repo root.
- `draft/` is the lottery show (`draft/?watch` is the phone view) and `room/` is the phone draft room.
- Change `APP_VERSION` in `index.html` and `parlay/index.html` with every change, so open apps reload themselves.
