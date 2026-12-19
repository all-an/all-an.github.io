// Shared dataset for the C++ courses list, loaded before cpp.js so DATA,
// catLabel, catClass, statusLabel and statusClass are available as globals.

// Human-readable label and colour class for each C++ category key.
const catLabel = {
  fundamentals: 'Core Language',
  oop:          'OOP & RAII',
  stl:          'STL & Ranges',
  templates:    'Templates & Concepts',
  concurrency:  'Concurrency & Systems',
};
const catClass = {
  fundamentals: 'cat-fundamentals',
  oop:          'cat-oop',
  stl:          'cat-stl',
  templates:    'cat-templates',
  concurrency:  'cat-concurrency',
};

// Human-readable label and colour class for each status key.
const statusLabel = { completed: 'Completed', inprogress: 'In progress', planned: 'Planned' };
const statusClass = { completed: 'status-completed', inprogress: 'status-inprogress', planned: 'status-planned' };

// One entry per course: name, category key, status key, and either a local
// `page` (folder name of a detail page written in this repo) or an external
// `url` to the course/certificate ("#" when there isn't one yet).
const DATA = [
  { n: "Text Adventure RPG in C++ (Full Language Reference)", cat: "fundamentals", status: "inprogress", page: "000-text-adventure-rpg-in-cpp" },
];
