// Kitefall Atlas — shared constants, the landmark atlas and the quest script.
// One 96x96-tile continent, five biomes, eight landmarks, six lost pages.

export const WORLD_W = 96;
export const WORLD_H = 96;
export const TILE_W = 64;          // isometric diamond width, px at zoom 1
export const TILE_H = 32;          // isometric diamond height
export const SEED = 20261224;

export const START = { x: 47.5, y: 55.5 };        // south gate of Tumbletown
export const CART_HOME = { x: 49.5, y: 57.5 };    // the Gale Cart, parked at the south gate road

// Every landmark is a place you can walk to, see from far off (beacon + label),
// discover for the map, and — for the five marked `page` — recover an Atlas page.
export const LANDMARKS = [
  { id: 'tumbletown', name: 'Tumbletown',        x: 50, y: 50, icon: '⌂', hue: '#e8a34c',
    blurb: 'Roofs like folded maps. Old Marrow keeps the Atlas here.' },
  { id: 'observatory', name: 'Glass Observatory', x: 17, y: 15, icon: '◎', hue: '#9fd8ff', page: true,
    blurb: 'A dome of bottle-glass that hums when the wind turns north.' },
  { id: 'windmill', name: 'Windmill Terraces', x: 79, y: 19, icon: '✳', hue: '#ffd76e', page: true,
    blurb: 'Four sails grind sky-flour for the whole valley.' },
  { id: 'crystal', name: 'Crystal Hollow',     x: 13, y: 60, icon: '◆', hue: '#c9a7ff', page: true,
    blurb: 'Spires that ring a different note for every traveller.' },
  { id: 'bell', name: 'Sunken Bell',         x: 45, y: 84, icon: '♪', hue: '#6ee7d8', page: true,
    blurb: 'The lagoon swallowed the chapel. The bell still tolls at dusk.' },
  { id: 'sundial', name: 'Great Sundial',       x: 85, y: 63, icon: '☀', hue: '#ffb35c', page: true,
    blurb: 'A ring of standing stones that tells the hour by shadow.' },
  { id: 'skybridge', name: 'Skybridge',       x: 64, y: 42, icon: '⌒', hue: '#f2f0d5',
    blurb: 'Planks and kite-string over the Glass River. Mind the bounce.' },
  { id: 'shrine', name: 'Kite Shrine',         x: 34, y: 34, icon: '◇', hue: '#ff8fa3',
    blurb: 'Where the first cartographer tied her kite and never came down.' },
];

// The one road that stitches the continent together — drawn on the ground,
// drawn on the map, and the route the quest marker follows landmark to landmark.
export const ROAD = [
  [17, 15], [26, 24], [34, 34], [42, 43], [50, 50], [57, 46], [64, 42],
  [72, 31], [79, 19],
];
export const ROAD_SOUTH = [[50, 50], [48, 62], [46, 73], [45, 84]];
export const ROAD_EAST = [[64, 42], [74, 52], [85, 63]];
export const ROAD_WEST = [[42, 43], [28, 52], [13, 60]];

export const QUEST_STAGES = [
  { title: 'The Torn Atlas', task: 'Talk to Old Marrow by the Tumbletown well  (E)' },
  { title: 'Five Pages on the Wind', task: 'Recover the Atlas pages at the five beacons' },
  { title: 'The Hour of Pages', task: 'Lay the five pages on the Great Sundial  (E)' },
  { title: 'The Wind, Charted', task: 'The Atlas is whole. The continent is yours.' },
];

export const NPCS = [
  { name: 'Old Marrow', role: 'mapmaker', x: 51.5, y: 51.5, coat: '#7a4a2b', hat: '#e8a34c', home: [50, 50], roam: 2.2,
    lines: ['The wind tore my Atlas into five pages, kid.',
            'They landed where the beacons burn. Follow the gold route on your map.',
            'Take the Gale Cart at the south gate — press E. She sails faster than feet.'] },
  { name: 'Pell', role: 'kite-mender', x: 47.5, y: 48.5, coat: '#3f7f8c', hat: '#ff8fa3', home: [48, 49], roam: 3,
    lines: ['Hold SHIFT to sprint. Mind your breath — the green bar.',
            'Click anywhere and your feet will find the way.'] },
  { name: 'Sister Brine', role: 'bell-keeper', x: 47.5, y: 81.5, coat: '#2e5f6e', hat: '#6ee7d8', home: [47, 82], roam: 2,
    lines: ['Swim slow, breathe slower. The bell page glows on the dock.',
            'At dusk the lagoon turns the colour of bottled sky.'] },
  { name: 'Tomas Rye', role: 'miller', x: 76.5, y: 22.5, coat: '#8c6a3f', hat: '#ffd76e', home: [77, 22], roam: 3,
    lines: ['Wind gusts on the terraces shove the cart sideways. Steer into them!',
            'The mill page is pinned under the third sail. Mind it coming round.'] },
  { name: 'Vesper', role: 'star-counter', x: 19.5, y: 17.5, coat: '#4a3f7a', hat: '#9fd8ff', home: [19, 18], roam: 2,
    lines: ['The observatory page fell in the pines below the dome.',
            'From up here the whole map matches the ground. That is the secret.'] },
  { name: 'Nix', role: 'crystal-tuner', x: 15.5, y: 57.5, coat: '#5f4a8c', hat: '#c9a7ff', home: [16, 58], roam: 2.5,
    lines: ['Tap a spire, hear your note. Mine is the low one.',
            'The hollow page is wedged between the two tallest crystals.'] },
];

export const CONTROLS = [
  ['W A S D / arrows', 'walk · steer the Gale Cart'],
  ['E', 'talk · take a page · board / leave the cart'],
  ['SHIFT', 'sprint on foot · catch a gust in the cart'],
  ['Mouse click', 'walk / drive to that spot'],
  ['Mouse drag · wheel', 'look around · zoom'],
  ['M', 'full map of the continent'],
  ['H', 'help      P  pause      R  restart'],
];
