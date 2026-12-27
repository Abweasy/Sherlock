// How each level looks, in the order of shared/levels.js: what its walls are
// made of and shaped like, what stands on them, what the floor does, and the
// light it is all in. The snippets of GLSL get `at`, the place in the world
// (x to the right, y up, z towards us), and helpers from material.js.
import * as motherboard from './props/motherboard.js';
import * as neon from './props/neon.js';
import * as blocks from './props/blocks.js';
import * as plastic from './props/plastic.js';
import * as airlock from './props/airlock.js';
import * as flipside from './props/flipside.js';
import * as stage from './props/stage.js';

/* ---- walls ---- */

// The parts of a wall that can have a colour of their own.
export const [FOOT, SIDE, EDGE, RIM, GROOVE, TOP] = [0, 1, 2, 3, 4, 5];
export const WALL_TOP = 0.565; // where things stand

/**
 * The outline of a wall, from the floor up and over. `face` is how far the wall
 * reaches from the middle of its tile. Each strip is a list of points: distance
 * in from the face, height, and part. A strip is smooth, and strips meet at a
 * crisp edge. The flat top begins where the last one ends. `corner` is how round
 * the corners are, if not as round as can be.
 */
const SHAPES = {
  moulded: {
    face: 0.26,
    strips: [
      [[0, 0, FOOT], [0.012, 0.16, SIDE], [0.018, 0.46, SIDE], [0.034, 0.53, EDGE], [0.066, 0.578, EDGE], [0.11, 0.6, RIM], [0.158, 0.6, RIM]],
      [[0.158, 0.6, RIM], [0.185, WALL_TOP, GROOVE]],
    ],
  },
  tower: {
    face: 0.28,
    corner: 0.07,
    strips: [
      [[0, 0, FOOT], [0, 0.035, FOOT]], [[0, 0.035, SIDE], [0, 0.55, SIDE]],
      [[0, 0.55, RIM], [0, 0.6, RIM]], [[0, 0.6, RIM], [0.05, 0.6, RIM]], [[0.05, 0.6, GROOVE], [0.05, WALL_TOP, GROOVE]],
    ],
  },
  cube: {
    face: 0.4,
    square: true,
    strips: [[[0, 0, SIDE], [0, 0.4, SIDE]], [[0, 0.4, EDGE], [0, WALL_TOP, EDGE]]],
  },
  puffy: {
    face: 0.28,
    strips: [
      [[0.03, 0, FOOT], [0.004, 0.09, SIDE], [0, 0.3, SIDE], [0.012, 0.42, SIDE], [0.05, 0.53, EDGE], [0.11, 0.595, RIM], [0.17, 0.605, RIM], [0.22, 0.585, RIM], [0.245, WALL_TOP, GROOVE]],
    ],
  },
  panel: {
    face: 0.29,
    corner: 0.21,
    strips: [
      [[0, 0, FOOT], [0, 0.1, FOOT]], [[0, 0.1, FOOT], [0.03, 0.1, FOOT]], [[0.03, 0.1, SIDE], [0.03, 0.43, SIDE]],
      [[0.03, 0.43, EDGE], [0.13, 0.575, EDGE]], [[0.13, 0.575, RIM], [0.19, 0.575, RIM]], [[0.19, 0.575, GROOVE], [0.2, WALL_TOP, GROOVE]],
    ],
  },
  rugged: {
    face: 0.27,
    strips: [[[0, 0, FOOT], [0.03, 0.14, SIDE], [0.005, 0.3, SIDE], [0.04, 0.44, SIDE], [0.055, 0.55, EDGE], [0.12, 0.6, RIM], [0.19, WALL_TOP, GROOVE]]],
  },
  crate: {
    face: 0.28,
    corner: 0.09,
    strips: [
      [[0, 0, RIM], [0, 0.05, RIM]], [[0, 0.05, SIDE], [0, 0.54, SIDE]], [[-0.012, 0.54, RIM], [-0.012, 0.6, RIM]],
      [[-0.012, 0.6, RIM], [0.05, 0.6, RIM]], [[0.05, 0.6, RIM], [0.05, WALL_TOP, RIM]],
    ],
  },
};

/* ---- one entry for each level ---- */

const BEAMS = ['#ff5fb0', '#4fe6ff', '#ffd23a', '#a98bff'];
const vec3 = (hex) => `vec3(${[1, 3, 5].map((i) => ((parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2).toFixed(3)).join()})`;
/** Adds up the pools of light that sweep the stage; see air.js. */
const SEARCHLIGHTS = /* glsl */`
      vec3 search = vec3(0.0);
      ${BEAMS.map((hex, i) => `search += ${vec3(hex)} * uSpots[${i}].w * smoothstep(1.0, 0.5, length(at.xz - uSpots[${i}].xy) / uSpots[${i}].z);`).join('\n')}`;

/**
 * `wall`: shape, a colour for each part (by default made from `top`, `side` and
 * `hi`), and `glow` and `metal` by part. `yard` is the ground on either side.
 * `skin` shades walls and scenery, and may add to `lit`. The floor has a
 * `ground` colour and its own shading of `color`, `rough`, `metal` and `lit`;
 * `edge` runs from 0 in the open to 1 against a wall. `motes` drift in the air,
 * and `beams` are the colours of searchlights.
 */
export const LOOKS = [
  {
    // Motherboard
    wall: { shape: SHAPES.moulded, top: '#eadfc3', side: '#c3b492', hi: '#fdf8e8', foot: '#5a4f3a', groove: '#a3906a', roughTop: 0.59 },
    yard: '#c9bfa7',
    signal: '#7dffc4',
    numbers: '#6b5a3e',
    floor: { ground: '#14533f', circuit: true },
    light: { sun: '#fff0d4', power: 2.9, sky: '#dfe9ff', earth: '#57402c', fill: 0.7, shine: 0.5 },
    motes: { colors: ['#7dffc4', '#ffe9a8'], count: 26, size: 0.07, rise: 0.35, drift: 0.3, twinkle: 0.8 },
    small: [
      motherboard.chip, motherboard.chip, motherboard.capacitors, motherboard.capacitorsDark, motherboard.coil, motherboard.coinCell,
      motherboard.resistors, motherboard.leds, motherboard.ledCool, motherboard.crystal, motherboard.jumpers, motherboard.switches, motherboard.tinyParts,
      motherboard.heatSink, motherboard.heatSinkBlue, motherboard.fanFrame, motherboard.fanFrame, motherboard.dieMirror, motherboard.transformer,
      motherboard.platters, motherboard.keySwitches, motherboard.buzzer, motherboard.regulators,
    ],
    long: [
      motherboard.longChip, motherboard.longChip, motherboard.memoryGreen, motherboard.memoryBlue, motherboard.ribbonPort, motherboard.canRow,
      motherboard.longHeatSink,
    ],
    big: [
      motherboard.floppies, motherboard.discs, motherboard.bigFan, motherboard.speaker, motherboard.processor, motherboard.bigCans, motherboard.bigSink,
      motherboard.mouse, motherboard.arrowKeys, motherboard.bigFan, motherboard.processor,
    ],
  },
  {
    // Neon Drive
    wall: {
      shape: SHAPES.tower, top: '#1a1236', side: '#130c2b', hi: '#1a1236', rim: '#ff3df0', foot: '#2ff3ff',
      glow: { [RIM]: 0.75, [FOOT]: 0.8 }, rough: 0.3, roughTop: 0.6,
    },
    yard: '#0f0922',
    signal: '#ff3df0',
    numbers: '#2ff3ff',
    skin: /* glsl */`
      // Lit windows on whatever is dark and upright, and a grid out in the yard.
      if (abs(vFinish.x - 0.32) < 0.04 && diffuseColor.b < 0.06) {
        vec2 wall = vec2(abs(side.x) > 0.5 ? at.z : at.x, at.y) * vec2(7.0, 7.5);
        vec2 pane = abs(fract(wall) - 0.5);
        float who = hash(floor(wall) + floor(at.xz * 0.6) * 7.0);
        float window = step(0.62, who) * step(max(pane.x * 1.25, pane.y), 0.3) * step(abs(side.y), 0.4) * step(0.1, at.y);
        lit += window * mix(vec3(1.0, 0.72, 0.3), vec3(0.3, 0.9, 1.0), step(0.86, who)) * (0.5 + 0.5 * hash(floor(wall) * 1.7));
      }
      if (side.y > 0.9 && (at.x < -2.7 || at.x > 20.7) && at.y < 0.57) {
        vec2 grid = abs(fract(at.xz / 2.0) - 0.5);
        lit += vec3(0.55, 0.12, 0.9) * smoothstep(0.468, 0.49, max(grid.x, grid.y)) * 0.7;
      }`,
    floor: {
      ground: '#120a2b',
      rough: '0.32',
      metal: '0.1',
      lit: /* glsl */`
        vec2 grid = abs(fract(at.xz + 0.5) - 0.5);
        float cell = max(grid.x, grid.y);
        float line = smoothstep(0.455, 0.49, cell) + 0.25 * smoothstep(0.3, 0.5, cell);
        float sweep = pow(0.5 + 0.5 * sin(at.z * 0.45 + uTime * 1.6), 6.0);
        vec3 tone = mix(vec3(0.1, 0.55, 0.85), vec3(0.85, 0.12, 0.75), 0.5 + 0.5 * sin(at.z * 0.09));
        lit += tone * line * (0.3 + 0.75 * sweep) + vec3(0.75, 0.1, 0.65) * edge * edge * 0.34;`,
    },
    light: { sun: '#b79bff', power: 1.75, sky: '#8f7bff', earth: '#ff4fd0', fill: 0.85, shine: 0.42 },
    motes: { colors: ['#ff3df0', '#2ff3ff', '#ffb03a'], count: 34, size: 0.055, rise: 0.9, drift: 0.15, twinkle: 0.5 },
    small: [neon.towers, neon.towers, neon.highRise, neon.highRise, neon.palm, neon.palm, neon.arcade, neon.arcade, neon.signA, neon.signB, neon.hologram, neon.dish],
    long: [neon.car, neon.car, neon.longBlock, neon.arcadeSign, neon.turboSign],
    big: [neon.sunset, neon.skyline, neon.palms, neon.pyramid, neon.parkedCar, neon.skyline, neon.palms],
  },
  {
    // Block Party
    wall: { shape: SHAPES.cube, top: '#6cbf3f', side: '#8a5a35', hi: '#6cbf3f', edge: '#5fae37', rough: 0.95 },
    yard: '#5fae37',
    signal: '#ffd23a',
    numbers: '#fff6e0',
    skin: /* glsl */`
      // Sixteen shades of everything, eight pixels to the tile.
      vec3 cube = floor(at * 8.0 + 0.01 - side * 0.05);
      float shade = hash(cube.xz + cube.y * 17.0);
      diffuseColor.rgb *= 0.8 + 0.36 * floor(shade * 4.0) / 3.0;
      // Grass hangs over the side by a pixel here and there.
      if (abs(side.y) < 0.5 && at.y > 0.24 && at.y < 0.4 && diffuseColor.r > diffuseColor.g * 1.2 && at.x > -2.6 && at.x < 20.6) {
        float drip = hash(vec2(floor((at.x + at.z) * 8.0), 3.0));
        if (at.y > 0.4 - 0.125 * floor(drip * 2.2)) diffuseColor.rgb = vec3(0.115, 0.42, 0.045) * (0.8 + 0.3 * shade);
      }`,
    floor: {
      ground: '#59606b',
      color: /* glsl */`
        vec2 pixel = floor(at.xz * 8.0 + 4.0);
        float shade = hash(pixel);
        // Cobbles: a jumble of rounded stones, all in square pixels.
        vec2 stone = (pixel + 0.5) / 8.0 * 2.2;
        vec2 cellAt = floor(stone);
        float near = 9.0;
        float who = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 c = cellAt + vec2(float(i), float(j));
          float d = length(c + 0.25 + 0.5 * vec2(hash(c), hash(c + 7.7)) - stone);
          if (d < near) { near = d; who = hash(c + 3.3); }
        }
        ground *= (0.72 + 0.5 * who) * (0.88 + 0.24 * shade) * (near > 0.52 ? 0.5 : 1.0);`,
      rough: '0.95',
    },
    light: { sun: '#fff3d2', power: 3.3, sky: '#bfe3ff', earth: '#6b7a3a', fill: 0.95, shine: 0.3 },
    motes: { colors: ['#ffffff', '#ffe27a', '#b9f04a'], count: 30, size: 0.09, rise: 0.12, drift: 0.7, twinkle: 0.2, square: true },
    small: [
      blocks.tree, blocks.tree, blocks.tree, blocks.flowers, blocks.flowers, blocks.mushrooms, blocks.torches, blocks.lantern, blocks.goldOre, blocks.gemOre,
      blocks.sheep, blocks.pig, blocks.chest, blocks.cactus,
    ],
    long: [blocks.fence, blocks.cottage, blocks.cottage, blocks.rails, blocks.flock],
    big: [blocks.hill, blocks.bigTree, blocks.castle, blocks.balloon, blocks.bigTree, blocks.hill],
  },
  {
    // Plastic Paradise
    wall: { shape: SHAPES.puffy, top: '#ff8ccb', side: '#e0468f', hi: '#ffc4e4', foot: '#c22f78', rough: 0.16 },
    yard: '#ffb3dc',
    signal: '#ff5fb0',
    numbers: '#ffffff',
    skin: /* glsl */`
      // A lawn of checks on either side.
      if (side.y > 0.9 && (at.x < -2.7 || at.x > 20.7) && at.y < 0.57) {
        vec2 check = floor(at.xz / 1.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.94), mod(check.x + check.y, 2.0) * 0.6);
      }`,
    floor: {
      ground: '#1f98a8',
      color: /* glsl */`
        vec2 tile = floor(at.xz * 2.0);
        ground *= 0.82 + 0.3 * mod(tile.x + tile.y, 2.0);
        vec2 grout = abs(fract(at.xz * 2.0) - 0.5);
        ground *= 1.0 - 0.32 * smoothstep(0.455, 0.49, max(grout.x, grout.y));`,
      rough: '0.12',
      lit: /* glsl */`
        // Light rippling over the bottom of a pool.
        vec2 w = at.xz * 1.1;
        float ripple = 0.0;
        for (int i = 0; i < 3; i++) {
          w += vec2(sin(w.y * 1.7 + uTime * 0.7), cos(w.x * 1.6 - uTime * 0.6)) * 0.45;
          ripple += abs(sin(w.x + w.y));
        }
        lit += vec3(0.35, 0.95, 0.95) * pow(1.0 - ripple / 3.0, 5.0) * 0.55;`,
    },
    light: { sun: '#fff1e6', power: 3.2, sky: '#ffe3f4', earth: '#ff9fd0', fill: 0.9, shine: 0.62 },
    motes: { colors: ['#ffffff', '#ffd0ea', '#8ff4ff'], count: 40, size: 0.075, rise: 0.4, drift: 0.35, twinkle: 0.95 },
    small: [
      plastic.flamingo, plastic.flamingo, plastic.lipsticks, plastic.perfume, plastic.sundae, plastic.donut, plastic.parasol, plastic.parasol, plastic.palm,
      plastic.palm, plastic.ring, plastic.loveNote,
    ],
    long: [plastic.convertible, plastic.convertible, plastic.sofa, plastic.lounger],
    big: [plastic.dreamHouse, plastic.pool, plastic.bigSundae, plastic.beach, plastic.heartGate, plastic.pool],
  },
  {
    // Airlock
    wall: {
      shape: SHAPES.panel, top: '#b9c4d0', side: '#6d7986', hi: '#dfe7ef', foot: '#2b333d', edge: '#e9b21c', rough: 0.45, metal: 0.35,
    },
    yard: '#04050d',
    signal: '#5df2ff',
    numbers: '#ffb52e',
    skin: /* glsl */`
      // Hazard stripes along the edges, seams between the plates, stars outside.
      if (diffuseColor.r > 0.5 && diffuseColor.b < 0.1 && at.y > 0.42 && at.y < 0.58) {
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), step(0.5, fract((at.x + at.z + at.y) * 2.0)));
      }
      if (side.y > 0.9 && at.y < 0.57) {
        if (at.x < -2.7 || at.x > 20.7) {
          vec2 sky = at.xz * 3.0;
          vec2 which = floor(sky);
          vec2 star = fract(sky) - vec2(hash(which), hash(which + 5.1)) * 0.8 - 0.1;
          float bright = step(0.8, hash(which + 9.4)) * smoothstep(0.09, 0.0, length(star)) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(which) * 40.0));
          lit += vec3(0.8, 0.9, 1.0) * bright * 1.6;
          float cloud = noise(at.xz * 0.16) * noise(at.xz * 0.4 + 9.0);
          lit += mix(vec3(0.18, 0.05, 0.4), vec3(0.03, 0.2, 0.42), noise(at.xz * 0.1 + 4.0)) * cloud * cloud * 1.1;
        } else {
          vec2 seam = abs(fract(at.xz / 1.5 + 0.17) - 0.5);
          diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.478, 0.492, max(seam.x, seam.y));
        }
      }`,
    floor: {
      ground: '#2c3742',
      color: /* glsl */`
        vec2 plate = abs(fract(at.xz / 2.0) - 0.5);
        float seam = smoothstep(0.476, 0.49, max(plate.x, plate.y));
        vec2 which = floor(at.xz / 2.0);
        // Some of the plates are gratings.
        float grate = step(0.68, hash(which)) * step(max(plate.x, plate.y), 0.43);
        float slot = grate * smoothstep(0.2, 0.3, abs(fract(at.z * 5.0) - 0.5));
        float bolt = smoothstep(0.05, 0.035, length(plate - 0.43)) * (1.0 - grate);
        ground *= (0.9 + 0.2 * hash(which + 2.0)) * (1.0 - 0.55 * seam) * (1.0 - 0.72 * slot) * (1.0 + bolt * 0.9);`,
      rough: '0.42',
      metal: '0.55',
      lit: /* glsl */`
        // Lights along the skirting, running towards the way out.
        float run = smoothstep(0.75, 1.0, fract(at.z * 0.125 + uTime * 0.35));
        lit += vec3(0.1, 0.6, 0.8) * smoothstep(0.72, 0.95, edge) * (0.12 + 0.55 * run);`,
    },
    light: { sun: '#eaf4ff', power: 2.6, sky: '#cfe4ff', earth: '#39424d', fill: 0.75, shine: 0.6 },
    motes: { colors: ['#dff6ff', '#8fb8ff'], count: 30, size: 0.045, rise: 0.06, drift: 0.5, twinkle: 0.6 },
    small: [
      airlock.terminal, airlock.terminal, airlock.tank, airlock.beacon, airlock.beacon, airlock.pod, airlock.reactor, airlock.hatch, airlock.cargo,
      airlock.cargo, airlock.antenna,
    ],
    long: [airlock.pipes, airlock.pipes, airlock.solarPanel, airlock.escapePod],
    big: [airlock.rocket, airlock.satellite, airlock.planet, airlock.thruster, airlock.depot, airlock.planet],
  },
  {
    // The Flip Side
    wall: { shape: SHAPES.rugged, top: '#3f4f5e', side: '#232d38', hi: '#5a6d7e', foot: '#12181f', rough: 0.8 },
    yard: '#1a232c',
    signal: '#ff3a2a',
    numbers: '#7fe9ff',
    skin: /* glsl */`
      // Damp and mould, and something red under the surface.
      float damp = noise(at.xz * 1.7 + at.y * 2.0) * 0.6 + noise(at.xz * 5.0) * 0.4;
      diffuseColor.rgb *= 0.62 + 0.72 * damp;
      if (side.y > 0.5 && at.y < 0.6) {
        float vein = abs(noise(at.xz * 0.9 + 3.0) - 0.5) + abs(noise(at.xz * 2.3) - 0.5) * 0.35;
        lit += vec3(0.9, 0.06, 0.04) * smoothstep(0.03, 0.0, vein) * (0.22 + 0.2 * sin(uTime * 1.6 + at.x * 0.5 + at.z * 0.7));
      }`,
    floor: {
      ground: '#1c2730',
      color: 'ground *= 0.6 + 0.8 * noise(at.xz * 2.1) * (0.7 + 0.6 * noise(at.xz * 7.0));',
      rough: '0.55',
      lit: /* glsl */`
        // Roots: thin, dull, and now and then something runs along them.
        vec2 w = at.xz * 0.62 + vec2(noise(at.xz * 0.8), noise(at.xz * 0.8 + 5.0)) * 0.9;
        float n = noise(w);
        vec2 slope = vec2(noise(w + vec2(0.04, 0.0)) - n, noise(w + vec2(0.0, 0.04)) - n) / 0.04;
        float away = abs(n - 0.5) / max(length(slope), 0.35);
        float root = smoothstep(0.075, 0.02, away);
        ground = mix(ground, vec3(0.05, 0.008, 0.012), smoothstep(0.13, 0.05, away));
        float pulse = pow(0.5 + 0.5 * sin(uTime * 1.3 - at.z * 0.45 + at.x * 0.2), 6.0);
        lit += vec3(0.95, 0.07, 0.04) * root * (0.1 + 0.95 * pulse);`,
    },
    light: { sun: '#a9c4ff', power: 1.7, sky: '#7fa0d8', earth: '#40202a', fill: 0.8, shine: 0.36 },
    motes: { colors: ['#dfeef5', '#9fb8c4', '#ff8a70'], count: 90, size: 0.06, rise: -0.32, drift: 0.55, twinkle: 0.3 },
    small: [
      flipside.deadTree, flipside.deadTree, flipside.glowCaps, flipside.glowCaps, flipside.fairyLights, flipside.fairyLights, flipside.deadTelly,
      flipside.streetLamp, flipside.cocoon, flipside.vines, flipside.vines, flipside.candles,
    ],
    long: [flipside.letterWall, flipside.fallenLog, flipside.fence, flipside.fence],
    big: [flipside.twistedTree, flipside.crookedHouse, flipside.rift, flipside.bigCaps, flipside.junkyard, flipside.twistedTree],
  },
  {
    // Main Stage
    wall: {
      shape: SHAPES.crate, top: '#2c2838', side: '#1b1824', hi: '#2c2838', rim: '#d5dce8', rough: 0.45, metal: { [RIM]: 0.95 },
    },
    yard: '#15111f',
    signal: '#ff5fb0',
    numbers: '#ffd23a',
    skin: /* glsl */`
      // Bulbs chasing each other along the edges of the flight cases.
      if (diffuseColor.r > 0.5 && at.y > 0.58 && at.y < 0.62 && at.x > -2.6 && at.x < 20.6) {
        float bulb = smoothstep(0.24, 0.12, length(fract(vec2(at.x + at.z, at.x - at.z) * 2.0) - 0.5));
        lit += vec3(1.0, 0.8, 0.45) * bulb * step(0.5, fract((at.x + at.z) * 0.25 - uTime * 1.2)) * 1.2;
      }
      ${SEARCHLIGHTS}
      lit += search * (0.12 + diffuseColor.rgb * 1.6);`,
    floor: {
      ground: '#1d1a2a',
      rough: '0.18',
      lit: /* glsl */`
        // A dance floor: panels that change on the beat, brighter at the drop.
        vec2 panel = floor(at.xz + 0.5);
        vec2 inset = abs(fract(at.xz + 0.5) - 0.5);
        float glass = smoothstep(0.47, 0.42, max(inset.x, inset.y));
        float beat = uTime * 1.87;
        float now = floor(beat);
        float fade = exp(-fract(beat) * 2.2);
        float who = hash(panel + mod(now, 97.0) * 3.1);
        vec3 tone = 0.5 + 0.5 * cos(6.2832 * (hash(panel * 1.3 + floor(now / 4.0)) + vec3(0.0, 0.36, 0.68)));
        float on = step(0.7 - 0.45 * uDrop, who) * fade;
        lit += tone * glass * (0.035 + on * (0.34 + 0.5 * uDrop)) * (1.0 - 0.6 * length(inset));
        ${SEARCHLIGHTS}
        lit += search * 0.3;`,
    },
    light: { sun: '#d9c9ff', power: 1.9, sky: '#a996ff', earth: '#ff5fb0', fill: 0.8, shine: 0.5 },
    motes: { colors: ['#ff5fb0', '#4fe6ff', '#ffd23a', '#a98bff', '#ffffff'], count: 60, size: 0.09, rise: -0.5, drift: 0.5, twinkle: 0.9, square: true },
    beams: BEAMS,
    small: [
      stage.speaker, stage.speaker, stage.wedge, stage.drums, stage.discoBall, stage.discoBall, stage.micStand, stage.lightSticks, stage.lightSticks,
      stage.starSign, stage.turntable, stage.guitar,
    ],
    long: [stage.synth, stage.lampTruss, stage.lampTruss, stage.encoreSign, stage.encoreSign],
    big: [stage.wallOfSound, stage.crowd, stage.bigScreen, stage.lampTower, stage.bigDisco, stage.grand, stage.crowd],
  },
];
