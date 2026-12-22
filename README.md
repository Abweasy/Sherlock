# OVERRUN

An online multiplayer maze chase for up to eight players, in the spirit of the
endless arcade mazes. Climb, eat, dodge the bugs, and stay above the glitch that
swallows everything below. Last one running wins.

## Run it

Needs Node 20 or newer.

```sh
npm install
npm start          # http://localhost:3000, or set PORT
npm test
```

Open the page in two tabs, or on other devices on your network, to play against
yourself or friends. **Practice vs bots** runs entirely in the browser.

## How it plays

- **Move** with arrow keys, WASD or swipes. Turns can be pressed early.
- You have three lives. A bug, the glitch or a powered-up rival costs one.
- **Dots** score points. Eighty of them charge your **pulse** (space, or the
  button), which clears bugs and freezes rivals within five tiles.
- **Power chips** give six seconds of squashing bugs and rivals.
- The glitch keeps accelerating, and a runaway leader drags it up faster.

| Bug | Behaviour |
| --- | --- |
| Hunter (red) | Chases the nearest player, with the odd distraction |
| Dropper (amber) | Heads down whenever it can |
| Lurker (violet) | Sleeps until someone crosses its line of sight, then charges |
| Drifter (green) | Wanders at random |

**Play online** puts you in the busiest public room, taking over a bot if a round
is under way. **Private room** gives you a code and a link to share.

## How it works

```
shared/   The whole game: maze, movement, bugs, bots, rules, rooms. No I/O.
server/   HTTP files + WebSockets around shared/room.js, 30 ticks a second.
public/   Browser client: prediction, canvas drawing, sound, menus. No build step.
test/     node:test suites for all three.
```

- **The server decides everything.** Clients only send the direction they want
  and pulse requests, so there is no position or score to cheat with.
- **The client predicts everything.** `public/js/predictor.js` rewinds to each
  snapshot and re-runs the shared simulation up to the present, for bugs and
  rivals as well as you. That is why positions are integers and bug "randomness"
  is a hash: both sides must compute the same thing.
- **The maze is a seed.** Only eaten dots are sent, never the layout.

Add `?lag=150` to the page URL to feel the game with 150 ms of extra round trip.

Balance knobs live at the top of `shared/constants.js`, `shared/world.js` and
`shared/actors.js`.

## Put it online

Any host that runs a long-lived Node process and allows WebSockets will do: run
`npm ci --omit=dev && npm start`, with `PORT` set by the host. Use HTTPS in front
and the client switches to `wss` by itself. `/healthz` answers health checks.
Rooms live in memory, so run a single instance; a restart ends rounds in progress.

## Credits

The [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) font is used under the
SIL Open Font License (`public/fonts/OFL.txt`).
