// terminal.js — Linux-style terminal running over the matrix rain

(function () {

const output      = document.getElementById('term-output');
const typed       = document.getElementById('term-typed');
const cursor      = document.getElementById('term-cursor');
const inputRow    = document.getElementById('term-input-row');
const termBody    = document.getElementById('term-body');
const zoomInBtn   = document.getElementById('term-zoom-in');
const zoomOutBtn  = document.getElementById('term-zoom-out');
const zoomResetEl = document.getElementById('term-zoom-reset');

const STORAGE_SCALE_KEY = 'vpos_term_scale';
const STORAGE_FONT_KEY  = 'vpos_term_font_size';
const TERM_SCALE_MIN    = 0.7;
const TERM_SCALE_MAX    = 1.5;
const TERM_SCALE_STEP   = 0.1;
const TERM_FONT_DEFAULT = 14;
const TERM_FONT_MIN     = 8;
const TERM_FONT_MAX     = 36;
let   termScale         = 1.0;
let   customFontPx      = null;

function syncFontVars() {
    const px = customFontPx !== null
        ? customFontPx
        : Math.round(TERM_FONT_DEFAULT * termScale * 10) / 10;
    document.documentElement.style.setProperty('--term-font-size', `${px}px`);
    return px;
}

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
            // Ignore storage errors
        }
    }
    return pct;
}

function applyFontSize(px, persist = true) {
    customFontPx = Math.max(TERM_FONT_MIN, Math.min(TERM_FONT_MAX, Math.round(px * 10) / 10));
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

function clearFontSize(persist = true) {
    customFontPx = null;
    if (persist) {
        try {
            localStorage.removeItem(STORAGE_FONT_KEY);
        } catch {
            // Ignore storage errors
        }
    }
    return syncFontVars();
}

try {
    const savedFont = parseFloat(localStorage.getItem(STORAGE_FONT_KEY));
    if (!Number.isNaN(savedFont) && savedFont >= TERM_FONT_MIN && savedFont <= TERM_FONT_MAX) {
        customFontPx = Math.round(savedFont * 10) / 10;
    }
    const saved = parseFloat(localStorage.getItem(STORAGE_SCALE_KEY));
    applyTerminalScale(Number.isNaN(saved) ? 1.0 : saved, false);
} catch {
    applyTerminalScale(1.0, false);
}

if (zoomInBtn) {
    zoomInBtn.addEventListener('click', () => {
        if (customFontPx !== null) applyFontSize(customFontPx + 1);
        applyTerminalScale(termScale + TERM_SCALE_STEP);
        zoomInBtn.blur();
    });
}
if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', () => {
        if (customFontPx !== null) applyFontSize(customFontPx - 1);
        applyTerminalScale(termScale - TERM_SCALE_STEP);
        zoomOutBtn.blur();
    });
}
if (zoomResetEl) {
    zoomResetEl.addEventListener('click', () => {
        clearFontSize();
        applyTerminalScale(1.0);
        zoomResetEl.blur();
    });
}

let   inputBuf = '';      // current line being typed
const history  = [];      // command history
let   histIdx  = -1;      // history navigation index

let cwd = '~';

const locations = [
    {
        character_id: 'ia-661er0r',
        coordinate: { x: 148, y: 32, z: -76 },
        address: 'Setor Prisma, Torre 7, passarela suspensa leste',
        description: 'Plataforma elevada com vista para o núcleo verde da cidade, cercada por painéis de vidro e tráfego aéreo baixo.',
    },
    {
        character_id: 'sentinela-04',
        coordinate: { x: -24, y: 6, z: 113 },
        address: 'Distrito Submerso, doca 3, corredor de manutenção',
        description: 'Trecho escuro e úmido abaixo do nível da rua, iluminado por sinais de emergência e cabos expostos.',
    },
];

// ── Boot message ──────────────────────────────────────────────────────────────
const BOOT = [
    '  (Jogo em construção) Bem-vindo à realidade 7306, você é ia-661er0r, digite ajuda para começar.',
    '  Use + / - (ou Ctrl++ / Ctrl+-) para aumentar ou reduzir o tamanho do terminal e da fonte.',
    '',
];

// ── Commands ──────────────────────────────────────────────────────────────────
const COMMANDS = {

    ajuda() {
        return [
            'Comandos disponíveis:',
            '  localizar alvo <identificador>',
            '  + / -         Aumentar ou reduzir o tamanho do terminal e da fonte (ou Ctrl++ / Ctrl+- / Ctrl+0)',
            '  :font <8-36>  Definir tamanho da fonte em px (ex.: :font 14), :font show ou :font reset',
        ];
    },

    font(args) {
        const sub = (args[0] || '').toLowerCase();
        if (sub === 'show') {
            const px = syncFontVars();
            return [`Fonte atual: ${px}px (${customFontPx !== null ? 'personalizada' : 'automática'}, terminal: ${Math.round(termScale * 100)}%)`];
        }
        if (sub === 'reset') {
            const px = clearFontSize();
            return [`Fonte restaurada para ${px}px (automática)`];
        }
        const num = Number(sub);
        if (sub !== '' && !Number.isNaN(num)) {
            const applied = applyFontSize(num);
            return [`Tamanho da fonte definido para ${applied}px`];
        }
        return [`Uso: :font <${TERM_FONT_MIN}-${TERM_FONT_MAX}> | :font show | :font reset`];
    },

    ':font'(args) {
        return COMMANDS.font(args);
    },

    localizar(args) {
        if (args[0] !== 'alvo' || !args[1]) {
            return ['Uso: localizar alvo <identificador>'];
        }

        const identificador = args.slice(1).join(' ');
        const location = locations.find(
            (entry) => entry.character_id.toLowerCase() === identificador.toLowerCase()
        );

        if (!location) {
            return [
                `Procurando alvo ${identificador}...`,
                'Nenhum sinal correspondente encontrado na malha de realidade 7306.',
                '',
            ];
        }

        return [
            `Procurando alvo ${identificador}...`,
            'Sinal captado.',
            `Alvo ${location.character_id} localizado na malha de realidade 7306.`,
            `Coordenadas: x=${location.coordinate.x}, y=${location.coordinate.y}, z=${location.coordinate.z}`,
            `Endereço: ${location.address}`,
            `Descrição: ${location.description}`,
            '',
        ];
    },
};

// ── Output helpers ────────────────────────────────────────────────────────────
function printLine(text, cls = 'output') {
    const line      = document.createElement('span');
    line.className  = `term-line ${cls}`;
    line.textContent = text;
    output.appendChild(line);
    output.appendChild(document.createTextNode('\n'));
}

function printPromptEcho(text) {
    printLine(`visitor@realidades-aninhadas:~$ ${text}`, 'prompt');
}

function updatePrompt() {
    const display = cwd.replace('~', '/home/visitor');
    document.getElementById('term-prompt').textContent =
        `visitor@realidades-aninhadas:${display}$  `;
    document.getElementById('term-title').textContent =
        `visitor@realidades-aninhadas: ${display}`;
}

function scrollBottom() {
    termBody.scrollTop = termBody.scrollHeight;
}

// ── Command execution ─────────────────────────────────────────────────────────
function runCommand(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return;

    history.unshift(trimmed);
    histIdx = -1;

    printPromptEcho(trimmed);

    const [cmd, ...args] = trimmed.split(/\s+/);
    const handler = COMMANDS[cmd];

    if (!handler) {
        printLine(`comando não encontrado: ${cmd}`, 'error');
    } else {
        const lines = handler(args);
        if (lines) lines.forEach(l => printLine(l));
    }
    scrollBottom();
}

// ── Keyboard input ────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
    // Ctrl/Cmd + (+ / = / - / 0) redimensiona o terminal a qualquer momento
    if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_' || e.key === '0')) {
        e.preventDefault();
        if (e.key === '+' || e.key === '=') {
            if (customFontPx !== null) applyFontSize(customFontPx + 1);
            applyTerminalScale(termScale + TERM_SCALE_STEP);
        } else if (e.key === '-' || e.key === '_') {
            if (customFontPx !== null) applyFontSize(customFontPx - 1);
            applyTerminalScale(termScale - TERM_SCALE_STEP);
        } else {
            clearFontSize();
            applyTerminalScale(1.0);
        }
        return;
    }

    // Teclas + / - redimensionam o terminal quando a linha de comando estiver vazia
    if (!e.ctrlKey && !e.metaKey && !e.altKey && inputBuf.length === 0 && (e.key === '+' || e.key === '-')) {
        e.preventDefault();
        if (customFontPx !== null) applyFontSize(customFontPx + (e.key === '+' ? 1 : -1));
        applyTerminalScale(termScale + (e.key === '+' ? TERM_SCALE_STEP : -TERM_SCALE_STEP));
        return;
    }

    // Ignore modifier-only keys
    if (e.ctrlKey && e.key === 'l') {
        e.preventDefault();
        output.innerHTML = '';
        return;
    }

    switch (e.key) {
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
            // Only printable single characters
            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
                inputBuf += e.key;
            }
    }

    typed.textContent = inputBuf;
});

// ── Boot sequence ─────────────────────────────────────────────────────────────
BOOT.forEach(line => printLine(line));
scrollBottom();

})();
