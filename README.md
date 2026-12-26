# OVERRUN

An online multiplayer maze chase in 3D, for up to eight players. You are a hungry
keycap inside an old beige computer. Climb the endless maze, eat, dodge the bugs,
and stay above the glitch that swallows everything below. Last one running wins.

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

| | Keyboard | Touch |
| --- | --- | --- |
| Move | Arrow keys or WASD | Swipe |
| Pulse | Space | Pulse button |
| Special key | E or Enter | Key button |
| Say something | 1 to 4 | Say button |

Gamepads work too. Turns can be pressed early.

- You have three lives. A bug, the glitch or a powered-up rival costs one.
- **Dots** score points, and eating without a gap multiplies them by up to five.
  Eighty charge your **pulse**, which clears bugs and freezes rivals nearby.
- **Power chips** give six seconds of biting bugs and rivals back.
- **Launch pads** throw you over the walls. Land on things to flatten them.
- **Mystery keys** hold a random special key, and better ones the further behind
  you are. A streak of 50 dots earns one as well.
- The glitch keeps accelerating, and a runaway leader drags it up faster.
- Every so often something happens to everyone: an overclock, a blackout, a gold
  rush, a swarm, or a free key.
- **Out already?** Drop bugs on whoever is left.
- Rounds end with a podium and awards, and playing well unlocks hats.

| Special key | |
| --- | --- |
| Delete ray | Zaps everything straight ahead |
| Leap | Jumps over the walls |
| Turbo | Four seconds of speed |
| Swap | Trades places with whoever is in front |
| Shield | Takes back the next hit |
| Pop-ups | Fills every rival's screen with junk windows |
| Trap | Freezes whoever runs over it |
| Select all | Grabs every dot around you |

| Bug | |
| --- | --- |
| Hunter | Chases the nearest player, with the odd distraction |
| Dropper | Heads down whenever it can |
| Lurker | Sleeps until someone crosses its line of sight, then charges |
| Drifter | Wanders at random |
| Centipede | Long, and every part of it bites |
| Cricket | Jumps over walls onto the red target |

**Play online** puts you in the busiest public room, taking over a bot if a round
is under way. **Private room** gives you a code and a link to share.

## How it works

```
shared/   The whole game: maze, movement, bugs, bots, powers, rules, rooms. No I/O.
server/   HTTP files + WebSockets around shared/room.js, 30 ticks a second.
public/   Browser client. No build step.
  js/         Prediction, controls, menus, sound and music.
  js/scene/   Everything 3D. All models are built in code; there are no asset files.
  vendor/     three.js.
test/     node:test suites for shared/, the predictor and the server.
```

- **The server decides everything.** Clients only send what they want to do, so
  there is no position or score to cheat with.
- **The client predicts everything.** `public/js/predictor.js` rewinds to each
  snapshot and re-runs the shared simulation up to the present, for bugs and
  rivals as well as you. That is why positions are integers and bug "randomness"
  is a hash: both sides must compute the same thing.
- **The maze is a seed.** Only eaten dots are sent, never the layout.
- **The graphics adapt.** The page lowers resolution and shadows when a device
  cannot keep up. Add `?q=0`, `?q=1` or `?q=2` to the page URL to fix the level.

Add `?lag=150` to the page URL to feel the game with 150 ms of extra round trip.

Balance knobs live at the top of `shared/constants.js`, `shared/world.js`,
`shared/powers.js` and `shared/actors.js`.

## Put it online

Any host that runs a long-lived Node process and allows WebSockets will do: run
`npm ci --omit=dev && npm start`, with `PORT` set by the host. Use HTTPS in front
and the client switches to `wss` by itself. `/healthz` answers health checks.
Rooms live in memory, so run a single instance; a restart ends rounds in progress.

## Credits

- [three.js](https://threejs.org), MIT license (`public/vendor/three/LICENSE.txt`)
- [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) and
  [Jersey 25](https://github.com/scfried/soft-type-jersey), SIL Open Font License
  (`public/fonts/`)
