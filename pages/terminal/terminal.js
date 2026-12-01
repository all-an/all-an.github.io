// terminal.js — Interactive Linux-style pseudo-terminal running over the Matrix rain

(function () {

// Prefix used to persist virtual files as plain strings in localStorage
const STORAGE_FILE_PREFIX = 'vpos_file:';
// Key used to persist the user's preferred terminal size scale
const STORAGE_SCALE_KEY   = 'vpos_term_scale';
const STORAGE_FONT_KEY    = 'vpos_term_font_size';
const TERM_SCALE_MIN      = 0.7;
const TERM_SCALE_MAX      = 1.5;
const TERM_SCALE_STEP     = 0.1;
const TERM_FONT_DEFAULT   = 14;
const TERM_FONT_MIN       = 8;
const TERM_FONT_MAX       = 36;

const output      = document.getElementById('term-output');
const typed       = document.getElementById('term-typed');
const termBody    = document.getElementById('term-body');
const termShell   = document.getElementById('term-shell');
const termPrompt  = document.getElementById('term-prompt');
const termTitle   = document.getElementById('term-title');
const zoomInBtn   = document.getElementById('term-zoom-in');
const zoomOutBtn  = document.getElementById('term-zoom-out');
const zoomResetEl = document.getElementById('term-zoom-reset');

let   termScale    = 1.0;
let   customFontPx = null; // null = auto-follow termScale (14px * termScale)

// Syncs all CSS font-size custom properties with the active scale and optional custom `:font <N>` override.
function syncFontVars() {
    const rootStyle = document.documentElement.style;
    if (customFontPx !== null) {
        rootStyle.setProperty('--term-font-size', `${customFontPx}px`);
        rootStyle.setProperty('--vim-course-font-size', `${customFontPx}px`);
        rootStyle.setProperty('--vim-comment-font-size', `${Math.round((customFontPx + 0.5) * 10) / 10}px`);
    } else {
        const autoPx = Math.round(TERM_FONT_DEFAULT * termScale * 10) / 10;
        rootStyle.setProperty('--term-font-size', `${autoPx}px`);
        rootStyle.removeProperty('--vim-course-font-size');
        rootStyle.removeProperty('--vim-comment-font-size');
    }
}

// Returns the active rendered font size in px (checks course mode when no explicit `:font` override is set).
function getEffectiveFontPx() {
    if (customFontPx !== null) {
        return customFontPx;
    }
    const vimEl = document.getElementById('vim-container');
    if (vimEl && vimEl.classList.contains('active') && vimEl.classList.contains('course-mode')) {
        return Math.round(15.5 * termScale * 10) / 10;
    }
    return Math.round(TERM_FONT_DEFAULT * termScale * 10) / 10;
}

// Applies a clamped scale factor to the terminal window, fonts, and titlebar readout.
function applyTerminalScale(nextScale, persist = true) {
    const rounded = Math.round(nextScale * 10) / 10;
    termScale = Math.max(TERM_SCALE_MIN, Math.min(TERM_SCALE_MAX, rounded));
    document.documentElement.style.setProperty('--term-scale', String(termScale));
    syncFontVars();
    const pct = Math.round(termScale * 100);
    if (zoomResetEl) {
        zoomResetEl.textContent = `${pct}%`;
    }
    if (persist) {
        try {
            localStorage.setItem(STORAGE_SCALE_KEY, String(termScale));
        } catch {
            // Ignore storage errors in restricted browsing contexts
        }
    }
    return pct;
}

// Sets an explicit font size in px (`:font <N>`), clamped to [8, 36], and persists it.
function applyFontSize(px, persist = true) {
    const clamped = Math.max(TERM_FONT_MIN, Math.min(TERM_FONT_MAX, Math.round(px * 10) / 10));
    customFontPx = clamped;
    syncFontVars();
    if (persist) {
        try {
            localStorage.setItem(STORAGE_FONT_KEY, String(customFontPx));
        } catch {
            // Ignore storage errors
        }
    }
    return customFontPx;
}

// Clears the explicit font override so font size follows `--term-scale` again.
function clearFontSize(persist = true) {
    customFontPx = null;
    syncFontVars();
    if (persist) {
        try {
            localStorage.removeItem(STORAGE_FONT_KEY);
        } catch {
            // Ignore storage errors
        }
    }
    return getEffectiveFontPx();
}

function loadSavedTerminalScale() {
    try {
        const savedFont = parseFloat(localStorage.getItem(STORAGE_FONT_KEY));
        if (!Number.isNaN(savedFont) && savedFont >= TERM_FONT_MIN && savedFont <= TERM_FONT_MAX) {
            customFontPx = Math.round(savedFont * 10) / 10;
        }
        const saved = parseFloat(localStorage.getItem(STORAGE_SCALE_KEY));
        if (!Number.isNaN(saved)) {
            applyTerminalScale(saved, false);
            return;
        }
    } catch {
        // Ignore storage read errors
    }
    applyTerminalScale(1.0, false);
}

window.TerminalZoom = {
    zoomIn() {
        if (customFontPx !== null) applyFontSize(customFontPx + 1);
        return applyTerminalScale(termScale + TERM_SCALE_STEP);
    },
    zoomOut() {
        if (customFontPx !== null) applyFontSize(customFontPx - 1);
        return applyTerminalScale(termScale - TERM_SCALE_STEP);
    },
    resetZoom() {
        clearFontSize();
        return applyTerminalScale(1.0);
    },
    setFontSize(px) { return applyFontSize(px); },
    resetFontSize() { return clearFontSize(); },
    getFontSize()   { return getEffectiveFontPx(); },
    isCustomFont()  { return customFontPx !== null; },
    getScale()      { return termScale; },
    getPercent()    { return Math.round(termScale * 100); },
    minFont:        TERM_FONT_MIN,
    maxFont:        TERM_FONT_MAX,
};

if (zoomInBtn) {
    zoomInBtn.addEventListener('click', () => {
        window.TerminalZoom.zoomIn();
        zoomInBtn.blur();
    });
}
if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', () => {
        window.TerminalZoom.zoomOut();
        zoomOutBtn.blur();
    });
}
if (zoomResetEl) {
    zoomResetEl.addEventListener('click', () => {
        window.TerminalZoom.resetZoom();
        zoomResetEl.blur();
    });
}
loadSavedTerminalScale();

let   inputBuf = '';      // current line being typed by the visitor
const history  = [];      // executed commands (newest first)
let   histIdx  = -1;      // current position in command history (-1 = live input)
let   hostName = 'guest'; // guest segment shown after "virtualpseudoos@" in the prompt and titlebar

// Default virtual files (stored as plain strings)
const VIRTUAL_FILES = {
    'about.txt': [
        'Allan Pereira Abrahão — Software Developer',
        'Interested in full stack development, programming languages,',
        'cryptocurrencies, learning tools and games.',
        '',
        'Software engineer with a focus on building clean, purposeful products.',
    ].join('\n'),
    'skills.txt': [
        'Software Development:',
        '  - Programming Concepts',
        '  - Clean Code Principles',
        '  - Algorithms',
        '  - AWS',
        '  - Angular',
        '  - Spring Boot',
        '  - Security',
        '',
        'Courses:     Java, Java / Angular / AWS',
        'Mathematics: Mathematics reference',
        'Languages:   English',
    ].join('\n'),
    'contact.txt': [
        'Email:    allan8tech@gmail.com',
        'LinkedIn: https://www.linkedin.com/in/allan-pereira-abrahao/',
        'GitHub:   https://github.com/all-an',
    ].join('\n'),
    'projects.txt': [
        'GitHub:   https://github.com/all-an',
        'Skillset: ../skillset/skillset.html',
        'Chess:    ../games/chess/front-chess-page/front-chess-page.html',
    ].join('\n'),
    'example.py': [
        'def add(a, b):',
        '    return a + b',
        '',
        'x = 10',
        'y = 25',
        'print("Sum:", add(x, y))',
    ].join('\n'),
    'example.c': [
        '#include <stdio.h>',
        '',
        'int factorial(int n) {',
        '    if (n <= 1) return 1;',
        '    return n * factorial(n - 1);',
        '}',
        '',
        'int main() {',
        '    int result = factorial(5);',
        '    printf("5! = %d\\n", result);',
        '    return 0;',
        '}',
    ].join('\n'),
    'example.asm': [
        '; x86-64 NASM Assembly example',
        'section .data',
        '    msg db "Hello from x86-64 Assembly!", 10',
        '    len equ $ - msg',
        '',
        'section .text',
        '    global _start',
        '',
        '_start:',
        '    mov rax, 1      ; sys_write',
        '    mov rdi, 1      ; stdout',
        '    mov rsi, msg    ; buffer address',
        '    mov rdx, len    ; buffer length',
        '    syscall',
        '',
        '    mov rbx, 42     ; compute value in rbx',
        '    add rbx, 8',
        '    print rbx',
        '',
        '    mov rax, 60     ; sys_exit',
        '    xor rdi, rdi',
        '    syscall',
    ].join('\n'),
    'Example.java': [
        'public class Example {',
        '    static int fibonacci(int n) {',
        '        if (n <= 1) {',
        '            return n;',
        '        }',
        '        return fibonacci(n - 1) + fibonacci(n - 2);',
        '    }',
        '',
        '    public static void main(String[] args) {',
        '        for (int i = 0; i < 7; i++) {',
        '            System.out.printf("fib(%d) = %d%n", i, fibonacci(i));',
        '        }',
        '    }',
        '}',
    ].join('\n'),
    'example.odin': [
        'package main',
        'import "core:fmt"',
        '',
        'fibonacci :: proc(n: int) -> int {',
        '    if n <= 1 {',
        '        return n',
        '    }',
        '    return fibonacci(n - 1) + fibonacci(n - 2)',
        '}',
        '',
        'main :: proc() {',
        '    for i in 0..<7 {',
        '        fmt.printf("fib(%d) = %d\\n", i, fibonacci(i))',
        '    }',
        '}',
    ].join('\n'),
};

// Loads any user-saved files (stored as strings under STORAGE_FILE_PREFIX) from localStorage.
function loadSavedFilesFromStorage() {
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(STORAGE_FILE_PREFIX)) {
                const filename = key.slice(STORAGE_FILE_PREFIX.length);
                const content  = localStorage.getItem(key);
                if (filename && typeof content === 'string') {
                    VIRTUAL_FILES[filename] = content;
                }
            }
        }
    } catch {
        // Ignore storage read errors in restricted browsing contexts
    }
}

loadSavedFilesFromStorage();

// ── Boot message ──────────────────────────────────────────────────────────────
const BOOT = [
    'Welcome to VirtualPseudoOS v1.0.0 (tty1)',
    'Type "help" to list available commands. Press + / - (or Ctrl++ / Ctrl+-) to resize terminal.',
    '',
];

// Updates the live prompt and window titlebar when `hostName` changes.
function updatePrompt() {
    termPrompt.textContent = `virtualpseudoos@${hostName}:~$`;
    termTitle.textContent  = `virtualpseudoos@${hostName}: ~`;
}

// Changes the guest name (`virtualpseudoos@<name>`) to whatever the user typed.
function changeHostName(args) {
    const newName = args.join('-').trim();
    if (!newName) {
        return ['Usage: hostname <name>'];
    }
    hostName = newName;
    updatePrompt();
    return [`Prompt updated to virtualpseudoos@${hostName}`];
}

// Executes a Python 3 file from VIRTUAL_FILES using Pyodide and prints stdout/stderr.
function runPythonCommand(args) {
    if (!args[0]) {
        return ['Usage: python <file.py>'];
    }
    const filename = args[0];
    if (typeof VIRTUAL_FILES[filename] === 'undefined') {
        printLine(`python: can't open file '${filename}': [Errno 2] No such file or directory`, 'error');
        return null;
    }

    const rawContent = VIRTUAL_FILES[filename];
    const codeString = Array.isArray(rawContent) ? rawContent.join('\n') : String(rawContent);

    printLine(`Running ${filename} with Python 3 (Pyodide)...`);
    scrollBottom();

    window.PyodideRunner.runPythonFile(codeString)
        .then(({ outLines, errLines }) => {
            outLines.forEach(line => printLine(line, 'output'));
            errLines.forEach(line => printLine(line, 'error'));
            scrollBottom();
        })
        .catch(err => {
            printLine(`Pyodide error: ${err.message || err}`, 'error');
            scrollBottom();
        });

    return null;
}

// Executes a C source file from VIRTUAL_FILES using CasmRunner and prints stdout/stderr.
function runCCommand(args) {
    if (!args[0]) {
        return ['Usage: c <file.c> (or gcc <file.c>)'];
    }
    const filename = args[0];
    if (typeof VIRTUAL_FILES[filename] === 'undefined') {
        printLine(`c: can't open file '${filename}': No such file or directory`, 'error');
        return null;
    }

    const rawContent = VIRTUAL_FILES[filename];
    const codeString = Array.isArray(rawContent) ? rawContent.join('\n') : String(rawContent);

    printLine(`Running ${filename} with C interpreter...`);
    scrollBottom();

    window.CasmRunner.runCFile(codeString)
        .then(({ outLines, errLines }) => {
            outLines.forEach(line => printLine(line, 'output'));
            errLines.forEach(line => printLine(line, 'error'));
            scrollBottom();
        })
        .catch(err => {
            printLine(`C error: ${err.message || err}`, 'error');
            scrollBottom();
        });

    return null;
}

// Executes an x86-64 Assembly file from VIRTUAL_FILES using CasmRunner and prints stdout/stderr.
function runAsmCommand(args) {
    if (!args[0]) {
        return ['Usage: asm <file.asm> (or nasm <file.asm>)'];
    }
    const filename = args[0];
    if (typeof VIRTUAL_FILES[filename] === 'undefined') {
        printLine(`asm: can't open file '${filename}': No such file or directory`, 'error');
        return null;
    }

    const rawContent = VIRTUAL_FILES[filename];
    const codeString = Array.isArray(rawContent) ? rawContent.join('\n') : String(rawContent);

    printLine(`Running ${filename} with x86-64 Assembly interpreter...`);
    scrollBottom();

    window.CasmRunner.runAsmFile(codeString)
        .then(({ outLines, errLines }) => {
            outLines.forEach(line => printLine(line, 'output'));
            errLines.forEach(line => printLine(line, 'error'));
            scrollBottom();
        })
        .catch(err => {
            printLine(`ASM error: ${err.message || err}`, 'error');
            scrollBottom();
        });

    return null;
}

// Executes a Java source file from VIRTUAL_FILES using JavaRunner and prints stdout/stderr.
function runJavaCommand(args) {
    if (!args[0]) {
        return ['Usage: java <File.java> (or javac <File.java>)'];
    }
    const filename = args[0].endsWith('.java') ? args[0] : `${args[0]}.java`;
    if (typeof VIRTUAL_FILES[filename] === 'undefined') {
        printLine(`java: can't open file '${args[0]}': No such file or directory`, 'error');
        return null;
    }

    const rawContent = VIRTUAL_FILES[filename];
    const codeString = Array.isArray(rawContent) ? rawContent.join('\n') : String(rawContent);

    printLine(`Running ${filename} with Java interpreter...`);
    scrollBottom();

    window.JavaRunner.runJavaFile(codeString)
        .then(({ outLines, errLines }) => {
            outLines.forEach(line => printLine(line, 'output'));
            errLines.forEach(line => printLine(line, 'error'));
            scrollBottom();
        })
        .catch(err => {
            printLine(`Java error: ${err.message || err}`, 'error');
            scrollBottom();
        });

    return null;
}

// Executes an Odin source file from VIRTUAL_FILES using OdinRunner and prints stdout/stderr.
function runOdinCommand(args) {
    const fileArg = args[0] === 'run' ? args[1] : args[0];
    if (!fileArg) {
        return ['Usage: odin <file.odin> (or odin run <file.odin>)'];
    }
    const filename = fileArg.endsWith('.odin') ? fileArg : `${fileArg}.odin`;
    if (typeof VIRTUAL_FILES[filename] === 'undefined') {
        printLine(`odin: can't open file '${fileArg}': No such file or directory`, 'error');
        return null;
    }

    const rawContent = VIRTUAL_FILES[filename];
    const codeString = Array.isArray(rawContent) ? rawContent.join('\n') : String(rawContent);

    printLine(`Running ${filename} with Odin interpreter...`);
    scrollBottom();

    window.OdinRunner.runOdinFile(codeString)
        .then(({ outLines, errLines }) => {
            outLines.forEach(line => printLine(line, 'output'));
            errLines.forEach(line => printLine(line, 'error'));
            scrollBottom();
        })
        .catch(err => {
            printLine(`Odin error: ${err.message || err}`, 'error');
            scrollBottom();
        });

    return null;
}

// ── Commands ──────────────────────────────────────────────────────────────────
const COMMANDS = {

    // Lists all supported shell commands and their descriptions.
    help() {
        return [
            'Available commands:',
            '  help              Show this help message',
            '  vim [file]        Open PseudoVimim editor (Ctrl+E evaluates Python, C, ASM, Java, or Odin)',
            '  python <file.py>  Run a Python 3 file using Pyodide',
            '  c <file.c>        Run a C file (also aliased as gcc or cc)',
            '  asm <file.asm>    Run an x86-64 Assembly file (also aliased as nasm)',
            '  java <File.java>  Run a Java source file (also aliased as javac)',
            '  odin <file.odin>  Run an Odin source file (or odin run <file.odin>)',
            '  ls                List files in the current directory',
            '  cat <file>        Print the contents of a file',
            '  hostname <name>   Change "guest" in virtualpseudoos@guest to <name>',
            '  whoami            Print current user',
            '  pwd               Print working directory',
            '  date              Print current system date and time',
            '  echo <text>       Print text to the terminal',
            '  clear             Clear the terminal screen (or Ctrl+L)',
            '  + / -             Increase or reduce terminal & font size (or Ctrl++ / Ctrl+- / Ctrl+0)',
            '  :font <8-36>      Set exact font size in px (e.g. :font 14) or :font show / :font reset',
            '  exit              Return to the main page',
            '',
        ];
    },

    // Launches the in-terminal PseudoVimim editor for a new or existing file.
    vim(args) {
        const filename = args[0] || '';
        termShell.classList.add('hidden');
        window.PseudoVimim.open(filename, VIRTUAL_FILES, (exitMsg) => {
            termShell.classList.remove('hidden');
            if (exitMsg) {
                printLine(exitMsg);
            }
            scrollBottom();
        });
        return null;
    },

    // Runs a Python 3 script file via Pyodide (also aliased as `python3`).
    python:  runPythonCommand,
    python3: runPythonCommand,

    // Runs a C source file via CasmRunner (also aliased as `gcc` and `cc`).
    c:   runCCommand,
    gcc: runCCommand,
    cc:  runCCommand,

    // Runs an x86-64 Assembly source file via CasmRunner (also aliased as `nasm`).
    asm:  runAsmCommand,
    nasm: runAsmCommand,

    // Runs a Java source file via JavaRunner (also aliased as `javac`).
    java:  runJavaCommand,
    javac: runJavaCommand,

    // Runs an Odin source file via OdinRunner.
    odin:  runOdinCommand,

    // Lists all virtual files in /home/visitor.
    ls() {
        return [Object.keys(VIRTUAL_FILES).join('    '), ''];
    },

    // Prints the contents of a named virtual file, or an error if missing.
    cat(args) {
        if (!args[0]) {
            return ['Usage: cat <filename>'];
        }
        const file = VIRTUAL_FILES[args[0]];
        if (typeof file === 'undefined') {
            return [`cat: ${args[0]}: No such file or directory`];
        }
        const lines = Array.isArray(file) ? file : String(file).split('\n');
        return [...lines, ''];
    },

    // Changes the host segment after `virtualpseudoos@` (also aliased as `guest`).
    hostname: changeHostName,
    guest:    changeHostName,

    // Prints the active guest name (the segment after `@`).
    whoami() {
        return [hostName];
    },

    // Prints the active working directory.
    pwd() {
        return ['/home/visitor'];
    },

    // Prints the current local timestamp.
    date() {
        return [new Date().toString()];
    },

    // Echoes the provided arguments back to the output area.
    echo(args) {
        return [args.join(' ')];
    },

    // Clears all previous lines from the terminal output container.
    clear() {
        output.innerHTML = '';
        return null;
    },

    // Shows or changes the terminal font size (`font 14`, `:font 14`, `:font show`, `:font reset`).
    font(args) {
        const sub = (args[0] || '').toLowerCase();
        if (sub === 'show') {
            const px = window.TerminalZoom.getFontSize();
            const mode = window.TerminalZoom.isCustomFont() ? 'custom' : 'auto';
            return [`Font size: ${px}px (${mode}, window: ${window.TerminalZoom.getPercent()}%)`];
        }
        if (sub === 'reset') {
            const px = window.TerminalZoom.resetFontSize();
            return [`Font size reset to ${px}px (auto)`];
        }
        const num = Number(sub);
        if (sub !== '' && !Number.isNaN(num)) {
            const applied = window.TerminalZoom.setFontSize(num);
            return [`Font size set to ${applied}px`];
        }
        return [`Usage: :font <${TERM_FONT_MIN}-${TERM_FONT_MAX}> | :font show | :font reset`];
    },

    ':font'(args) {
        return COMMANDS.font(args);
    },

    // Navigates back to the main portfolio page.
    exit() {
        window.location.href = '../../index.html';
        return ['Logging out...'];
    },
};

// ── Output helpers ────────────────────────────────────────────────────────────

// Appends a single styled line to the terminal output area.
function printLine(text, cls = 'output') {
    const line       = document.createElement('span');
    line.className   = `term-line ${cls}`;
    line.textContent = text;
    output.appendChild(line);
}

// Echoes the prompt and command string before printing command results.
function printPromptEcho(text) {
    printLine(`virtualpseudoos@${hostName}:~$ ${text}`, 'prompt');
}

// Scrolls the terminal body so the input row remains visible at the bottom.
function scrollBottom() {
    termBody.scrollTop = termBody.scrollHeight;
}

// Computes the longest shared prefix across a non-empty array of strings.
function findCommonPrefix(strings) {
    let prefix = strings[0];
    for (let i = 1; i < strings.length; i++) {
        while (!strings[i].startsWith(prefix)) {
            prefix = prefix.slice(0, -1);
        }
    }
    return prefix;
}

// Completes command names (first token) or filenames from VIRTUAL_FILES (subsequent tokens) on Tab.
function handleTabCompletion() {
    const lastSpaceIdx = inputBuf.lastIndexOf(' ');
    const isCommandPos = lastSpaceIdx === -1;
    const prefixPart   = isCommandPos ? '' : inputBuf.slice(0, lastSpaceIdx + 1);
    const partial      = isCommandPos ? inputBuf : inputBuf.slice(lastSpaceIdx + 1);

    const candidates = isCommandPos
        ? Object.keys(COMMANDS)
        : Object.keys(VIRTUAL_FILES);

    const matches = candidates.filter(name => name.startsWith(partial));
    if (matches.length === 0) {
        return;
    }

    if (matches.length === 1) {
        const suffix = isCommandPos ? ' ' : '';
        inputBuf = prefixPart + matches[0] + suffix;
        return;
    }

    // Multiple matches: complete up to the longest common prefix, or list matches if already there
    const common = findCommonPrefix(matches);
    if (common.length > partial.length) {
        inputBuf = prefixPart + common;
    } else {
        printPromptEcho(inputBuf);
        printLine(matches.join('    '), 'output');
        scrollBottom();
    }
}

// ── Command execution ─────────────────────────────────────────────────────────

// Parses and executes a raw command line string entered by the visitor.
function runCommand(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        printPromptEcho('');
        scrollBottom();
        return;
    }

    history.unshift(trimmed);
    histIdx = -1;

    printPromptEcho(trimmed);

    const [cmd, ...args] = trimmed.split(/\s+/);
    const handler = COMMANDS[cmd.toLowerCase()];

    if (!handler) {
        printLine(`command not found: ${cmd}. Type "help" for available commands.`, 'error');
    } else {
        const lines = handler(args);
        if (lines) lines.forEach(l => printLine(l));
    }
    scrollBottom();
}

// ── Keyboard input ────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
    // Ctrl/Cmd + (+ / = / - / 0) resizes the terminal from anywhere in shell mode
    if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_' || e.key === '0')) {
        e.preventDefault();
        if (e.key === '+' || e.key === '=') {
            window.TerminalZoom.zoomIn();
        } else if (e.key === '-' || e.key === '_') {
            window.TerminalZoom.zoomOut();
        } else {
            window.TerminalZoom.resetZoom();
        }
        return;
    }

    // Plain + / - resizes the terminal when the shell command line is empty
    if (!e.ctrlKey && !e.metaKey && !e.altKey && inputBuf.length === 0 && (e.key === '+' || e.key === '-')) {
        e.preventDefault();
        if (e.key === '+') {
            window.TerminalZoom.zoomIn();
        } else {
            window.TerminalZoom.zoomOut();
        }
        return;
    }

    // Ctrl+L clears the terminal screen
    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        output.innerHTML = '';
        return;
    }

    switch (e.key) {
        case 'Tab':
            e.preventDefault();
            handleTabCompletion();
            break;

        case 'Enter':
            runCommand(inputBuf);
            inputBuf = '';
            break;

        case 'Backspace':
            inputBuf = inputBuf.slice(0, -1);
            break;

        case 'ArrowUp':
            e.preventDefault();
            if (histIdx < history.length - 1) {
                histIdx++;
                inputBuf = history[histIdx];
            }
            break;

        case 'ArrowDown':
            e.preventDefault();
            if (histIdx > 0) {
                histIdx--;
                inputBuf = history[histIdx];
            } else {
                histIdx  = -1;
                inputBuf = '';
            }
            break;

        default:
            // Only append printable single characters
            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
                inputBuf += e.key;
            }
    }

    typed.textContent = inputBuf;
});

// ── Boot sequence ─────────────────────────────────────────────────────────────
BOOT.forEach(line => printLine(line));
scrollBottom();

const courseParam = new URLSearchParams(window.location.search).get('course');
if (courseParam === 'c' && window.CCourse) {
    window.CCourse.setupTerminal({
        commands:     COMMANDS,
        virtualFiles: VIRTUAL_FILES,
        termShell,
        printLine,
        scrollBottom,
    });
} else if (courseParam === 'java' && window.JavaCourse) {
    window.JavaCourse.setupTerminal({
        commands:     COMMANDS,
        virtualFiles: VIRTUAL_FILES,
        termShell,
        printLine,
        scrollBottom,
    });
} else if (courseParam === 'odin' && window.OdinCourse) {
    window.OdinCourse.setupTerminal({
        commands:     COMMANDS,
        virtualFiles: VIRTUAL_FILES,
        termShell,
        printLine,
        scrollBottom,
    });
}

})();
