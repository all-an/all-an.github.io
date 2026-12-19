// Minimal, dependency-free syntax highlighter for the Python code blocks on
// this page. No external library or CDN — it tokenizes Python source with a
// single regex pass and wraps each token in a <span class="tok-*">, coloured
// by this course's style.css. Scoped to <code class="language-python"> so
// shell and HTML blocks are left untouched.

// Core Python keywords (including async/await and match/case).
const PY_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await',
  'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except',
  'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
  'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try',
  'while', 'with', 'yield', 'match', 'case',
]);

// Common Python built-in types and module-level namespaces.
const PY_TYPES = new Set([
  'bool', 'bytes', 'dict', 'float', 'int', 'list', 'object', 'set',
  'str', 'tuple', 'pygame', 'asyncio', 'random', 'platform',
]);

// Single-pass tokenizer covering comments, decorators, triple/single/double
// strings (with f/r/b/u prefixes), numbers, identifiers, brackets, and operators.
const TOKEN_REGEX = new RegExp(
  '(?<comment>#[^\\n]*)' +
  '|(?<decorator>@[A-Za-z_][\\w.]*)' +
  '|(?<string>(?:[fFrRbBuU]{0,2})(?:"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\'|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'))' +
  '|(?<number>\\b0[xX][0-9a-fA-F_]+\\b|\\b0[bB][01_]+\\b|\\b\\d[\\d_]*\\.?[\\d_]*(?:[eE][+-]?\\d[\\d_]*)?\\b)' +
  '|(?<ident>[A-Za-z_]\\w*)' +
  '|(?<bracket>[(){}\\[\\]])' +
  '|(?<punct>[,;:])' +
  '|(?<operator>//|==|!=|<=|>=|->|[+\\-*/%=<>!&|^~.]+)' +
  '|(?<space>\\s+)' +
  '|(?<other>.)',
  'gm'
);

// Escape HTML-significant characters before inserting raw token text into innerHTML.
function escapeHtml(text) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, c => chars[c]);
}

// Classify an identifier as a keyword, built-in/PascalCase type, call, or plain name.
function classifyIdent(name, code, afterIndex) {
  if (PY_KEYWORDS.has(name)) return `<span class="tok-keyword">${name}</span>`;
  if (PY_TYPES.has(name)) return `<span class="tok-type">${name}</span>`;
  if (/^[A-Z][a-z]/.test(name)) return `<span class="tok-type">${name}</span>`;

  let i = afterIndex;
  while (i < code.length && /\s/.test(code[i])) i++;
  if (code[i] === '(') return `<span class="tok-func">${name}</span>`;

  return name;
}

// Tokenize one Python source string into HTML with .tok-* spans.
function highlightPython(code) {
  let html = '';
  TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    const text = match[0];
    const g = match.groups;

    if (g.comment) html += `<span class="tok-comment">${escapeHtml(text)}</span>`;
    else if (g.decorator) html += `<span class="tok-decorator">${escapeHtml(text)}</span>`;
    else if (g.string) html += `<span class="tok-string">${escapeHtml(text)}</span>`;
    else if (g.number) html += `<span class="tok-number">${escapeHtml(text)}</span>`;
    else if (g.ident) html += classifyIdent(text, code, TOKEN_REGEX.lastIndex);
    else if (g.bracket) html += `<span class="tok-bracket">${escapeHtml(text)}</span>`;
    else if (g.punct) html += `<span class="tok-punct">${escapeHtml(text)}</span>`;
    else if (g.operator) html += `<span class="tok-operator">${escapeHtml(text)}</span>`;
    else html += escapeHtml(text);
  }
  return html;
}

// Highlight every <code class="language-python"> block once the DOM is ready.
function highlightAllCodeBlocks() {
  document.querySelectorAll('code.language-python').forEach(block => {
    block.innerHTML = highlightPython(block.textContent);
  });
}

document.addEventListener('DOMContentLoaded', highlightAllCodeBlocks);
