// Every storefront section that shows a photo, and the image slots inside it.
// This is the single source of truth: the admin "Section Images" page renders
// from it, and the storefront reads the chosen images by slot id.
// Slot ids must stay stable once the site is live (they are stored in MongoDB).

const make = (id, name, note, labels) => ({
  id,
  name,
  note,
  slots: labels.map((label, i) => ({ id: `${id}-${i}`, label })),
});

const COLOURS = ['Maroon', 'Beige', 'Black', 'White', 'Mustard', 'Peach'];

export const SECTIONS = [
  make('menu', 'Menu', 'Thumbnails beside each link in the phone menu.',
    ['Home', 'Collection', 'AI Design', 'About', 'Contact']),
  make('hero', 'Home · Hero', 'One photo for each hero slide.',
    COLOURS.map((c) => `${c} slide`)),
  make('rack', 'Home · Spin the rack', 'The six cards in the rotating rack.', COLOURS),
  make('ways', 'Home · Four ways in', 'The big tile in the four-way grid.', ['Big tile']),
  make('proc', 'Home · Idea to doorstep', 'The four sideways story cards.',
    ['Pick or design', 'We print it', 'Checked by hand', 'To your door']),
  make('store', 'Visit our store', 'The three tiles under the store map.',
    ['Feel the fabric', 'See every colour', 'Find your fit']),
  make('spot', 'Collection · Featured drop', 'The spotlight at the top of the collection.',
    ['Featured photo']),
  make('lines', 'AI Design · Sample lines', 'The four "tap one" sample cards.',
    ['Sample 1', 'Sample 2', 'Sample 3', 'Sample 4']),
  make('about', 'About · Photo stack', 'The fanned stack beside the About quote.',
    ['Photo 1', 'Photo 2', 'Photo 3', 'Photo 4']),
  make('aboutp', 'About · Three panels', 'Heavy cotton, Prints that stay, Your words.',
    ['Heavy cotton', 'Prints that stay', 'Your words']),
  make('journal', 'Journal · Featured', 'The stack on the featured article.',
    ['Photo 1', 'Photo 2', 'Photo 3', 'Photo 4']),
  make('login', 'Login · Welcome panel', 'The background photo on the login screen.',
    ['Background photo']),
];

export const SLOT_IDS = new Set(SECTIONS.flatMap((s) => s.slots.map((x) => x.id)));
