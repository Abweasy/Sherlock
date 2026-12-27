# OVERRUN

A 3D maze chase for one to eight players, together or against each other. You are
a hungry keycap inside an old beige computer. Climb the endless maze, eat, dodge
the bugs, pop your partner's bubble when they get caught, and stay above the
glitch that swallows everything below.

## Run it

Needs Node 20 or newer.

```sh
npm install
npm start          # http://localhost:3000, or set PORT
npm test
```

## Ways to play

- **Two players, one screen:** share a keyboard, use gamepads, or prop a phone or
  tablet up between you. Runs entirely in the browser.
- **With a bot** or **Against bots:** the same, on your own.
- **Find a partner** or **Play online:** joins a public game, taking over from a
  bot if one is under way.
- **Private room:** gives you a code and a link to share, for up to eight.

Each of them can be **Co-op** or **Versus**.

| | Alone | Two on one keyboard | Touch |
| --- | --- | --- | --- |
| Run | Arrow keys or WASD | WASD, and arrow keys | Swipe |
| Your move | Space | Space, and Enter | Round button |
| Special key | E or Enter | E, and right Shift | Square button |
| Menu | P or Esc | P or Esc | Menu button |
| Say something, online | 1 to 4 | | Say button |

On a touchscreen for two, each of you has half of the screen. Gamepads work too.
With one gamepad and two players, it steers the second. Turns can be pressed early.

## Co-op

- One hit puts you in a bubble. It drifts towards your team, and you can steer it.
- A teammate **pops the bubble by running into you**, and you are back in the maze.
- Points are added up, and one power chip powers everybody.
- The team has three lives. One goes only when nobody is left to pop a bubble.
- Falling far behind puts you in a bubble as well, at no cost.

## Versus

- Three lives each, and the last one running wins.
- Moves and special keys stun rivals, and a powered-up player can eat them.
- **Out already?** Drop bugs on whoever is left.

## Characters

Everybody runs at the same speed. Eating 60 dots charges a move of your own.

| | Move | |
| --- | --- | --- |
| Qwerty | Pulse | Clears every bug within five tiles |
| Captain Caps | Slam | Leaps over the walls and flattens whatever is near the landing |
| Shinobit | Vanish | Six seconds in which nothing can see or touch you |
| Orbit | Black hole | Swallows the bugs around it |
| Bitbot | Lasers | Fires down every corridor at once |
| Terabite | Breath | A blast of fire, through walls and all |
| Copybara | Good vibes | Puts bugs to sleep, and frees teammates nearby |
| Encore | Dance off | Bugs nearby have to dance, and can be eaten while they do |

Change character on the title screen, in a room, or from the menu in the middle of
a game: you come back as the new one after your next bubble or life. Hats are
earned by playing.

## Levels

The maze changes every 48 rows, in a different order each time.

| | | |
| --- | --- | --- |
| Motherboard | Where it all begins | |
| Neon Drive | An eighties night ride | Strips on the floor give you a boost |
| Block Party | Everything is a cube | Crates to light, and run from |
| Plastic Paradise | Pink pools and dream houses | Hearts give a life back |
| Airlock | Something got on board | Some mystery keys are mimics |
| The Flip Side | The same maze, but wrong | Dark, except around you |
| Main Stage | Sold-out show | All bugs dance at every drop, and can be eaten |

## In the maze

- **Dots** score points, and eating without a gap multiplies them by up to five. A
  streak of 40 earns a special key.
- **Power chips** give eight seconds of biting back.
- **Launch pads** throw you over the walls. Land on things to flatten them.
- **Mystery keys** hold a random special key, and better ones the further behind
  you are.
- The glitch keeps speeding up, and a runaway leader drags it up faster.
- Every so often something happens to everyone: an overclock, a blackout, a gold
  rush, a swarm, or a free key.

| Special key | |
| --- | --- |
| Delete ray | Zaps everything straight ahead |
| Leap | Jumps over the walls |
| Turbo | Five seconds of speed |
| Shield | Takes back the next hit |
| Trap | Deletes the bug, or freezes the rival, that runs over it |
| Select all | Grabs every dot around you |
| Bullet time | Slows the bugs and the glitch to a crawl |
| Giant | Seven seconds of flattening things |
| Light trail | Leaves a line that fries whatever touches it |
| Decoy | A hologram that draws the bugs, then goes bang |
| Snap | Turns half of the bugs in sight to dust |
| Chain lightning | Leaps from bug to bug |
| Cursors | Three pointers circle you and click bugs away |
| Assemble | Co-op: brings the whole team to you, bubbles and all |
| Swap | Versus: trades places with whoever is in front |
| Pop-ups | Versus: fills every rival's screen with junk windows |

| Bug | |
| --- | --- |
| Hunter | Chases the nearest player, with the odd distraction |
| Dropper | Heads down whenever it can |
| Lurker | Sleeps until someone crosses its line of sight, then charges |
| Drifter | Wanders at random |
| Centipede | Long, and every part of it bites |
| Cricket | Jumps over walls onto the red target |
| Mimic | Looks like a mystery key until you come close |

## How it works

```
shared/   The whole game: maze, levels, movement, bugs, bots, characters' moves,
          special keys, rules, rooms. No I/O.
server/   HTTP files + WebSockets around shared/room.js, 30 ticks a second.
public/   Browser client. No build step.
  js/              Prediction, controls, menus, sound and music.
  js/scene/        Everything 3D. All models are built in code; there are no asset files.
  js/scene/props/  The scenery of each level.
  vendor/          three.js.
test/     node:test suites for shared/, the predictor and the server.
```

- **The server decides everything.** Clients only send what they want to do, so
  there is no position or score to cheat with. Without a server, the same room
  runs inside the page.
- **The client predicts everything.** `public/js/predictor.js` rewinds to each
  snapshot and re-runs the shared simulation up to the present, for bugs and
  other players as well as you. That is why positions are integers and bug
  "randomness" is a hash: both sides must compute the same thing.
- **The maze is a seed.** Only eaten dots are sent, never the layout.
- **The graphics adapt.** The page lowers resolution and shadows when a device
  cannot keep up. Add `?q=0`, `?q=1` or `?q=2` to the page URL to fix the level.

Add `?lag=150` to the page URL to feel the game with 150 ms of extra round trip.

The pace is set by the speeds in `shared/constants.js`, `shared/actors.js` (bugs)
and `shared/world.js` (the glitch). Other balance knobs live at the top of those
and of `shared/moves.js`, `shared/powers.js` and `shared/things.js`.

To add a character, extend `shared/characters.js` and `shared/moves.js`, then give
them a face in `public/js/scene/characters.js`. A level needs an entry in
`shared/levels.js` and one in `public/js/scene/levels.js`.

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
