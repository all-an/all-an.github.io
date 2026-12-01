// Minimal, dependency-free syntax highlighter for the C code blocks on
// this page. No external library or CDN — it tokenizes C source with a
// single regex pass and wraps each token in a <span class="tok-*">, coloured
// by this project's style.css. Scoped to <code class="language-c"> so the
// plain shell/gdb/Makefile blocks are left alone.

const C_KEYWORDS = new Set([
  'auto', 'break', 'case', 'const', 'continue', 'default', 'do', 'else',
  'enum', 'extern', 'for', 'goto', 'if', 'inline', 'register', 'restrict',
  'return', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union',
  'volatile', 'while', '_Alignas', '_Alignof', '_Atomic', '_Generic',
  '_Noreturn', '_Static_assert', '_Thread_local',
  'true', 'false', 'NULL', 'EOF', 'asm', '__asm__',
]);

const C_TYPES = new Set([
  'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed',
  'unsigned', 'bool', '_Bool', 'size_t', 'ssize_t', 'ptrdiff_t', 'FILE',
  'int8_t', 'uint8_t', 'int16_t', 'uint16_t', 'int32_t', 'uint32_t',
  'int64_t', 'uint64_t', 'uintptr_t', 'intptr_t',
]);

const TOKEN_REGEX = new RegExp(
  '(?<comment>//[^\\n]*|/\\*[\\s\\S]*?\\*/)' +
  '|(?<preproc>^[ \\t]*#[^\\n]*)' +
  '|(?<string>"(?:\\\\.|[^"\\\\\\n])*")' +
  '|(?<char>\'(?:\\\\.|[^\'\\\\\\n])\')' +
  '|(?<number>\\b0[xX][0-9a-fA-F]+[uUlL]*\\b|\\b\\d+\\.?\\d*(?:[eE][+-]?\\d+)?[uUlLfF]*\\b)' +
  '|(?<ident>[A-Za-z_]\\w*)' +
  '|(?<bracket>[(){}\\[\\]])' +
  '|(?<punct>[,;])' +
  '|(?<operator>->|[+\\-*/%=<>!&|^~?:.]+)' +
  '|(?<space>\\s+)' +
  '|(?<other>.)',
  'gm'
);

function escapeHtml(text) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, c => chars[c]);
}

function classifyIdent(name, code, afterIndex) {
  if (C_KEYWORDS.has(name)) return `<span class="tok-keyword">${name}</span>`;
  if (C_TYPES.has(name)) return `<span class="tok-type">${name}</span>`;
  // PascalCase identifiers (Player, Room, Verb, Direction, GameError, ...) are typedef'd types
  if (/^[A-Z][a-z]/.test(name)) return `<span class="tok-type">${name}</span>`;

  let i = afterIndex;
  while (i < code.length && /\s/.test(code[i])) i++;
  if (code[i] === '(') return `<span class="tok-func">${name}</span>`;

  return name;
}

function highlightC(code) {
  let html = '';
  TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    const text = match[0];
    const g = match.groups;

    if (g.comment) html += `<span class="tok-comment">${escapeHtml(text)}</span>`;
    else if (g.preproc) html += `<span class="tok-preproc">${escapeHtml(text)}</span>`;
    else if (g.string) html += `<span class="tok-string">${escapeHtml(text)}</span>`;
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

function highlightAllCodeBlocks() {
  document.querySelectorAll('code.language-c').forEach(block => {
    block.innerHTML = highlightC(block.textContent);
  });
}

document.addEventListener('DOMContentLoaded', highlightAllCodeBlocks);
