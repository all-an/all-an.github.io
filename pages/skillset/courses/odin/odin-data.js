// Shared dataset for the Odin courses list, loaded before odin.js so DATA,
// catLabel, catClass, statusLabel and statusClass are available as globals.

// Human-readable label and colour class for each Odin category key.
const catLabel = {
  fundamentals: 'Core Language',
  memory:       'Memory & Context',
  dod:          'Data-Oriented & Math',
  systems:      'Systems & FFI',
  games:        'Games',
};
const catClass = {
  fundamentals: 'cat-fundamentals',
  memory:       'cat-memory',
  dod:          'cat-dod',
  systems:      'cat-systems',
  games:        'cat-games',
};

// Human-readable label and colour class for each status key.
const statusLabel = { completed: 'Completed', inprogress: 'In progress', planned: 'Planned' };
const statusClass = { completed: 'status-completed', inprogress: 'status-inprogress', planned: 'status-planned' };

// One entry per course: name, category key, status key, and either a local
// `page` (folder name of a detail page written in this repo) or an external
// `url` to the course/certificate ("#" when there isn't one yet).
const DATA = [
  { n: "Text Adventure RPG in Odin (Full Language Reference)", cat: "fundamentals", status: "inprogress", page: "000-text-adventure-rpg-in-odin" },
  { n: "UTF-8 String Reversal, Runes, Context & Allocators", cat: "memory", status: "inprogress", page: "001-utf8-string-reversal-and-allocators" },
];
