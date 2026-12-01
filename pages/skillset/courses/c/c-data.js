// Shared dataset for the Learn C by Projects list, loaded before c.js so DATA,
// catLabel, catClass, statusLabel and statusClass are available as globals.

// Human-readable label and colour class for each category key.
const catLabel = {
  fundamentals: 'Fundamentals',
  memory:       'Memory & Pointers',
  systems:      'Systems',
  io:           'I/O & Files',
  asm:          'Assembly',
};
const catClass = {
  fundamentals: 'cat-fundamentals',
  memory:       'cat-memory',
  systems:      'cat-systems',
  io:           'cat-io',
  asm:          'cat-asm',
};

// Human-readable label and colour class for each status key.
const statusLabel = { completed: 'Completed', inprogress: 'In progress', planned: 'Planned' };
const statusClass = { completed: 'status-completed', inprogress: 'status-inprogress', planned: 'status-planned' };

// One entry per project: name, category key, status key, and either a local
// `page` (folder name of a detail page written in this repo) or an external
// `url` ("#" when there isn't one yet).
const DATA = [
  { n: "Text Adventure RPG in C", cat: "fundamentals", status: "inprogress", page: "000-text-adventure-rpg-in-c" },
];
