// Minimal, dependency-free syntax highlighter for the Odin code blocks on
// this page. No external library or CDN — it tokenizes Odin source with a
// single regex pass and wraps each token in a <span class="tok-*">, coloured
// by this course's style.css. Scoped to <code class="language-odin"> so
// shell, LLDB, and GDB transcripts are left untouched.

// Core Odin keywords and language-level control/error/casting operators.
const ODIN_KEYWORDS = new Set([
  'package', 'import', 'foreign', 'when', 'where',
  'if', 'else', 'for', 'in', 'not_in', 'switch', 'case',
  'break', 'continue', 'fallthrough', 'defer', 'return',
  'proc', 'struct', 'union', 'enum', 'bit_set', 'bit_field',
  'map', 'dynamic', 'matrix', 'distinct', 'using', 'context',
  'or_else', 'or_return', 'or_break', 'or_continue',
  'cast', 'transmute', 'auto_cast',
  'true', 'false', 'nil',
  'no_alias', 'asm',
]);

// Built-in Odin scalar, endian, complex, quaternion, and reflection types.
const ODIN_TYPES = new Set([
  'bool', 'b8', 'b16', 'b32', 'b64',
  'int', 'uint', 'uintptr', 'byte',
  'i8', 'i16', 'i32', 'i64', 'i128',
  'u8', 'u16', 'u32', 'u64', 'u128',
  'i16le', 'i32le', 'i64le', 'i128le', 'u16le', 'u32le', 'u64le', 'u128le',
  'i16be', 'i32be', 'i64be', 'i128be', 'u16be', 'u32be', 'u64be', 'u128be',
  'f16', 'f32', 'f64', 'f16le', 'f32le', 'f64le', 'f16be', 'f32be', 'f64be',
  'complex32', 'complex64', 'complex128',
  'quaternion64', 'quaternion128', 'quaternion256',
  'rune', 'string', 'cstring', 'rawptr', 'typeid', 'any',
]);

// Single-pass tokenizer covering Odin comments, directives (#soa, #partial),
// attributes (@(test), @require), raw strings (`...`), strings, runes,
// underscore-separated numbers, identifiers, brackets, and Odin operators.
const TOKEN_REGEX = new RegExp(
  '(?<comment>//[^\\n]*|/\\*[\\s\\S]*?\\*/)' +
  '|(?<directive>#[A-Za-z_]\\w*|@(?:\\([^)]*\\)|[A-Za-z_]\\w*))' +
  '|(?<rawstr>`[\\s\\S]*?`)' +
  '|(?<string>"(?:\\\\.|[^"\\\\\\n])*")' +
  '|(?<char>\'(?:\\\\.|[^\'\\\\\\n])\')' +
  '|(?<number>\\b0[xX][0-9a-fA-F_]+\\b|\\b0[bB][01_]+\\b|\\b0[oO][0-7_]+\\b|\\b\\d[\\d_]*\\.?[\\d_]*(?:[eE][+-]?\\d[\\d_]*)?[ijk]?\\b)' +
  '|(?<ident>[A-Za-z_]\\w*)' +
  '|(?<bracket>[(){}\\[\\]])' +
  '|(?<punct>[,;])' +
  '|(?<operator>::|:=|->|\\.\\.=|\\.\\.<|\\.\\.|&~|---|[+\\-*/%=<>!&|^~?:.$]+)' +
  '|(?<space>\\s+)' +
  '|(?<other>.)',
  'gm'
);

// Escape HTML-significant characters before inserting raw token text into innerHTML.
function escapeHtml(text) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, c => chars[c]);
}

// Classify an identifier as a keyword, built-in/user type, procedure call, or plain name.
function classifyIdent(name, code, afterIndex) {
  if (ODIN_KEYWORDS.has(name)) return `<span class="tok-keyword">${name}</span>`;
  if (ODIN_TYPES.has(name)) return `<span class="tok-type">${name}</span>`;
  // PascalCase / Ada_Case identifiers (Player, Room_Id, Game_Error, ...) are user-defined types/enums.
  if (/^[A-Z][a-z]/.test(name)) return `<span class="tok-type">${name}</span>`;

  let i = afterIndex;
  while (i < code.length && /\s/.test(code[i])) i++;
  if (code[i] === '(') return `<span class="tok-func">${name}</span>`;

  return name;
}

// Tokenize one Odin source string into HTML with .tok-* spans.
function highlightOdin(code) {
  let html = '';
  TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    const text = match[0];
    const g = match.groups;

    if (g.comment) html += `<span class="tok-comment">${escapeHtml(text)}</span>`;
    else if (g.directive) html += `<span class="tok-directive">${escapeHtml(text)}</span>`;
    else if (g.rawstr || g.string) html += `<span class="tok-string">${escapeHtml(text)}</span>`;
    else if (g.char) html += `<span class="tok-char">${escapeHtml(text)}</span>`;
    else if (g.number) html += `<span class="tok-number">${escapeHtml(text)}</span>`;
    else if (g.ident) html += classifyIdent(text, code, TOKEN_REGEX.lastIndex);
    else if (g.bracket) html += `<span class="tok-bracket">${escapeHtml(text)}</span>`;
    else if (g.punct) html += `<span class="tok-punct">${escapeHtml(text)}</span>`;
    else if (g.operator) html += `<span class="tok-operator">${escapeHtml(text)}</span>`;
    else html += escapeHtml(text);
  }
  return html;
}

// Highlight every <code class="language-odin"> block once the DOM is ready.
function highlightAllCodeBlocks() {
  document.querySelectorAll('code.language-odin').forEach(block => {
    block.innerHTML = highlightOdin(block.textContent);
  });
}

document.addEventListener('DOMContentLoaded', highlightAllCodeBlocks);
