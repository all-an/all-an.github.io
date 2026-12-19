// Shared dataset for the Python courses list, loaded before python.js so DATA,
// catLabel, catClass, statusLabel and statusClass are available as globals.

// Human-readable label and colour class for each Python category key.
const catLabel = {
  games:        'Games & Pygame',
  fundamentals: 'Core Language',
  web:          'Web & WASM',
  data:         'Data & Scripting',
  tooling:      'Tooling & Testing',
};
const catClass = {
  games:        'cat-games',
  fundamentals: 'cat-fundamentals',
  web:          'cat-web',
  data:         'cat-data',
  tooling:      'cat-tooling',
};

// Human-readable label and colour class for each status key.
const statusLabel = { completed: 'Completed', inprogress: 'In progress', planned: 'Planned' };
const statusClass = { completed: 'status-completed', inprogress: 'status-inprogress', planned: 'status-planned' };

// One entry per course: name, category key, status key, and either a local
// `page` (folder name of a detail page written in this repo) or an external
// `url` to the course/certificate ("#" when there isn't one yet).
const DATA = [
  { n: "Coin Catcher in Pygame (Compile to HTML with Pygbag)", cat: "games", status: "inprogress", page: "000-coin-catcher-pygame-to-html" },
];
