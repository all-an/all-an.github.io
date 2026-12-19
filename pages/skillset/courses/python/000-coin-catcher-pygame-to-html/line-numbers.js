// Adds a line-number gutter to every multi-line code block on this page.
// Runs after python-highlight.js (loaded first in index.html) so it numbers
// the already-highlighted markup rather than plain text.

// Wrap a multi-line <pre><code> block with a non-selectable line-number gutter.
function addLineNumbers(pre) {
  const code = pre.querySelector('code');
  if (!code) return;

  const lineCount = code.textContent.split('\n').length;
  // Single-line commands look cleaner without a "1" gutter.
  if (lineCount < 2) return;

  const numbers = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n');

  const gutter = document.createElement('span');
  gutter.className = 'line-numbers';
  gutter.setAttribute('aria-hidden', 'true');
  gutter.textContent = numbers;

  const codeLines = document.createElement('span');
  codeLines.className = 'code-lines';
  codeLines.innerHTML = code.innerHTML;

  code.innerHTML = '';
  code.append(gutter, codeLines);
  pre.classList.add('has-line-numbers');
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.step pre').forEach(addLineNumbers);
});
