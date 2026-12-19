// Minimal, dependency-free syntax highlighter for the C++ code blocks on
// this page. No external library or CDN — it tokenizes C++17/20/23 source
// with a single regex pass and wraps each token in a <span class="tok-*">,
// coloured by this course's style.css. Scoped to <code class="language-cpp">
// so plain shell and lldb transcript blocks are left untouched.

// All C++ keywords through C++20/23 plus contextual specifiers (override, final, import, module).
const CPP_KEYWORDS = new Set([
  'alignas', 'alignof', 'and', 'and_eq', 'asm', 'auto', 'bitand', 'bitor',
  'break', 'case', 'catch', 'class', 'co_await', 'co_return', 'co_yield',
  'compl', 'concept', 'const', 'consteval', 'constexpr', 'constinit',
  'const_cast', 'continue', 'decltype', 'default', 'delete', 'do',
  'dynamic_cast', 'else', 'enum', 'explicit', 'export', 'extern', 'false',
  'final', 'for', 'friend', 'goto', 'if', 'import', 'inline', 'module',
  'mutable', 'namespace', 'new', 'noexcept', 'not', 'not_eq', 'nullptr',
  'operator', 'or', 'or_eq', 'override', 'private', 'protected', 'public',
  'register', 'reinterpret_cast', 'requires', 'return', 'sizeof', 'static',
  'static_assert', 'static_cast', 'struct', 'switch', 'template', 'this',
  'thread_local', 'throw', 'true', 'try', 'typedef', 'typeid', 'typename',
  'union', 'using', 'virtual', 'volatile', 'while', 'xor', 'xor_eq',
]);

// Built-in scalar types and commonly used STL type/namespace names for readable highlighting.
const CPP_TYPES = new Set([
  'void', 'bool', 'char', 'char8_t', 'char16_t', 'char32_t', 'wchar_t',
  'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned',
  'size_t', 'ssize_t', 'ptrdiff_t', 'intptr_t', 'uintptr_t',
  'int8_t', 'uint8_t', 'int16_t', 'uint16_t', 'int32_t', 'uint32_t',
  'int64_t', 'uint64_t', 'byte',
  'std', 'string', 'string_view', 'vector', 'array', 'deque', 'list',
  'forward_list', 'map', 'multimap', 'unordered_map', 'set', 'unordered_set',
  'bitset', 'stack', 'queue', 'priority_queue', 'span', 'pair', 'tuple',
  'optional', 'variant', 'monostate', 'any', 'expected', 'unexpected',
  'unique_ptr', 'shared_ptr', 'weak_ptr', 'reference_wrapper', 'function',
  'istream', 'ostream', 'iostream', 'ifstream', 'ofstream', 'istringstream',
  'ostringstream', 'stringstream', 'exception', 'runtime_error', 'logic_error',
  'invalid_argument', 'out_of_range', 'path', 'thread', 'jthread', 'stop_token',
  'mutex', 'scoped_lock', 'unique_lock', 'lock_guard', 'condition_variable',
  'atomic', 'future', 'promise', 'mt19937', 'random_device',
  'uniform_int_distribution', 'steady_clock', 'milliseconds', 'seconds',
  'source_location', 'strong_ordering', 'weak_ordering', 'partial_ordering',
  'coroutine_handle', 'suspend_always', 'suspend_never', 'regex', 'smatch',
]);

// Single-pass tokenizer supporting C++ comments, preprocessor lines, raw string
// literals R"(...)", quoted strings, char literals, C++14 digit-separated
// numbers with optional user-defined suffixes, identifiers, brackets, and operators.
const TOKEN_REGEX = new RegExp(
  '(?<comment>//[^\\n]*|/\\*[\\s\\S]*?\\*/)' +
  '|(?<preproc>^[ \\t]*#[^\\n]*)' +
  '|(?<rawstr>R"(?<delim>[^()\\\\\\s]{0,16})\\([\\s\\S]*?\\)\\k<delim>")' +
  '|(?<string>(?:u8|u|U|L)?"(?:\\\\.|[^"\\\\\\n])*")' +
  '|(?<char>(?:u8|u|U|L)?\'(?:\\\\.|[^\'\\\\\\n])\')' +
  '|(?<number>\\b0[xX][0-9a-fA-F\']+[uUlL]*\\b|\\b0[bB][01\']+[uUlL]*\\b|\\b\\d[\\d\']*\\.?[\\d\']*(?:[eE][+-]?\\d[\\d\']*)?(?:_[A-Za-z]\\w*|[uUlLfF]*))' +
  '|(?<ident>[A-Za-z_]\\w*)' +
  '|(?<bracket>[(){}\\[\\]])' +
  '|(?<punct>[,;])' +
  '|(?<operator><=>|::|->|[+\\-*/%=<>!&|^~?:.]+)' +
  '|(?<space>\\s+)' +
  '|(?<other>.)',
  'gm'
);

// Escape HTML-significant characters before inserting raw token text into innerHTML.
function escapeHtml(text) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, c => chars[c]);
}

// Classify an identifier as a keyword, type, function call, or plain name.
function classifyIdent(name, code, afterIndex) {
  if (CPP_KEYWORDS.has(name)) return `<span class="tok-keyword">${name}</span>`;
  if (CPP_TYPES.has(name)) return `<span class="tok-type">${name}</span>`;
  // PascalCase identifiers (Player, Room, Direction, GameError, ...) are user-defined types/concepts.
  if (/^[A-Z][a-z]/.test(name)) return `<span class="tok-type">${name}</span>`;

  let i = afterIndex;
  while (i < code.length && /\s/.test(code[i])) i++;
  if (code[i] === '(') return `<span class="tok-func">${name}</span>`;

  return name;
}

// Tokenize one C++ source string into HTML with .tok-* spans.
function highlightCpp(code) {
  let html = '';
  TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    const text = match[0];
    const g = match.groups;

    if (g.comment) html += `<span class="tok-comment">${escapeHtml(text)}</span>`;
    else if (g.preproc) html += `<span class="tok-preproc">${escapeHtml(text)}</span>`;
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

// Highlight every <code class="language-cpp"> block once the DOM is ready.
function highlightAllCodeBlocks() {
  document.querySelectorAll('code.language-cpp').forEach(block => {
    block.innerHTML = highlightCpp(block.textContent);
  });
}

document.addEventListener('DOMContentLoaded', highlightAllCodeBlocks);
