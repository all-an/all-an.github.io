// casm-runner.js — In-browser C and x86-64 Assembly (NASM/Intel) interpreter for the terminal and PseudoVimim

(function () {

// Maximum number of AST nodes or assembly instructions executed per run to prevent infinite loops
const MAX_EXECUTION_STEPS = 100000;
// Default stack pointer base address in the virtual x86-64 memory space (bytes)
const ASM_STACK_BASE      = 65536;
// Word size in bytes for 64-bit stack push/pop operations
const ASM_WORD_BYTES      = 8;

// ══════════════════════════════════════════════════════════════════════════════
// PART 1 — C LANGUAGE INTERPRETER (WITH POINTERS, STRUCTS, HEAP & INLINE ASM)
// ══════════════════════════════════════════════════════════════════════════════

// C type and qualifier keywords recognized by the declaration and cast parser
const C_TYPE_KEYWORDS = new Set([
    'int', 'long', 'short', 'char', 'float', 'double', 'void', 'bool', '_Bool',
    'unsigned', 'signed', 'size_t', 'ssize_t', 'ptrdiff_t', 'uintptr_t', 'intptr_t',
    'int8_t', 'uint8_t', 'int16_t', 'uint16_t', 'int32_t', 'uint32_t', 'int64_t', 'uint64_t',
    'const', 'volatile', 'static', 'extern', 'register', 'inline', 'restrict',
]);

const C_QUALIFIER_KEYWORDS = new Set([
    'const', 'volatile', 'static', 'extern', 'register', 'inline', 'restrict',
]);

const C_BUILTINS_CONST = {
    INT_MAX:    2147483647,
    INT_MIN:    -2147483648,
    INT32_MAX:  2147483647,
    INT32_MIN:  -2147483648,
    UINT_MAX:   4294967295,
    UINT32_MAX: 4294967295,
    SHRT_MAX:   32767,
    SHRT_MIN:   -32768,
    UCHAR_MAX:  255,
    CHAR_BIT:   8,
    EOF:        -1,
};

// Strips comments and applies `#define` object/function-like macros & `#ifdef`/`#ifndef` blocks while keeping line counts intact.
function preprocessCCode(rawSource) {
    const objMacros = {};
    const fnMacros  = {};

    // Remove multi-line /* ... */ comments while preserving newlines inside them
    const cleaned = rawSource.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
    const lines = cleaned.split('\n');
    const condStack = [];

    function isActive() {
        return condStack.every((frame) => frame.active);
    }

    // Strip single-line // comments without touching string or char literals
    function stripLineComment(line) {
        let inStr = false;
        let quote = '';
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inStr) {
                if (ch === '\\') { i++; continue; }
                if (ch === quote) inStr = false;
            } else if (ch === '"' || ch === '\'') {
                inStr = true;
                quote = ch;
            } else if (ch === '/' && line[i + 1] === '/') {
                return line.slice(0, i);
            }
        }
        return line;
    }

    // Expand function-like macro invocations `NAME(a, b)` respecting nested parens
    function expandFnMacros(text) {
        let out = text;
        for (let pass = 0; pass < 4; pass++) {
            let changed = false;
            for (const [name, def] of Object.entries(fnMacros)) {
                const re = new RegExp(`\\b${name}\\s*\\(`, 'g');
                let match;
                while ((match = re.exec(out)) !== null) {
                    const startIdx = match.index;
                    let idx = re.lastIndex;
                    let depth = 1;
                    let argBuf = '';
                    const args = [];
                    let inQ = false;
                    let qCh = '';
                    while (idx < out.length && depth > 0) {
                        const ch = out[idx];
                        if (inQ) {
                            argBuf += ch;
                            if (ch === '\\' && idx + 1 < out.length) {
                                argBuf += out[++idx];
                            } else if (ch === qCh) {
                                inQ = false;
                            }
                        } else if (ch === '"' || ch === '\'') {
                            inQ = true;
                            qCh = ch;
                            argBuf += ch;
                        } else if (ch === '(') {
                            depth++;
                            argBuf += ch;
                        } else if (ch === ')') {
                            depth--;
                            if (depth === 0) {
                                if (argBuf.trim() !== '' || args.length > 0) {
                                    args.push(argBuf.trim());
                                }
                            } else {
                                argBuf += ch;
                            }
                        } else if (ch === ',' && depth === 1) {
                            args.push(argBuf.trim());
                            argBuf = '';
                        } else {
                            argBuf += ch;
                        }
                        idx++;
                    }
                    if (depth === 0) {
                        let body = def.body;
                        def.params.forEach((p, pIdx) => {
                            const val = args[pIdx] ?? '';
                            body = body.replace(new RegExp(`\\b${p}\\b`, 'g'), val);
                        });
                        out = out.slice(0, startIdx) + body + out.slice(idx);
                        changed = true;
                        break;
                    }
                }
            }
            if (!changed) break;
        }
        return out;
    }

    // Expand object-like macros outside string literals (iterating to resolve nested macros)
    function expandObjMacros(text) {
        const names = Object.keys(objMacros);
        if (names.length === 0) return text;
        let current = text;
        for (let pass = 0; pass < 6; pass++) {
            let result = '';
            let changed = false;
            let i = 0;
            while (i < current.length) {
                const ch = current[i];
                if (ch === '"' || ch === '\'') {
                    const q = ch;
                    let end = i + 1;
                    while (end < current.length) {
                        if (current[end] === '\\') { end += 2; continue; }
                        if (current[end] === q) { end++; break; }
                        end++;
                    }
                    result += current.slice(i, end);
                    i = end;
                } else if (/[A-Za-z_]/.test(ch)) {
                    let end = i + 1;
                    while (end < current.length && /\w/.test(current[end])) end++;
                    const word = current.slice(i, end);
                    if (Object.prototype.hasOwnProperty.call(objMacros, word)) {
                        result += objMacros[word];
                        changed = true;
                    } else {
                        result += word;
                    }
                    i = end;
                } else {
                    result += ch;
                    i++;
                }
            }
            current = result;
            if (!changed) break;
        }
        return current;
    }

    const processedLines = lines.map((line) => {
        const noComment = stripLineComment(line);
        const trimmed   = noComment.trim();

        if (trimmed.startsWith('#')) {
            const ifdefMatch = trimmed.match(/^#\s*ifdef\s+([A-Za-z_]\w*)/);
            if (ifdefMatch) {
                const defined = Object.prototype.hasOwnProperty.call(objMacros, ifdefMatch[1])
                    || Object.prototype.hasOwnProperty.call(fnMacros, ifdefMatch[1]);
                condStack.push({ active: isActive() && defined, seenTrue: defined });
                return '';
            }
            const ifndefMatch = trimmed.match(/^#\s*ifndef\s+([A-Za-z_]\w*)/);
            if (ifndefMatch) {
                const defined = Object.prototype.hasOwnProperty.call(objMacros, ifndefMatch[1])
                    || Object.prototype.hasOwnProperty.call(fnMacros, ifndefMatch[1]);
                condStack.push({ active: isActive() && !defined, seenTrue: !defined });
                return '';
            }
            if (/^#\s*else\b/.test(trimmed)) {
                if (condStack.length > 0) {
                    const top = condStack[condStack.length - 1];
                    const parentActive = condStack.slice(0, -1).every((f) => f.active);
                    top.active = parentActive && !top.seenTrue;
                    top.seenTrue = true;
                }
                return '';
            }
            if (/^#\s*endif\b/.test(trimmed)) {
                condStack.pop();
                return '';
            }
            if (!isActive()) return '';

            const undefMatch = trimmed.match(/^#\s*undef\s+([A-Za-z_]\w*)/);
            if (undefMatch) {
                delete objMacros[undefMatch[1]];
                delete fnMacros[undefMatch[1]];
                return '';
            }
            const fnMatch = trimmed.match(/^#\s*define\s+([A-Za-z_]\w*)\(([^)]*)\)\s*(.*)$/);
            if (fnMatch) {
                const params = fnMatch[2].trim() ? fnMatch[2].split(',').map((s) => s.trim()) : [];
                fnMacros[fnMatch[1]] = { params, body: fnMatch[3].trim() };
                return '';
            }
            const defMatch = trimmed.match(/^#\s*define\s+([A-Za-z_]\w*)(?:\s+(.*))?$/);
            if (defMatch) {
                objMacros[defMatch[1]] = (defMatch[2] ?? '1').trim();
            }
            return '';
        }

        if (!isActive()) return '';
        let expanded = expandFnMacros(noComment);
        expanded = expandObjMacros(expanded);
        return expanded;
    });

    return processedLines.join('\n');
}

// Converts preprocessed C source code into a flat stream of typed lexical tokens.
function tokenizeC(source) {
    const tokens = [];
    let i    = 0;
    let line = 1;

    const multiCharOps = [
        '<<=', '>>=', '++', '--', '==', '!=', '<=', '>=', '&&', '||',
        '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '->',
    ];

    while (i < source.length) {
        const ch = source[i];

        if (ch === '\n') {
            line++;
            i++;
            continue;
        }
        if (/\s/.test(ch)) {
            i++;
            continue;
        }

        // String literal "..." (adjacent string literals are merged automatically in parser or here)
        if (ch === '"') {
            let str = '';
            i++;
            while (i < source.length && source[i] !== '"') {
                if (source[i] === '\\' && i + 1 < source.length) {
                    const esc = source[i + 1];
                    if (esc === 'n') str += '\n';
                    else if (esc === 't') str += '\t';
                    else if (esc === 'r') str += '\r';
                    else if (esc === '0') str += '\0';
                    else if (esc === '\\') str += '\\';
                    else if (esc === '"') str += '"';
                    else str += esc;
                    i += 2;
                } else {
                    if (source[i] === '\n') line++;
                    str += source[i++];
                }
            }
            i++; // skip closing quote
            tokens.push({ type: 'STRING', value: str, line });
            continue;
        }

        // Character literal 'a'
        if (ch === '\'') {
            let charVal = 0;
            i++;
            if (source[i] === '\\' && i + 1 < source.length) {
                const esc = source[i + 1];
                if (esc === 'n') charVal = 10;
                else if (esc === 't') charVal = 9;
                else if (esc === 'r') charVal = 13;
                else if (esc === '0') charVal = 0;
                else charVal = esc.charCodeAt(0);
                i += 2;
            } else if (i < source.length) {
                charVal = source.charCodeAt(i++);
            }
            if (source[i] === '\'') i++;
            tokens.push({ type: 'NUMBER', value: charVal, isChar: true, line });
            continue;
        }

        // Numeric literal (hexadecimal 0x..., binary 0b..., or decimal/float)
        if (/\d/.test(ch)) {
            let numStr = '';
            if (ch === '0' && (source[i + 1] === 'x' || source[i + 1] === 'X')) {
                numStr = '0x';
                i += 2;
                while (i < source.length && /[0-9a-fA-F]/.test(source[i])) {
                    numStr += source[i++];
                }
                let unsigned = false;
                while (i < source.length && /[uUlL]/.test(source[i])) {
                    if (source[i] === 'u' || source[i] === 'U') unsigned = true;
                    i++;
                }
                tokens.push({ type: 'NUMBER', value: parseInt(numStr, 16), unsigned, line });
            } else if (ch === '0' && (source[i + 1] === 'b' || source[i + 1] === 'B')) {
                i += 2;
                while (i < source.length && /[01]/.test(source[i])) {
                    numStr += source[i++];
                }
                while (i < source.length && /[uUlL]/.test(source[i])) i++;
                tokens.push({ type: 'NUMBER', value: parseInt(numStr || '0', 2), line });
            } else {
                let isFloat = false;
                while (i < source.length && (/\d/.test(source[i]) || (source[i] === '.' && /\d/.test(source[i + 1] || '')))) {
                    if (source[i] === '.') isFloat = true;
                    numStr += source[i++];
                }
                if (source[i] === 'e' || source[i] === 'E') {
                    isFloat = true;
                    numStr += source[i++];
                    if (source[i] === '+' || source[i] === '-') numStr += source[i++];
                    while (i < source.length && /\d/.test(source[i])) numStr += source[i++];
                }
                let unsigned = false;
                while (i < source.length && /[uUlLfF]/.test(source[i])) {
                    if (source[i] === 'u' || source[i] === 'U') unsigned = true;
                    if (source[i] === 'f' || source[i] === 'F') isFloat = true;
                    i++;
                }
                tokens.push({
                    type:  'NUMBER',
                    value: isFloat ? parseFloat(numStr) : parseInt(numStr, 10),
                    isFloat,
                    unsigned,
                    line,
                });
            }
            continue;
        }

        // Identifier or keyword
        if (/[A-Za-z_]/.test(ch)) {
            let ident = '';
            while (i < source.length && /\w/.test(source[i])) {
                ident += source[i++];
            }
            tokens.push({ type: 'IDENT', value: ident, line });
            continue;
        }

        // Multi-character operators
        const matchedOp = multiCharOps.find((op) => source.startsWith(op, i));
        if (matchedOp) {
            tokens.push({ type: 'OP', value: matchedOp, line });
            i += matchedOp.length;
            continue;
        }

        // Single-character punctuation or operator
        tokens.push({ type: 'OP', value: ch, line });
        i++;
    }

    tokens.push({ type: 'EOF', value: '', line });
    return tokens;
}

// Parses a C token stream into an AST containing structs, unions, enums, typedefs, functions, and top-level statements.
function parseCProgram(tokens) {
    let pos = 0;

    const structs    = {}; // name -> { kind: 'struct'|'union', fields: [{ name, type, arraySize }] }
    const typedefs   = {}; // alias -> { targetType, structName?, isFnPtr? }
    const enumConsts = {}; // CONST_NAME -> integer value

    function peek(offset = 0) {
        return tokens[Math.min(pos + offset, tokens.length - 1)];
    }

    function next() {
        return tokens[pos++];
    }

    function matchOp(val) {
        if (peek().type === 'OP' && peek().value === val) {
            pos++;
            return true;
        }
        return false;
    }

    function matchIdent(val) {
        if (peek().type === 'IDENT' && peek().value === val) {
            pos++;
            return true;
        }
        return false;
    }

    function expectOp(val) {
        const tok = peek();
        if (tok.type !== 'OP' || tok.value !== val) {
            throw new Error(`Line ${tok.line}: Expected '${val}', found '${tok.value || tok.type}'`);
        }
        return next();
    }

    // Checks whether the token at `offset` starts a C type specifier.
    function isTypeStart(offset = 0) {
        const tok = peek(offset);
        if (tok.type !== 'IDENT') return false;
        if (C_TYPE_KEYWORDS.has(tok.value)) return true;
        if (tok.value === 'struct' || tok.value === 'union' || tok.value === 'enum') return true;
        if (Object.prototype.hasOwnProperty.call(typedefs, tok.value)) return true;
        return false;
    }

    // Parses `{ field1; field2; }` of a struct or union definition.
    function parseStructFields(tagName, kind) {
        expectOp('{');
        const fields = [];
        while (!matchOp('}') && peek().type !== 'EOF') {
            const fieldBase = parseTypeSpecifier();
            // Function pointer field: `int (*fn)(int, int);`
            if (peek().type === 'OP' && peek().value === '(' && peek(1).type === 'OP' && peek(1).value === '*') {
                expectOp('(');
                expectOp('*');
                const fnName = next().value;
                expectOp(')');
                expectOp('(');
                let depth = 1;
                while (depth > 0 && peek().type !== 'EOF') {
                    if (peek().value === '(') depth++;
                    else if (peek().value === ')') depth--;
                    next();
                }
                expectOp(';');
                fields.push({ name: fnName, type: fieldBase + ' (*)', arraySize: null, isFnPtr: true });
                continue;
            }
            do {
                let ptrs = '';
                while (matchOp('*')) {
                    ptrs += ' *';
                    while (peek().type === 'IDENT' && C_QUALIFIER_KEYWORDS.has(peek().value)) next();
                }
                const fName = next().value;
                let arraySize = null;
                if (matchOp('[')) {
                    if (!matchOp(']')) {
                        arraySize = parseExpression();
                        expectOp(']');
                    }
                }
                fields.push({ name: fName, type: (fieldBase + ptrs).trim(), arraySize });
            } while (matchOp(','));
            expectOp(';');
        }
        const def = { kind, name: tagName, fields };
        if (tagName) structs[tagName] = def;
        return def;
    }

    // Parses an `enum [Name] { A, B = 5, C }` definition and populates `enumConsts`.
    function parseEnumBody(tagName) {
        expectOp('{');
        let nextVal = 0;
        while (!matchOp('}') && peek().type !== 'EOF') {
            const nameTok = next();
            if (nameTok.type !== 'IDENT') break;
            if (matchOp('=')) {
                let sign = 1;
                if (matchOp('-')) sign = -1;
                const vTok = next();
                if (vTok.type === 'NUMBER') {
                    nextVal = sign * vTok.value;
                } else if (vTok.type === 'IDENT' && enumConsts[vTok.value] !== undefined) {
                    nextVal = sign * enumConsts[vTok.value];
                }
            }
            enumConsts[nameTok.value] = nextVal++;
            matchOp(',');
        }
        return tagName || 'enum';
    }

    // Consumes a full C type specifier including qualifiers, struct/union/enum, typedef names, and pointer stars (`*`).
    function parseTypeSpecifier() {
        const parts = [];
        let hasBase = false;

        while (peek().type === 'IDENT') {
            const val = peek().value;
            if (C_QUALIFIER_KEYWORDS.has(val)) {
                parts.push(next().value);
                continue;
            }
            if (val === 'struct' || val === 'union') {
                const kind = next().value;
                let tagName = '';
                if (peek().type === 'IDENT') {
                    tagName = next().value;
                }
                if (peek().type === 'OP' && peek().value === '{') {
                    const anonName = tagName || `__anon_${kind}_${Object.keys(structs).length}`;
                    parseStructFields(anonName, kind);
                    tagName = anonName;
                }
                parts.push(`${kind} ${tagName}`);
                hasBase = true;
                break;
            }
            if (val === 'enum') {
                next();
                let tagName = '';
                if (peek().type === 'IDENT') {
                    tagName = next().value;
                }
                if (peek().type === 'OP' && peek().value === '{') {
                    parseEnumBody(tagName);
                }
                parts.push('int');
                hasBase = true;
                break;
            }
            if (C_TYPE_KEYWORDS.has(val)) {
                parts.push(next().value);
                hasBase = true;
                continue;
            }
            if (!hasBase && Object.prototype.hasOwnProperty.call(typedefs, val)) {
                parts.push(next().value);
                hasBase = true;
                break;
            }
            break;
        }

        while (true) {
            if (matchOp('*')) {
                parts.push('*');
                while (peek().type === 'IDENT' && C_QUALIFIER_KEYWORDS.has(peek().value)) {
                    parts.push(next().value);
                }
            } else {
                break;
            }
        }
        return parts.join(' ');
    }

    // Parses a `typedef ...;` declaration and registers the alias in `typedefs`.
    function parseTypedef() {
        const line = peek().line;
        next(); // consume 'typedef'
        const baseType = parseTypeSpecifier();

        // Function pointer typedef: `typedef int (*BinOp)(int, int);`
        if (peek().type === 'OP' && peek().value === '(' && peek(1).type === 'OP' && peek(1).value === '*') {
            expectOp('(');
            expectOp('*');
            const alias = next().value;
            expectOp(')');
            expectOp('(');
            let depth = 1;
            while (depth > 0 && peek().type !== 'EOF') {
                if (peek().value === '(') depth++;
                else if (peek().value === ')') depth--;
                next();
            }
            expectOp(';');
            typedefs[alias] = { targetType: baseType + ' (*)', isFnPtr: true };
            return { kind: 'Empty', line };
        }

        let ptrs = '';
        while (matchOp('*')) ptrs += ' *';
        const aliasTok = next();
        if (aliasTok.type !== 'IDENT') {
            throw new Error(`Line ${aliasTok.line}: Expected typedef alias name`);
        }
        expectOp(';');
        const resolved = (baseType + ptrs).trim();
        typedefs[aliasTok.value] = { targetType: resolved };
        return { kind: 'Empty', line };
    }

    // Parses GCC/Clang inline assembly: `asm [volatile] ( "template" [ : outputs [ : inputs [ : clobbers ] ] ] );`
    function parseInlineAsm() {
        const line = peek().line;
        next(); // consume asm / __asm / __asm__
        if (peek().type === 'IDENT' && (peek().value === 'volatile' || peek().value === '__volatile__')) {
            next();
        }
        expectOp('(');

        // Concatenate adjacent string literals for the template
        let template = '';
        while (peek().type === 'STRING') {
            template += next().value;
        }

        const outputs  = [];
        const inputs   = [];
        const clobbers = [];

        function parseOperandList(targetArr) {
            if (peek().type === 'OP' && (peek().value === ':' || peek().value === ')')) return;
            do {
                let symName = null;
                if (matchOp('[')) {
                    symName = next().value;
                    expectOp(']');
                }
                const constraintTok = next();
                if (constraintTok.type !== 'STRING') {
                    throw new Error(`Line ${constraintTok.line}: Expected inline asm constraint string`);
                }
                expectOp('(');
                const expr = parseExpression();
                expectOp(')');
                targetArr.push({ symName, constraint: constraintTok.value, expr });
            } while (matchOp(','));
        }

        if (matchOp(':')) {
            parseOperandList(outputs);
            if (matchOp(':')) {
                parseOperandList(inputs);
                if (matchOp(':')) {
                    if (peek().type !== 'OP' || peek().value !== ')') {
                        do {
                            if (peek().type === 'STRING') {
                                clobbers.push(next().value);
                            }
                        } while (matchOp(','));
                    }
                }
            }
        }
        expectOp(')');
        matchOp(';');
        return { kind: 'InlineAsm', template, outputs, inputs, clobbers, line };
    }

    // Parses a `{ ... }` initializer list supporting positional and designated `.field = val` entries.
    function parseInitializerList() {
        const line = peek().line;
        expectOp('{');
        const items = [];
        const named = {};
        let hasNamed = false;
        if (!matchOp('}')) {
            do {
                if (peek().type === 'OP' && peek().value === '}') break; // trailing comma
                if (matchOp('.')) {
                    hasNamed = true;
                    const fieldName = next().value;
                    expectOp('=');
                    const val = peek().type === 'OP' && peek().value === '{'
                        ? parseInitializerList()
                        : parseAssignment();
                    named[fieldName] = val;
                } else {
                    const val = peek().type === 'OP' && peek().value === '{'
                        ? parseInitializerList()
                        : parseAssignment();
                    items.push(val);
                }
            } while (matchOp(','));
            expectOp('}');
        }
        return { kind: 'InitList', items, named, hasNamed, line };
    }

    // Parses a block `{ ... }` or a single statement into an AST node.
    function parseStatement() {
        const tok = peek();

        if (matchOp('{')) {
            const body = [];
            while (!matchOp('}') && peek().type !== 'EOF') {
                body.push(parseStatement());
            }
            return { kind: 'Block', body, line: tok.line };
        }

        if (tok.type === 'IDENT' && (tok.value === 'asm' || tok.value === '__asm' || tok.value === '__asm__')) {
            return parseInlineAsm();
        }

        if (tok.type === 'IDENT' && tok.value === 'typedef') {
            return parseTypedef();
        }

        if (tok.type === 'IDENT' && tok.value === 'if') {
            next();
            expectOp('(');
            const cond = parseExpression();
            expectOp(')');
            const thenBranch = parseStatement();
            let elseBranch = null;
            if (peek().type === 'IDENT' && peek().value === 'else') {
                next();
                elseBranch = parseStatement();
            }
            return { kind: 'If', cond, thenBranch, elseBranch, line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'switch') {
            next();
            expectOp('(');
            const disc = parseExpression();
            expectOp(')');
            expectOp('{');
            const cases = [];
            while (!matchOp('}') && peek().type !== 'EOF') {
                if (matchIdent('case')) {
                    const testExpr = parseExpression();
                    expectOp(':');
                    const stmts = [];
                    while (
                        peek().type !== 'EOF' &&
                        !(peek().type === 'OP' && peek().value === '}') &&
                        !(peek().type === 'IDENT' && (peek().value === 'case' || peek().value === 'default'))
                    ) {
                        stmts.push(parseStatement());
                    }
                    cases.push({ isDefault: false, testExpr, stmts });
                } else if (matchIdent('default')) {
                    expectOp(':');
                    const stmts = [];
                    while (
                        peek().type !== 'EOF' &&
                        !(peek().type === 'OP' && peek().value === '}') &&
                        !(peek().type === 'IDENT' && (peek().value === 'case' || peek().value === 'default'))
                    ) {
                        stmts.push(parseStatement());
                    }
                    cases.push({ isDefault: true, testExpr: null, stmts });
                } else {
                    next();
                }
            }
            return { kind: 'Switch', disc, cases, line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'while') {
            next();
            expectOp('(');
            const cond = parseExpression();
            expectOp(')');
            const body = parseStatement();
            return { kind: 'While', cond, body, line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'do') {
            next();
            const body = parseStatement();
            if (peek().type === 'IDENT' && peek().value === 'while') next();
            expectOp('(');
            const cond = parseExpression();
            expectOp(')');
            matchOp(';');
            return { kind: 'DoWhile', cond, body, line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'for') {
            next();
            expectOp('(');
            let init = null;
            if (!matchOp(';')) {
                if (isTypeStart()) {
                    init = parseVarDeclaration();
                } else {
                    init = parseExpression();
                    expectOp(';');
                }
            }
            const cond = matchOp(';') ? null : (() => { const c = parseExpression(); expectOp(';'); return c; })();
            const step = matchOp(')') ? null : (() => { const s = parseExpression(); expectOp(')'); return s; })();
            const body = parseStatement();
            return { kind: 'For', init, cond, step, body, line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'return') {
            next();
            const expr = matchOp(';') ? null : (() => { const e = parseExpression(); expectOp(';'); return e; })();
            return { kind: 'Return', expr, line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'break') {
            next();
            expectOp(';');
            return { kind: 'Break', line: tok.line };
        }

        if (tok.type === 'IDENT' && tok.value === 'continue') {
            next();
            expectOp(';');
            return { kind: 'Continue', line: tok.line };
        }

        if (isTypeStart()) {
            return parseVarDeclaration();
        }

        if (matchOp(';')) {
            return { kind: 'Empty', line: tok.line };
        }

        const expr = parseExpression();
        expectOp(';');
        return { kind: 'ExprStmt', expr, line: tok.line };
    }

    // Parses one or more comma-separated variable declarations (`int a = 1, *p = &a, b[5] = {1, 2};`).
    function parseVarDeclaration() {
        const line     = peek().line;
        const baseType = parseTypeSpecifier();
        const isStatic = /\bstatic\b/.test(baseType);

        // Bare `struct Foo { ... };` or `enum Bar { ... };` with no variable declarators
        if (matchOp(';')) {
            return { kind: 'Empty', line };
        }

        // Function pointer variable declaration: `int (*op)(int, int) = add;`
        if (peek().type === 'OP' && peek().value === '(' && peek(1).type === 'OP' && peek(1).value === '*') {
            expectOp('(');
            expectOp('*');
            const fnVarName = next().value;
            expectOp(')');
            expectOp('(');
            let depth = 1;
            while (depth > 0 && peek().type !== 'EOF') {
                if (peek().value === '(') depth++;
                else if (peek().value === ')') depth--;
                next();
            }
            let init = null;
            if (matchOp('=')) {
                init = parseAssignment();
            }
            expectOp(';');
            return {
                kind: 'VarDecl',
                isStatic,
                decls: [{ name: fnVarName, baseType: baseType + ' (*)', isPointer: true, isFnPtr: true, arraySize: null, init }],
                line,
            };
        }

        const baseNoStars = baseType.replace(/\s*\*\s*/g, ' ').replace(/\s+/g, ' ').trim();
        const initialStars = (baseType.match(/\*/g) || []).length;
        const decls = [];

        let declIdx = 0;
        do {
            let extraStars = 0;
            while (matchOp('*')) {
                extraStars++;
                while (peek().type === 'IDENT' && C_QUALIFIER_KEYWORDS.has(peek().value)) next();
            }
            const nameTok = next();
            if (nameTok.type !== 'IDENT') {
                throw new Error(`Line ${nameTok.line}: Expected variable name, found '${nameTok.value || nameTok.type}'`);
            }

            let arraySize = null;
            let isArray   = false;
            if (matchOp('[')) {
                isArray = true;
                if (!matchOp(']')) {
                    arraySize = parseExpression();
                    expectOp(']');
                }
            }

            let init = null;
            if (matchOp('=')) {
                if (peek().type === 'OP' && peek().value === '{') {
                    init = parseInitializerList();
                } else {
                    init = parseAssignment();
                }
            }

            const totalStars = (declIdx === 0 ? initialStars : 0) + extraStars;
            const fullType = totalStars > 0 ? `${baseNoStars} ${'*'.repeat(totalStars)}` : baseNoStars;
            decls.push({
                name:      nameTok.value,
                baseType:  fullType,
                isPointer: totalStars > 0,
                isArray,
                arraySize,
                init,
            });
            declIdx++;
        } while (matchOp(','));

        expectOp(';');
        return { kind: 'VarDecl', isStatic, decls, line };
    }

    // Precedence climbing expression parsers
    function parseExpression() {
        let expr = parseAssignment();
        while (matchOp(',')) {
            expr = { kind: 'Comma', left: expr, right: parseAssignment(), line: expr.line };
        }
        return expr;
    }

    function parseAssignment() {
        const left = parseTernary();
        const tok  = peek();
        const assignOps = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
        if (tok.type === 'OP' && assignOps.has(tok.value)) {
            const op = next().value;
            const right = parseAssignment();
            return { kind: 'Assign', op, left, right, line: tok.line };
        }
        return left;
    }

    function parseTernary() {
        let expr = parseLogicalOr();
        if (matchOp('?')) {
            const thenExpr = parseExpression();
            expectOp(':');
            const elseExpr = parseTernary();
            expr = { kind: 'Ternary', cond: expr, thenExpr, elseExpr, line: expr.line };
        }
        return expr;
    }

    function parseLogicalOr() {
        let left = parseLogicalAnd();
        while (matchOp('||')) {
            left = { kind: 'Binary', op: '||', left, right: parseLogicalAnd(), line: left.line };
        }
        return left;
    }

    function parseLogicalAnd() {
        let left = parseBitwiseOr();
        while (matchOp('&&')) {
            left = { kind: 'Binary', op: '&&', left, right: parseBitwiseOr(), line: left.line };
        }
        return left;
    }

    function parseBitwiseOr() {
        let left = parseBitwiseXor();
        while (matchOp('|')) {
            left = { kind: 'Binary', op: '|', left, right: parseBitwiseXor(), line: left.line };
        }
        return left;
    }

    function parseBitwiseXor() {
        let left = parseBitwiseAnd();
        while (matchOp('^')) {
            left = { kind: 'Binary', op: '^', left, right: parseBitwiseAnd(), line: left.line };
        }
        return left;
    }

    function parseBitwiseAnd() {
        let left = parseEquality();
        while (matchOp('&')) {
            left = { kind: 'Binary', op: '&', left, right: parseEquality(), line: left.line };
        }
        return left;
    }

    function parseEquality() {
        let left = parseRelational();
        while (peek().type === 'OP' && (peek().value === '==' || peek().value === '!=')) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseRelational(), line: left.line };
        }
        return left;
    }

    function parseRelational() {
        let left = parseShift();
        while (peek().type === 'OP' && ['<', '<=', '>', '>='].includes(peek().value)) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseShift(), line: left.line };
        }
        return left;
    }

    function parseShift() {
        let left = parseAdditive();
        while (peek().type === 'OP' && (peek().value === '<<' || peek().value === '>>')) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseAdditive(), line: left.line };
        }
        return left;
    }

    function parseAdditive() {
        let left = parseMultiplicative();
        while (peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseMultiplicative(), line: left.line };
        }
        return left;
    }

    function parseMultiplicative() {
        let left = parseUnary();
        while (peek().type === 'OP' && ['*', '/', '%'].includes(peek().value)) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseUnary(), line: left.line };
        }
        return left;
    }

    function sizeofType(typeStr) {
        const clean = typeStr.replace(/\b(const|volatile|static|extern|signed|unsigned)\b/g, '').replace(/\s+/g, ' ').trim();
        if (clean.includes('*')) return 8;
        if (typedefs[clean]) return sizeofType(typedefs[clean].targetType);
        if (clean.startsWith('struct ') || clean.startsWith('union ')) {
            const tag = clean.split(/\s+/)[1];
            const def = structs[tag];
            if (def) {
                if (def.kind === 'union') {
                    return Math.max(4, ...def.fields.map((f) => sizeofType(f.type)));
                }
                return def.fields.reduce((acc, f) => acc + sizeofType(f.type), 0);
            }
        }
        const sizeMap = {
            char: 1, bool: 1, _Bool: 1, int8_t: 1, uint8_t: 1,
            short: 2, int16_t: 2, uint16_t: 2,
            int: 4, float: 4, int32_t: 4, uint32_t: 4,
            long: 8, 'long long': 8, 'long int': 8, double: 8,
            int64_t: 8, uint64_t: 8, size_t: 8, ssize_t: 8, ptrdiff_t: 8, uintptr_t: 8, intptr_t: 8,
        };
        return sizeMap[clean] || 4;
    }

    function parseUnary() {
        const tok = peek();
        if (tok.type === 'OP' && ['+', '-', '!', '~', '++', '--', '*', '&'].includes(tok.value)) {
            const op = next().value;
            return { kind: 'Unary', op, expr: parseUnary(), prefix: true, line: tok.line };
        }
        if (tok.type === 'IDENT' && tok.value === 'sizeof') {
            next();
            if (matchOp('(')) {
                if (isTypeStart()) {
                    const t = parseTypeSpecifier();
                    expectOp(')');
                    return { kind: 'Literal', value: sizeofType(t), line: tok.line };
                }
                const inner = parseExpression();
                expectOp(')');
                return { kind: 'Sizeof', expr: inner, line: tok.line };
            }
            const inner = parseUnary();
            return { kind: 'Sizeof', expr: inner, line: tok.line };
        }
        return parsePostfix();
    }

    function parsePostfix() {
        let expr = parsePrimary();
        while (true) {
            if (matchOp('[')) {
                const index = parseExpression();
                expectOp(']');
                expr = { kind: 'Index', target: expr, index, line: expr.line };
            } else if (matchOp('(')) {
                const args = [];
                if (!matchOp(')')) {
                    do {
                        args.push(parseAssignment());
                    } while (matchOp(','));
                    expectOp(')');
                }
                expr = { kind: 'Call', calleeExpr: expr, callee: expr.kind === 'Var' ? expr.name : '', args, line: expr.line };
            } else if (matchOp('.')) {
                const field = next().value;
                expr = { kind: 'Member', target: expr, field, arrow: false, line: expr.line };
            } else if (matchOp('->')) {
                const field = next().value;
                expr = { kind: 'Member', target: expr, field, arrow: true, line: expr.line };
            } else if (peek().type === 'OP' && (peek().value === '++' || peek().value === '--')) {
                const op = next().value;
                expr = { kind: 'Unary', op, expr, prefix: false, line: expr.line };
            } else {
                break;
            }
        }
        return expr;
    }

    function parsePrimary() {
        const tok = peek();
        if (matchOp('(')) {
            if (isTypeStart()) {
                const targetType = parseTypeSpecifier();
                expectOp(')');
                // Compound literal `(Point){ 1, 2 }`
                if (peek().type === 'OP' && peek().value === '{') {
                    const initList = parseInitializerList();
                    return { kind: 'CompoundLiteral', targetType, initList, line: tok.line };
                }
                return { kind: 'Cast', targetType, expr: parseUnary(), line: tok.line };
            }
            const expr = parseExpression();
            expectOp(')');
            return expr;
        }
        if (tok.type === 'NUMBER') {
            next();
            return { kind: 'Literal', value: tok.value, isFloat: Boolean(tok.isFloat), unsigned: Boolean(tok.unsigned), line: tok.line };
        }
        if (tok.type === 'STRING') {
            let combined = '';
            while (peek().type === 'STRING') {
                combined += next().value;
            }
            return { kind: 'Literal', value: combined, isString: true, line: tok.line };
        }
        if (tok.type === 'IDENT') {
            next();
            if (tok.value === 'true') return { kind: 'Literal', value: 1, line: tok.line };
            if (tok.value === 'false') return { kind: 'Literal', value: 0, line: tok.line };
            if (tok.value === 'NULL') return { kind: 'NullPtr', line: tok.line };
            if (Object.prototype.hasOwnProperty.call(enumConsts, tok.value)) {
                return { kind: 'Literal', value: enumConsts[tok.value], line: tok.line };
            }
            if (Object.prototype.hasOwnProperty.call(C_BUILTINS_CONST, tok.value)) {
                return { kind: 'Literal', value: C_BUILTINS_CONST[tok.value], line: tok.line };
            }
            return { kind: 'Var', name: tok.value, line: tok.line };
        }
        throw new Error(`Line ${tok.line}: Unexpected token '${tok.value || tok.type}'`);
    }

    // Top-level parser: distinguishes typedefs, structs, enums, function definitions, and global declarations.
    const functions     = {};
    const topStatements = [];

    while (peek().type !== 'EOF') {
        if (peek().type === 'IDENT' && peek().value === 'typedef') {
            parseTypedef();
            continue;
        }
        if (isTypeStart()) {
            const savedPos = pos;
            const returnType = parseTypeSpecifier();
            if (matchOp(';')) {
                continue;
            }
            const nameTok = peek();
            if (nameTok.type === 'IDENT' && peek(1).type === 'OP' && peek(1).value === '(') {
                next(); // consume function name
                expectOp('(');
                const params = [];
                if (!matchOp(')')) {
                    if (peek().type === 'IDENT' && peek().value === 'void' && peek(1).value === ')') {
                        next();
                        expectOp(')');
                    } else {
                        do {
                            const pType = parseTypeSpecifier();
                            // Function pointer parameter: `int (*op)(int, int)`
                            if (peek().type === 'OP' && peek().value === '(' && peek(1).type === 'OP' && peek(1).value === '*') {
                                expectOp('(');
                                expectOp('*');
                                const pName = next().value;
                                expectOp(')');
                                expectOp('(');
                                let depth = 1;
                                while (depth > 0 && peek().type !== 'EOF') {
                                    if (peek().value === '(') depth++;
                                    else if (peek().value === ')') depth--;
                                    next();
                                }
                                params.push({ name: pName, type: pType + ' (*)', isFnPtr: true });
                                continue;
                            }
                            let pName = '';
                            if (peek().type === 'IDENT') {
                                pName = next().value;
                            }
                            if (matchOp('[')) {
                                while (!matchOp(']') && peek().type !== 'EOF') next();
                            }
                            params.push({ name: pName, type: pType });
                        } while (matchOp(','));
                        expectOp(')');
                    }
                }
                if (matchOp(';')) {
                    continue; // Forward prototype declaration
                }
                const body = parseStatement();
                functions[nameTok.value] = { name: nameTok.value, returnType, params, body, line: nameTok.line };
                continue;
            }
            // Rewind and parse as a variable declaration statement
            pos = savedPos;
        }
        topStatements.push(parseStatement());
    }

    return { functions, topStatements, structs, typedefs, enumConsts };
}

// Formats a C `printf` / `snprintf` format string with the provided evaluated argument list.
function formatCPrintf(fmt, args) {
    let argIdx = 0;
    return String(fmt).replace(/%([-+0 ]*\d*(?:\.\d+)?)([hlLzj]{0,2}[diufFeEgGxXscp%])/g, (full, specFlags, conv) => {
        if (conv === '%') return '%';
        const val = args[argIdx++];
        const typeChar = conv[conv.length - 1];

        const padZero   = specFlags.includes('0') && !specFlags.includes('-');
        const leftAlign = specFlags.includes('-');
        const widthMatch = specFlags.match(/(\d+)(?=\.|$)/);
        const width     = widthMatch ? parseInt(widthMatch[1], 10) : 0;

        function padStr(s) {
            if (s.length >= width) return s;
            const fill = (padZero ? '0' : ' ').repeat(width - s.length);
            return leftAlign ? s + fill : fill + s;
        }

        if (typeChar === 'd' || typeChar === 'i') {
            return padStr(String(Math.trunc(Number(val) || 0)));
        }
        if (typeChar === 'u') {
            const n = Number(val) || 0;
            const u = n < 0 ? (n >>> 0) : Math.trunc(n);
            return padStr(String(u));
        }
        if (typeChar === 'f' || typeChar === 'F') {
            const num = Number(val) || 0;
            const precMatch = specFlags.match(/\.(\d+)/);
            const digits = precMatch ? parseInt(precMatch[1], 10) : 6;
            return padStr(num.toFixed(digits));
        }
        if (typeChar === 'x' || typeChar === 'p') {
            const num = (val && val.__ptr) ? (val.addr || 0x1000) : (Number(val) || 0);
            const hex = (Math.trunc(num) >>> 0).toString(16);
            return typeChar === 'p' ? '0x' + hex : padStr(hex);
        }
        if (typeChar === 'X') {
            const hex = (Math.trunc(Number(val) || 0) >>> 0).toString(16).toUpperCase();
            return padStr(hex);
        }
        if (typeChar === 'c') {
            const ch = typeof val === 'string' ? (val[0] || '') : String.fromCharCode(Number(val) || 0);
            return padStr(ch);
        }
        if (typeChar === 's') {
            return padStr(cValToJSString(val));
        }
        return padStr(String(val ?? ''));
    });
}

// Converts a C string representation (JS string, char array, or pointer to char array) into a JS string.
function cValToJSString(val) {
    if (val == null) return '(null)';
    if (typeof val === 'string') return val;
    if (val.__ptr) {
        if (val.kind === 'null') return '(null)';
        if (val.kind === 'elem' && Array.isArray(val.arr)) {
            return charArrayToString(val.arr, val.index);
        }
        if (val.kind === 'heap') {
            if (val.block.freed) throw new Error('[ASan] Use-after-free detected while reading string');
            return charArrayToString(val.block.data, val.offset);
        }
        if (val.kind === 'str') {
            return val.str.slice(val.index);
        }
        if (val.kind === 'var') {
            return cValToJSString(val.scope[val.name]);
        }
    }
    if (Array.isArray(val)) {
        return charArrayToString(val, 0);
    }
    return String(val);
}

function charArrayToString(arr, startIdx = 0) {
    let out = '';
    for (let i = startIdx; i < arr.length; i++) {
        const ch = arr[i];
        if (ch === 0 || ch === undefined) break;
        out += typeof ch === 'string' ? ch : String.fromCharCode(Number(ch) & 0xff);
    }
    return out;
}

function stringToCharArray(str, fixedLen = null) {
    const len = fixedLen != null ? Math.max(fixedLen, str.length + 1) : str.length + 1;
    const arr = new Array(len).fill(0);
    for (let i = 0; i < str.length && i < len - 1; i++) {
        arr[i] = str.charCodeAt(i);
    }
    arr[Math.min(str.length, len - 1)] = 0;
    arr.__isCharArray = true;
    return arr;
}

// Executes a parsed C AST and returns captured stdout lines, last expression value, and root env.
function executeCProgram(ast) {
    let steps       = 0;
    let stdoutBuf   = '';
    let lastExprVal = undefined;
    let nextAddr    = 0x10000;
    const staticStore = {}; // fnName + ':' + varName -> { val }

    function tick(line) {
        if (++steps > MAX_EXECUTION_STEPS) {
            throw new Error(`Line ${line}: Execution exceeded ${MAX_EXECUTION_STEPS} steps (infinite loop guard)`);
        }
    }

    function resolveTypeName(typeStr) {
        const clean = (typeStr || '').replace(/\b(const|volatile|static|extern|register|inline|restrict)\b/g, '').replace(/\s+/g, ' ').trim();
        if (ast.typedefs && ast.typedefs[clean]) {
            return resolveTypeName(ast.typedefs[clean].targetType);
        }
        return clean;
    }

    function isUnsigned32Type(typeStr) {
        const t = resolveTypeName(typeStr);
        return t === 'uint32_t' || t === 'unsigned int' || t === 'unsigned';
    }

    function castNumericValue(val, typeStr) {
        if (val && typeof val === 'object') return val;
        const t = resolveTypeName(typeStr);
        if (t.includes('*')) return val;
        const n = Number(val) || 0;
        if (t === 'uint8_t' || t === 'unsigned char') return (Math.trunc(n) & 0xff) >>> 0;
        if (t === 'int8_t' || t === 'char' || t === 'signed char') return (Math.trunc(n) << 24) >> 24;
        if (t === 'uint16_t' || t === 'unsigned short') return (Math.trunc(n) & 0xffff) >>> 0;
        if (t === 'int16_t' || t === 'short') return (Math.trunc(n) << 16) >> 16;
        if (t === 'uint32_t' || t === 'unsigned int' || t === 'unsigned') return Math.trunc(n) >>> 0;
        if (t === 'int32_t' || t === 'int' || t === 'signed' || t === 'signed int') return Math.trunc(n) | 0;
        if (t === 'bool' || t === '_Bool') return n ? 1 : 0;
        if (t === 'float') return Math.fround(n);
        if (t === 'double') return n;
        if (t === 'uint64_t' || t === 'size_t' || t === 'uintptr_t') return Math.max(0, Math.trunc(n));
        if (t === 'long' || t === 'long long' || t === 'int64_t' || t === 'ssize_t' || t === 'ptrdiff_t') return Math.trunc(n);
        return val;
    }

    function createStructInstance(typeStr, initNode, env) {
        if (!typeStr || typeStr.includes('*')) return null;
        const resolved = resolveTypeName(typeStr);
        if (!resolved.startsWith('struct ') && !resolved.startsWith('union ')) return null;
        const tag = resolved.split(/\s+/)[1];
        const def = ast.structs && ast.structs[tag];
        if (!def) return null;

        const obj = { __struct: tag, __kind: def.kind, __fields: {} };
        for (const f of def.fields) {
            if (f.arraySize !== null) {
                const len = Math.trunc(evalExpr(f.arraySize, env));
                const arr = new Array(len).fill(0);
                if (/\bchar\b/.test(f.type)) arr.__isCharArray = true;
                obj.__fields[f.name] = arr;
            } else if (f.type && f.type.includes('*')) {
                obj.__fields[f.name] = { __ptr: true, kind: 'null', addr: 0 };
            } else {
                const nested = createStructInstance(f.type, null, env);
                obj.__fields[f.name] = nested !== null ? nested : 0;
            }
        }

        if (initNode && initNode.kind === 'InitList') {
            if (initNode.hasNamed) {
                for (const [k, vNode] of Object.entries(initNode.named)) {
                    const fDef = def.fields.find((f) => f.name === k);
                    if (vNode.kind === 'InitList' && fDef) {
                        if (fDef.arraySize !== null) {
                            const len = Math.trunc(evalExpr(fDef.arraySize, env));
                            const arr = new Array(len).fill(0);
                            vNode.items.forEach((it, idx) => { arr[idx] = evalExpr(it, env); });
                            obj.__fields[k] = arr;
                        } else {
                            const sub = createStructInstance(fDef.type, vNode, env);
                            obj.__fields[k] = sub !== null ? sub : vNode.items.map((it) => evalExpr(it, env));
                        }
                    } else {
                        const val = evalExpr(vNode, env);
                        if (fDef && fDef.arraySize !== null && typeof val === 'string') {
                            obj.__fields[k] = stringToCharArray(val, Math.trunc(evalExpr(fDef.arraySize, env)));
                        } else if (fDef && fDef.arraySize !== null && val === 0) {
                            // Keep zero-initialized array
                        } else {
                            obj.__fields[k] = val;
                        }
                    }
                }
            } else {
                initNode.items.forEach((vNode, idx) => {
                    const fDef = def.fields[idx];
                    if (!fDef) return;
                    if (vNode.kind === 'InitList') {
                        if (fDef.arraySize !== null) {
                            const len = Math.trunc(evalExpr(fDef.arraySize, env));
                            const arr = new Array(len).fill(0);
                            vNode.items.forEach((it, i) => { arr[i] = evalExpr(it, env); });
                            obj.__fields[fDef.name] = arr;
                        } else {
                            const sub = createStructInstance(fDef.type, vNode, env);
                            obj.__fields[fDef.name] = sub !== null ? sub : vNode.items.map((it) => evalExpr(it, env));
                        }
                    } else {
                        const val = evalExpr(vNode, env);
                        if (fDef.arraySize !== null && typeof val === 'string') {
                            obj.__fields[fDef.name] = stringToCharArray(val, Math.trunc(evalExpr(fDef.arraySize, env)));
                        } else if (fDef.arraySize !== null && val === 0) {
                            // `{0}` zero-initializes array fields without replacing the array with scalar 0
                        } else {
                            obj.__fields[fDef.name] = val;
                        }
                    }
                });
            }
        }
        return obj;
    }

    function cloneStruct(s) {
        if (!s || !s.__struct) return s;
        const copy = { __struct: s.__struct, __kind: s.__kind, __fields: {} };
        for (const [k, v] of Object.entries(s.__fields)) {
            if (v && v.__struct) copy.__fields[k] = cloneStruct(v);
            else if (Array.isArray(v)) {
                const a = [...v];
                if (v.__isCharArray) a.__isCharArray = true;
                copy.__fields[k] = a;
            } else copy.__fields[k] = v;
        }
        return copy;
    }

    function lookupVar(env, name, line) {
        for (let s = env.length - 1; s >= 0; s--) {
            if (Object.prototype.hasOwnProperty.call(env[s], name)) {
                return env[s];
            }
        }
        if (ast.functions[name]) {
            return { [name]: { __fn: name } };
        }
        throw new Error(`Line ${line}: Undeclared identifier '${name}'`);
    }

    function readPtr(ptr, line) {
        if (!ptr || !ptr.__ptr) {
            throw new Error(`Line ${line}: Invalid pointer dereference`);
        }
        if (ptr.kind === 'null') {
            throw new Error(`Line ${line}: [UBSan] Null pointer dereference`);
        }
        if (ptr.kind === 'var') {
            return ptr.scope[ptr.name];
        }
        if (ptr.kind === 'elem') {
            return ptr.arr[ptr.index] ?? 0;
        }
        if (ptr.kind === 'field') {
            return ptr.obj.__fields[ptr.field];
        }
        if (ptr.kind === 'str') {
            return ptr.index < ptr.str.length ? ptr.str.charCodeAt(ptr.index) : 0;
        }
        if (ptr.kind === 'heap') {
            if (ptr.block.freed) {
                throw new Error(`Line ${line}: [ASan] Use-after-free on heap pointer`);
            }
            if (ptr.offset < 0 || ptr.offset >= ptr.block.data.length) {
                throw new Error(`Line ${line}: [ASan] Heap buffer out-of-bounds read at offset ${ptr.offset}`);
            }
            return ptr.block.data[ptr.offset] ?? 0;
        }
        return 0;
    }

    function writePtr(ptr, val, line) {
        if (!ptr || !ptr.__ptr) {
            throw new Error(`Line ${line}: Invalid pointer dereference on assignment`);
        }
        if (ptr.kind === 'null') {
            throw new Error(`Line ${line}: [UBSan] Null pointer dereference`);
        }
        if (ptr.kind === 'var') {
            const vType = ptr.scope.__types && ptr.scope.__types[ptr.name];
            ptr.scope[ptr.name] = vType ? castNumericValue(val, vType) : val;
            return ptr.scope[ptr.name];
        }
        if (ptr.kind === 'elem') {
            ptr.arr[ptr.index] = val;
            return val;
        }
        if (ptr.kind === 'field') {
            ptr.obj.__fields[ptr.field] = val;
            return val;
        }
        if (ptr.kind === 'heap') {
            if (ptr.block.freed) {
                throw new Error(`Line ${line}: [ASan] Use-after-free on heap write`);
            }
            if (ptr.offset < 0 || ptr.offset >= ptr.block.data.length) {
                throw new Error(`Line ${line}: [ASan] Heap buffer out-of-bounds write at offset ${ptr.offset}`);
            }
            ptr.block.data[ptr.offset] = val;
            return val;
        }
        return val;
    }

    function makeAddressOf(exprNode, env) {
        if (exprNode.kind === 'Var') {
            const scope = lookupVar(env, exprNode.name, exprNode.line);
            const cur = scope[exprNode.name];
            if (cur && cur.__fn) return cur;
            return { __ptr: true, kind: 'var', scope, name: exprNode.name, addr: nextAddr += 8 };
        }
        if (exprNode.kind === 'Index') {
            const target = evalExpr(exprNode.target, env);
            const idx    = Math.trunc(evalExpr(exprNode.index, env));
            if (Array.isArray(target)) {
                return { __ptr: true, kind: 'elem', arr: target, index: idx, addr: nextAddr += 8 };
            }
            if (target && target.__ptr && target.kind === 'elem') {
                return { __ptr: true, kind: 'elem', arr: target.arr, index: target.index + idx, addr: target.addr + idx * 4 };
            }
            if (target && target.__ptr && target.kind === 'heap') {
                return { __ptr: true, kind: 'heap', block: target.block, offset: target.offset + idx, addr: target.addr + idx * 4 };
            }
        }
        if (exprNode.kind === 'Member') {
            let obj = evalExpr(exprNode.target, env);
            if (exprNode.arrow && obj && obj.__ptr) {
                obj = readPtr(obj, exprNode.line);
            }
            if (obj && obj.__struct) {
                return { __ptr: true, kind: 'field', obj, field: exprNode.field, addr: nextAddr += 8 };
            }
        }
        throw new Error(`Line ${exprNode.line}: Cannot take address of expression`);
    }

    function addPtrOffset(ptr, delta, line) {
        if (Array.isArray(ptr)) {
            return { __ptr: true, kind: 'elem', arr: ptr, index: delta, addr: nextAddr += 8 };
        }
        if (typeof ptr === 'string') {
            return { __ptr: true, kind: 'str', str: ptr, index: delta, addr: nextAddr += 8 };
        }
        if (ptr && ptr.__ptr) {
            if (ptr.kind === 'elem') {
                return { __ptr: true, kind: 'elem', arr: ptr.arr, index: ptr.index + delta, addr: ptr.addr + delta * 4 };
            }
            if (ptr.kind === 'heap') {
                return { __ptr: true, kind: 'heap', block: ptr.block, offset: ptr.offset + delta, addr: ptr.addr + delta * 4 };
            }
            if (ptr.kind === 'str') {
                return { __ptr: true, kind: 'str', str: ptr.str, index: ptr.index + delta, addr: ptr.addr + delta };
            }
            if (ptr.kind === 'var' && Array.isArray(ptr.scope[ptr.name])) {
                return { __ptr: true, kind: 'elem', arr: ptr.scope[ptr.name], index: delta, addr: ptr.addr + delta * 4 };
            }
        }
        throw new Error(`Line ${line}: Invalid pointer arithmetic`);
    }

    // Executes a GCC/Clang inline assembly statement inside C, reading input operands,
    // running the x86-64 virtual instructions, and writing output operands back into C variables.
    function execInlineAsm(stmt, env) {
        const template = stmt.template.trim();
        if (!template) {
            // Empty asm template like `__asm__ volatile("" ::: "memory")` is a compiler memory barrier (no-op at runtime)
            return;
        }

        // Build unified operand table: outputs come first (0..outLen-1), then inputs (outLen..total-1)
        const operands = [];
        const nameToIdx = {};

        stmt.outputs.forEach((op) => {
            const idx = operands.length;
            const isReadWrite = op.constraint.includes('+');
            const ptr = makeAddressOf(op.expr, env);
            const initVal = isReadWrite ? Number(readPtr(ptr, stmt.line)) || 0 : 0;
            operands.push({ role: isReadWrite ? 'rw' : 'out', ptr, val: initVal, constraint: op.constraint });
            if (op.symName) nameToIdx[op.symName] = idx;
        });

        stmt.inputs.forEach((op) => {
            const idx = operands.length;
            const v = Number(evalExpr(op.expr, env)) || 0;
            // Matching numeric constraint like `"0"` aliases an output operand
            const matchDigit = op.constraint.match(/^\d+$/);
            if (matchDigit) {
                const targetIdx = parseInt(matchDigit[0], 10);
                if (operands[targetIdx]) operands[targetIdx].val = v;
            }
            operands.push({ role: 'in', ptr: null, val: v, constraint: op.constraint });
            if (op.symName) nameToIdx[op.symName] = idx;
        });

        // Virtual registers for this inline asm block
        const regs = {
            rax: 0, rbx: 0, rcx: 0, rdx: 0,
            rsi: 0, rdi: 0, r8: 0, r9: 0, r10: 0, r11: 0,
        };
        const flags = { zf: 0, sf: 0, cf: 0 };

        // Map constrained single-register operands (`"a"`, `"b"`, `"c"`, `"d"`, `"=a"`, etc.)
        const constraintRegMap = { a: 'rax', b: 'rbx', c: 'rcx', d: 'rdx', S: 'rsi', D: 'rdi' };
        operands.forEach((op) => {
            const cleanC = op.constraint.replace(/[=+&]/g, '');
            if (constraintRegMap[cleanC] && (op.role === 'in' || op.role === 'rw')) {
                regs[constraintRegMap[cleanC]] = op.val;
            }
        });

        function resolveInlineTarget(rawToken) {
            let t = rawToken.trim();
            // Handle named operand `%[name]`
            const namedMatch = t.match(/^%\[([A-Za-z_]\w*)\]$/);
            if (namedMatch) {
                const idx = nameToIdx[namedMatch[1]];
                if (idx === undefined) throw new Error(`Line ${stmt.line}: Unknown inline asm operand %[${namedMatch[1]}]`);
                return { kind: 'op', idx };
            }
            // Handle numbered operand `%0`, `%1`, `%k0`, `%q0`
            const numMatch = t.match(/^%[a-z]?(\d+)$/);
            if (numMatch) {
                const idx = parseInt(numMatch[1], 10);
                if (!operands[idx]) throw new Error(`Line ${stmt.line}: Inline asm operand %${idx} out of range`);
                return { kind: 'op', idx };
            }
            // Immediate `$123` (AT&T) or plain integer (Intel)
            if (t.startsWith('$')) {
                const immStr = t.slice(1);
                return { kind: 'imm', val: /^0x/i.test(immStr) ? parseInt(immStr, 16) : parseInt(immStr, 10) };
            }
            if (/^-?(0x[0-9a-f]+|\d+)$/i.test(t)) {
                return { kind: 'imm', val: /0x/i.test(t) ? parseInt(t, 16) : parseInt(t, 10) };
            }
            // Register (`%%eax`, `%eax`, `eax`, `rax`, ...)
            const regName = t.replace(/^%+/, '').toLowerCase();
            const canon = ASM_REGISTER_MAP[regName];
            if (canon) return { kind: 'reg', name: canon };
            throw new Error(`Line ${stmt.line}: Unsupported inline asm operand '${rawToken}'`);
        }

        function readTarget(tgt) {
            if (tgt.kind === 'op')  return operands[tgt.idx].val;
            if (tgt.kind === 'reg') return regs[tgt.name] || 0;
            return tgt.val;
        }

        function writeTarget(tgt, val) {
            const v = Math.trunc(Number(val) || 0);
            if (tgt.kind === 'op') {
                operands[tgt.idx].val = v;
            } else if (tgt.kind === 'reg') {
                regs[tgt.name] = v;
            }
        }

        function setFlags(v) {
            const n = v | 0;
            flags.zf = n === 0 ? 1 : 0;
            flags.sf = n < 0 ? 1 : 0;
        }

        function popcount32(n) {
            let x = n >>> 0;
            let c = 0;
            while (x) { x &= (x - 1); c++; }
            return c;
        }

        function bswap32(n) {
            const u = n >>> 0;
            return (
                ((u & 0x000000ff) << 24) |
                ((u & 0x0000ff00) << 8)  |
                ((u & 0x00ff0000) >>> 8) |
                ((u & 0xff000000) >>> 24)
            ) >>> 0;
        }

        // Split template by newline or semicolon into individual instructions
        const rawInsns = template.split(/[\n;]+/).map((s) => s.trim()).filter(Boolean);

        // Detect AT&T vs Intel syntax: AT&T uses `%%reg`, `$imm`, or explicit size suffixes (`movl`, `addl`, `subl`, ...)
        const attSuffixRe = /^(mov|add|sub|imul|xor|and|or|shl|shr|sar|sal|rol|ror|xchg|cmp|test|inc|dec|neg|not|bswap|popcnt|bsf|bsr|cmovg|cmovge|cmovl|cmovle|cmove|cmovne|cmova|cmovb)(b|w|l|q)$/i;
        const usesATT = /%%[a-z]/i.test(template) || /\$[-0-9]/i.test(template) || rawInsns.some((l) => attSuffixRe.test(l.split(/\s+/)[0] || ''));

        for (const rawLine of rawInsns) {
            const clean = rawLine.replace(/#.*$/, '').trim();
            if (!clean) continue;
            const m = clean.match(/^([A-Za-z][A-Za-z0-9]*)\s*(.*)$/);
            if (!m) continue;

            let mnemonic = m[1].toLowerCase();
            const suffMatch = mnemonic.match(attSuffixRe);
            if (suffMatch) mnemonic = suffMatch[1].toLowerCase();

            const rawOps = m[2] ? splitAsmOperands(m[2]) : [];
            const ops = rawOps.map(resolveInlineTarget);

            // In AT&T syntax, 2-operand instructions are `op src, dst`; in Intel, `op dst, src`.
            const dst = ops.length === 2 ? (usesATT ? ops[1] : ops[0]) : ops[0];
            const src = ops.length === 2 ? (usesATT ? ops[0] : ops[1]) : null;

            switch (mnemonic) {
                case 'nop':
                    break;
                case 'mov':
                case 'movzbl':
                case 'movzwl':
                    writeTarget(dst, readTarget(src));
                    break;
                case 'add': {
                    const r = readTarget(dst) + readTarget(src);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'sub': {
                    const r = readTarget(dst) - readTarget(src);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'imul': {
                    if (ops.length === 3) {
                        // AT&T: imul imm, src, dst | Intel: imul dst, src, imm
                        const outT = usesATT ? ops[2] : ops[0];
                        const aVal = readTarget(ops[1]);
                        const bVal = readTarget(usesATT ? ops[0] : ops[2]);
                        const r = aVal * bVal;
                        writeTarget(outT, r);
                        setFlags(r);
                    } else {
                        const r = readTarget(dst) * readTarget(src);
                        writeTarget(dst, r);
                        setFlags(r);
                    }
                    break;
                }
                case 'inc': {
                    const r = readTarget(dst) + 1;
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'dec': {
                    const r = readTarget(dst) - 1;
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'neg': {
                    const r = -readTarget(dst);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'not':
                    writeTarget(dst, ~readTarget(dst));
                    break;
                case 'and': {
                    const r = readTarget(dst) & readTarget(src);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'or': {
                    const r = readTarget(dst) | readTarget(src);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'xor': {
                    const r = readTarget(dst) ^ readTarget(src);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'shl':
                case 'sal': {
                    const r = readTarget(dst) << (readTarget(src) & 31);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'shr': {
                    const r = (readTarget(dst) >>> (readTarget(src) & 31)) >>> 0;
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'sar': {
                    const r = readTarget(dst) >> (readTarget(src) & 31);
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'rol': {
                    const v = readTarget(dst) >>> 0;
                    const s = readTarget(src) & 31;
                    writeTarget(dst, ((v << s) | (v >>> (32 - s))) >>> 0);
                    break;
                }
                case 'ror': {
                    const v = readTarget(dst) >>> 0;
                    const s = readTarget(src) & 31;
                    writeTarget(dst, ((v >>> s) | (v << (32 - s))) >>> 0);
                    break;
                }
                case 'xchg': {
                    const va = readTarget(ops[0]);
                    const vb = readTarget(ops[1]);
                    writeTarget(ops[0], vb);
                    writeTarget(ops[1], va);
                    break;
                }
                case 'bswap':
                    writeTarget(dst, bswap32(readTarget(dst)));
                    break;
                case 'popcnt': {
                    const r = popcount32(readTarget(src));
                    writeTarget(dst, r);
                    setFlags(r);
                    break;
                }
                case 'bsf': {
                    const u = readTarget(src) >>> 0;
                    if (u === 0) { flags.zf = 1; }
                    else {
                        flags.zf = 0;
                        let bit = 0;
                        while (((u >>> bit) & 1) === 0) bit++;
                        writeTarget(dst, bit);
                    }
                    break;
                }
                case 'bsr': {
                    const u = readTarget(src) >>> 0;
                    if (u === 0) { flags.zf = 1; }
                    else {
                        flags.zf = 0;
                        let bit = 31;
                        while (bit > 0 && ((u >>> bit) & 1) === 0) bit--;
                        writeTarget(dst, bit);
                    }
                    break;
                }
                case 'cmp': {
                    // AT&T `cmp a, b` computes `b - a`; Intel `cmp a, b` computes `a - b`
                    const lhs = readTarget(dst);
                    const rhs = readTarget(src);
                    setFlags(lhs - rhs);
                    flags.cf = (lhs >>> 0) < (rhs >>> 0) ? 1 : 0;
                    break;
                }
                case 'test':
                    setFlags(readTarget(dst) & readTarget(src));
                    break;
                case 'cmovg':
                case 'cmovnle':
                    if (flags.zf === 0 && flags.sf === 0) writeTarget(dst, readTarget(src));
                    break;
                case 'cmovge':
                case 'cmovnl':
                    if (flags.sf === 0) writeTarget(dst, readTarget(src));
                    break;
                case 'cmovl':
                case 'cmovnge':
                    if (flags.sf === 1) writeTarget(dst, readTarget(src));
                    break;
                case 'cmovle':
                case 'cmovng':
                    if (flags.zf === 1 || flags.sf === 1) writeTarget(dst, readTarget(src));
                    break;
                case 'cmove':
                case 'cmovz':
                    if (flags.zf === 1) writeTarget(dst, readTarget(src));
                    break;
                case 'cmovne':
                case 'cmovnz':
                    if (flags.zf === 0) writeTarget(dst, readTarget(src));
                    break;
                case 'cmova':
                    if (flags.zf === 0 && flags.cf === 0) writeTarget(dst, readTarget(src));
                    break;
                case 'cmovb':
                    if (flags.cf === 1) writeTarget(dst, readTarget(src));
                    break;
                default:
                    throw new Error(`Line ${stmt.line}: Unsupported inline asm instruction '${mnemonic}'`);
            }
        }

        // Write register-constrained outputs back to operand slots, then write all outputs back to C variables
        operands.forEach((op) => {
            if (op.role === 'out' || op.role === 'rw') {
                const cleanC = op.constraint.replace(/[=+&]/g, '');
                if (constraintRegMap[cleanC]) {
                    op.val = regs[constraintRegMap[cleanC]];
                }
                writePtr(op.ptr, op.val, stmt.line);
            }
        });
    }

    function evalExpr(node, env) {
        if (!node) return 0;
        tick(node.line);

        switch (node.kind) {
            case 'Literal':
                return node.value;

            case 'NullPtr':
                return { __ptr: true, kind: 'null', addr: 0 };

            case 'Comma':
                evalExpr(node.left, env);
                return evalExpr(node.right, env);

            case 'Cast': {
                const val = evalExpr(node.expr, env);
                // When casting a fresh `malloc`/`calloc` heap pointer to `Struct *`, initialize its struct slot
                if (val && val.__ptr && val.kind === 'heap' && node.targetType.includes('*')) {
                    const pointee = node.targetType.replace(/\s*\*\s*/g, ' ').trim();
                    const resolved = resolveTypeName(pointee);
                    if ((resolved.startsWith('struct ') || resolved.startsWith('union ')) && val.block.data[val.offset] === 0) {
                        const inst = createStructInstance(pointee, null, env);
                        if (inst) val.block.data[val.offset] = inst;
                    }
                }
                return castNumericValue(val, node.targetType);
            }

            case 'CompoundLiteral': {
                const inst = createStructInstance(node.targetType, node.initList, env);
                return inst !== null ? inst : node.initList.items.map((it) => evalExpr(it, env));
            }

            case 'Var': {
                const scope = lookupVar(env, node.name, node.line);
                return scope[node.name];
            }

            case 'Member': {
                let target = evalExpr(node.target, env);
                if (node.arrow) {
                    if (!target || !target.__ptr) {
                        throw new Error(`Line ${node.line}: '->' requires a pointer to struct`);
                    }
                    target = readPtr(target, node.line);
                }
                if (target && target.__struct) {
                    return target.__fields[node.field];
                }
                throw new Error(`Line ${node.line}: Member access '${node.field}' on non-struct value`);
            }

            case 'Index': {
                const target = evalExpr(node.target, env);
                const idx    = Math.trunc(evalExpr(node.index, env));
                if (typeof target === 'string') {
                    return idx >= 0 && idx < target.length ? target.charCodeAt(idx) : 0;
                }
                if (Array.isArray(target)) {
                    return target[idx] ?? 0;
                }
                if (target && target.__ptr) {
                    const shifted = addPtrOffset(target, idx, node.line);
                    return readPtr(shifted, node.line);
                }
                throw new Error(`Line ${node.line}: Subscripted value is not an array or pointer`);
            }

            case 'Sizeof': {
                const v = evalExpr(node.expr, env);
                if (Array.isArray(v)) return v.__isCharArray ? v.length : v.length * 4;
                if (typeof v === 'string') return v.length + 1;
                if (v && v.__ptr) return 8;
                if (v && v.__struct) return Object.keys(v.__fields).length * 4;
                return 4;
            }

            case 'Unary': {
                if (node.op === '&') {
                    return makeAddressOf(node.expr, env);
                }
                if (node.op === '*') {
                    const ptr = evalExpr(node.expr, env);
                    if (Array.isArray(ptr)) return ptr[0] ?? 0;
                    if (typeof ptr === 'string') return ptr.length > 0 ? ptr.charCodeAt(0) : 0;
                    return readPtr(ptr, node.line);
                }
                if (node.op === '++' || node.op === '--') {
                    const delta = node.op === '++' ? 1 : -1;
                    if (node.expr.kind === 'Var') {
                        const scope = lookupVar(env, node.expr.name, node.line);
                        const cur = scope[node.expr.name];
                        if (cur && cur.__ptr) {
                            const nextPtr = addPtrOffset(cur, delta, node.line);
                            scope[node.expr.name] = nextPtr;
                            return node.prefix ? nextPtr : cur;
                        }
                        const old = Number(cur) || 0;
                        const vType = scope.__types && scope.__types[node.expr.name];
                        const updated = vType ? castNumericValue(old + delta, vType) : old + delta;
                        scope[node.expr.name] = updated;
                        return node.prefix ? updated : old;
                    }
                    if (node.expr.kind === 'Index') {
                        const arr = evalExpr(node.expr.target, env);
                        const idx = Math.trunc(evalExpr(node.expr.index, env));
                        if (arr && arr.__ptr) {
                            const p = addPtrOffset(arr, idx, node.line);
                            const old = Number(readPtr(p, node.line)) || 0;
                            writePtr(p, old + delta, node.line);
                            return node.prefix ? old + delta : old;
                        }
                        const old = Number(arr[idx]) || 0;
                        arr[idx]  = old + delta;
                        return node.prefix ? arr[idx] : old;
                    }
                    if (node.expr.kind === 'Member') {
                        let obj = evalExpr(node.expr.target, env);
                        if (node.expr.arrow && obj && obj.__ptr) obj = readPtr(obj, node.line);
                        const old = Number(obj.__fields[node.expr.field]) || 0;
                        obj.__fields[node.expr.field] = old + delta;
                        return node.prefix ? obj.__fields[node.expr.field] : old;
                    }
                }
                const val = evalExpr(node.expr, env);
                if (node.op === '-') return -val;
                if (node.op === '+') return +val;
                if (node.op === '!') {
                    if (val && val.__ptr) return val.kind === 'null' ? 1 : 0;
                    return val ? 0 : 1;
                }
                if (node.op === '~') return (~val) >>> 0;
                return val;
            }

            case 'Binary': {
                if (node.op === '&&') {
                    const l = evalExpr(node.left, env);
                    const lTrue = (l && l.__ptr) ? l.kind !== 'null' : Boolean(l);
                    if (!lTrue) return 0;
                    const r = evalExpr(node.right, env);
                    return ((r && r.__ptr) ? r.kind !== 'null' : Boolean(r)) ? 1 : 0;
                }
                if (node.op === '||') {
                    const l = evalExpr(node.left, env);
                    const lTrue = (l && l.__ptr) ? l.kind !== 'null' : Boolean(l);
                    if (lTrue) return 1;
                    const r = evalExpr(node.right, env);
                    return ((r && r.__ptr) ? r.kind !== 'null' : Boolean(r)) ? 1 : 0;
                }
                const l = evalExpr(node.left, env);
                const r = evalExpr(node.right, env);

                // Pointer comparisons (`p == NULL`, `p != NULL`, `p1 == p2`)
                if ((l && l.__ptr) || (r && r.__ptr)) {
                    const lIsNull = (l && l.__ptr && l.kind === 'null') || l === 0;
                    const rIsNull = (r && r.__ptr && r.kind === 'null') || r === 0;
                    if (node.op === '==') {
                        if (lIsNull && rIsNull) return 1;
                        if (lIsNull || rIsNull) return 0;
                        return (l.addr === r.addr) ? 1 : 0;
                    }
                    if (node.op === '!=') {
                        if (lIsNull && rIsNull) return 0;
                        if (lIsNull || rIsNull) return 1;
                        return (l.addr !== r.addr) ? 1 : 0;
                    }
                    if (node.op === '+' && (l && l.__ptr) && typeof r === 'number') {
                        return addPtrOffset(l, Math.trunc(r), node.line);
                    }
                    if (node.op === '+' && typeof l === 'number' && (r && r.__ptr)) {
                        return addPtrOffset(r, Math.trunc(l), node.line);
                    }
                    if (node.op === '-' && (l && l.__ptr) && typeof r === 'number') {
                        return addPtrOffset(l, -Math.trunc(r), node.line);
                    }
                    if (node.op === '-' && (l && l.__ptr) && (r && r.__ptr)) {
                        if (l.kind === 'elem' && r.kind === 'elem') return l.index - r.index;
                        if (l.kind === 'heap' && r.kind === 'heap') return l.offset - r.offset;
                        return Math.trunc((l.addr - r.addr) / 4);
                    }
                }

                // Array decay on `arr + offset`
                if (node.op === '+' && (Array.isArray(l) || typeof l === 'string') && typeof r === 'number') {
                    return addPtrOffset(l, Math.trunc(r), node.line);
                }

                switch (node.op) {
                    case '+':  return l + r;
                    case '-':  return l - r;
                    case '*':  return l * r;
                    case '/':
                        if (r === 0) throw new Error(`Line ${node.line}: Division by zero`);
                        return Number.isInteger(l) && Number.isInteger(r) ? Math.trunc(l / r) : l / r;
                    case '%':
                        if (r === 0) throw new Error(`Line ${node.line}: Modulo by zero`);
                        return l % r;
                    case '==': return l === r ? 1 : 0;
                    case '!=': return l !== r ? 1 : 0;
                    case '<':  return l < r ? 1 : 0;
                    case '<=': return l <= r ? 1 : 0;
                    case '>':  return l > r ? 1 : 0;
                    case '>=': return l >= r ? 1 : 0;
                    case '&':  return (l & r) >>> 0;
                    case '|':  return (l | r) >>> 0;
                    case '^':  return (l ^ r) >>> 0;
                    case '<<': return (l << r) >>> 0;
                    case '>>': return l < 0 ? (l >> r) : (l >>> r);
                }
                return 0;
            }

            case 'Ternary': {
                const c = evalExpr(node.cond, env);
                const truthy = (c && c.__ptr) ? c.kind !== 'null' : Boolean(c);
                return truthy ? evalExpr(node.thenExpr, env) : evalExpr(node.elseExpr, env);
            }

            case 'Assign': {
                let rhs = evalExpr(node.right, env);
                if (rhs && rhs.__struct) rhs = cloneStruct(rhs);

                const applyOp = (cur, val) => {
                    if (cur && cur.__ptr && (node.op === '+=' || node.op === '-=')) {
                        const d = Math.trunc(Number(val) || 0);
                        return addPtrOffset(cur, node.op === '+=' ? d : -d, node.line);
                    }
                    switch (node.op) {
                        case '=':   return val;
                        case '+=':  return cur + val;
                        case '-=':  return cur - val;
                        case '*=':  return cur * val;
                        case '/=':  return Number.isInteger(cur) && Number.isInteger(val) ? Math.trunc(cur / val) : cur / val;
                        case '%=':  return cur % val;
                        case '&=':  return (cur & val) >>> 0;
                        case '|=':  return (cur | val) >>> 0;
                        case '^=':  return (cur ^ val) >>> 0;
                        case '<<=': return (cur << val) >>> 0;
                        case '>>=': return cur < 0 ? (cur >> val) : (cur >>> val);
                        default:    return val;
                    }
                };

                if (node.left.kind === 'Var') {
                    const scope = lookupVar(env, node.left.name, node.line);
                    const vType = scope.__types && scope.__types[node.left.name];
                    let res = applyOp(scope[node.left.name], rhs);
                    if (vType && typeof res === 'number') res = castNumericValue(res, vType);
                    scope[node.left.name] = res;
                    return res;
                }
                if (node.left.kind === 'Unary' && node.left.op === '*') {
                    const ptr = evalExpr(node.left.expr, env);
                    const cur = node.op === '=' ? 0 : readPtr(ptr, node.line);
                    return writePtr(ptr, applyOp(cur, rhs), node.line);
                }
                if (node.left.kind === 'Index') {
                    const arr = evalExpr(node.left.target, env);
                    const idx = Math.trunc(evalExpr(node.left.index, env));
                    if (arr && arr.__ptr) {
                        const p = addPtrOffset(arr, idx, node.line);
                        const cur = node.op === '=' ? 0 : readPtr(p, node.line);
                        return writePtr(p, applyOp(cur, rhs), node.line);
                    }
                    arr[idx] = applyOp(arr[idx] ?? 0, rhs);
                    return arr[idx];
                }
                if (node.left.kind === 'Member') {
                    let obj = evalExpr(node.left.target, env);
                    if (node.left.arrow && obj && obj.__ptr) {
                        obj = readPtr(obj, node.line);
                    }
                    if (!obj || !obj.__struct) {
                        throw new Error(`Line ${node.line}: Invalid struct member assignment`);
                    }
                    obj.__fields[node.left.field] = applyOp(obj.__fields[node.left.field], rhs);
                    return obj.__fields[node.left.field];
                }
                throw new Error(`Line ${node.line}: Invalid assignment target`);
            }

            case 'Call': {
                const args = node.args.map((a) => evalExpr(a, env));
                // Support calling function pointers stored in variables or struct fields
                if (node.calleeExpr && node.calleeExpr.kind !== 'Var') {
                    const fnVal = evalExpr(node.calleeExpr, env);
                    if (fnVal && fnVal.__fn) {
                        return invokeFunction(fnVal.__fn, args, node.line);
                    }
                    throw new Error(`Line ${node.line}: Called object is not a function`);
                }
                if (node.callee && !ast.functions[node.callee]) {
                    // Check if callee is a local/global function pointer variable
                    for (let s = env.length - 1; s >= 0; s--) {
                        if (Object.prototype.hasOwnProperty.call(env[s], node.callee)) {
                            const v = env[s][node.callee];
                            if (v && v.__fn) {
                                return invokeFunction(v.__fn, args, node.line);
                            }
                        }
                    }
                }
                return invokeFunction(node.callee, args, node.line);
            }
        }
        return 0;
    }

    function writeStringIntoDest(dest, text, maxBytes, line) {
        let arr = null;
        let offset = 0;
        if (Array.isArray(dest)) {
            arr = dest;
        } else if (dest && dest.__ptr) {
            if (dest.kind === 'elem') { arr = dest.arr; offset = dest.index; }
            else if (dest.kind === 'heap') {
                if (dest.block.freed) throw new Error(`Line ${line}: [ASan] Use-after-free in string write`);
                arr = dest.block.data;
                offset = dest.offset;
            } else if (dest.kind === 'var' && Array.isArray(dest.scope[dest.name])) {
                arr = dest.scope[dest.name];
            }
        }
        if (!arr) return 0;
        const limit = maxBytes != null ? Math.max(0, maxBytes - 1) : text.length;
        const copyLen = Math.min(text.length, limit);
        for (let i = 0; i < copyLen; i++) {
            arr[offset + i] = text.charCodeAt(i);
        }
        if (maxBytes == null || maxBytes > 0) {
            arr[offset + copyLen] = 0;
        }
        return text.length;
    }

    function invokeFunction(name, args, line) {
        // I/O & formatting built-ins
        if (name === 'printf') {
            const text = formatCPrintf(cValToJSString(args[0] ?? ''), args.slice(1));
            stdoutBuf += text;
            return text.length;
        }
        if (name === 'snprintf') {
            const dest = args[0];
            const size = Math.trunc(Number(args[1]) || 0);
            const fmt  = cValToJSString(args[2] ?? '');
            const text = formatCPrintf(fmt, args.slice(3));
            return writeStringIntoDest(dest, text, size, line);
        }
        if (name === 'sprintf') {
            const dest = args[0];
            const fmt  = cValToJSString(args[1] ?? '');
            const text = formatCPrintf(fmt, args.slice(2));
            return writeStringIntoDest(dest, text, null, line);
        }
        if (name === 'puts') {
            const str = cValToJSString(args[0] ?? '');
            stdoutBuf += str + '\n';
            return str.length + 1;
        }
        if (name === 'putchar') {
            const ch = typeof args[0] === 'string' ? args[0][0] : String.fromCharCode(Number(args[0]) || 0);
            stdoutBuf += ch;
            return ch.charCodeAt(0);
        }

        // Dynamic heap built-ins (`malloc`, `calloc`, `realloc`, `free`)
        if (name === 'malloc') {
            const bytes = Math.max(1, Math.trunc(Number(args[0]) || 0));
            const block = { data: new Array(bytes).fill(0), byteSize: bytes, freed: false };
            return { __ptr: true, kind: 'heap', block, offset: 0, addr: nextAddr += Math.max(16, bytes) };
        }
        if (name === 'calloc') {
            const count = Math.max(1, Math.trunc(Number(args[0]) || 0));
            const elemSz = Math.max(1, Math.trunc(Number(args[1]) || 1));
            const total = count * elemSz;
            const block = { data: new Array(total).fill(0), byteSize: total, freed: false };
            return { __ptr: true, kind: 'heap', block, offset: 0, addr: nextAddr += Math.max(16, total) };
        }
        if (name === 'realloc') {
            const oldPtr = args[0];
            const newBytes = Math.max(1, Math.trunc(Number(args[1]) || 0));
            const newData = new Array(newBytes).fill(0);
            if (oldPtr && oldPtr.__ptr && oldPtr.kind === 'heap') {
                if (oldPtr.block.freed) throw new Error(`Line ${line}: [ASan] realloc on freed pointer`);
                const oldData = oldPtr.block.data;
                for (let i = 0; i < Math.min(oldData.length, newBytes); i++) {
                    newData[i] = oldData[i];
                }
                oldPtr.block.freed = true;
            }
            const block = { data: newData, byteSize: newBytes, freed: false };
            return { __ptr: true, kind: 'heap', block, offset: 0, addr: nextAddr += Math.max(16, newBytes) };
        }
        if (name === 'free') {
            const ptr = args[0];
            if (!ptr || (ptr.__ptr && ptr.kind === 'null') || ptr === 0) return 0;
            if (ptr.__ptr && ptr.kind === 'heap') {
                if (ptr.block.freed) {
                    throw new Error(`Line ${line}: [ASan] Double free detected`);
                }
                ptr.block.freed = true;
                return 0;
            }
            return 0;
        }

        // Memory built-ins (`memcpy`, `memset`) — including IEEE-754 float <-> uint32_t type punning!
        if (name === 'memcpy') {
            const dst = args[0];
            const src = args[1];
            const n   = Math.trunc(Number(args[2]) || 0);

            // Handle scalar pointer-to-scalar pointer (e.g., `memcpy(&bits, &f, sizeof(bits))`)
            if (dst && dst.__ptr && dst.kind === 'var' && src && src.__ptr && src.kind === 'var') {
                const dstType = resolveTypeName(dst.scope.__types && dst.scope.__types[dst.name]);
                const srcType = resolveTypeName(src.scope.__types && src.scope.__types[src.name]);
                const srcVal  = readPtr(src, line);
                const buf = new ArrayBuffer(8);
                const dv  = new DataView(buf);
                if (srcType === 'float' && (dstType === 'uint32_t' || dstType === 'unsigned int' || dstType === 'int32_t' || dstType === 'int')) {
                    dv.setFloat32(0, Number(srcVal) || 0, true);
                    writePtr(dst, dv.getUint32(0, true), line);
                    return dst;
                }
                if ((srcType === 'uint32_t' || srcType === 'unsigned int') && dstType === 'float') {
                    dv.setUint32(0, (Number(srcVal) || 0) >>> 0, true);
                    writePtr(dst, dv.getFloat32(0, true), line);
                    return dst;
                }
                writePtr(dst, srcVal && srcVal.__struct ? cloneStruct(srcVal) : srcVal, line);
                return dst;
            }

            // Copy between arrays / heap blocks / strings
            const getBacking = (p) => {
                if (Array.isArray(p)) return { arr: p, off: 0 };
                if (typeof p === 'string') return { arr: stringToCharArray(p), off: 0 };
                if (p && p.__ptr) {
                    if (p.kind === 'elem') return { arr: p.arr, off: p.index };
                    if (p.kind === 'heap') return { arr: p.block.data, off: p.offset };
                    if (p.kind === 'str')  return { arr: stringToCharArray(p.str), off: p.index };
                    if (p.kind === 'var' && Array.isArray(p.scope[p.name])) return { arr: p.scope[p.name], off: 0 };
                }
                return null;
            };
            const dB = getBacking(dst);
            const sB = getBacking(src);
            if (dB && sB) {
                for (let i = 0; i < n; i++) {
                    dB.arr[dB.off + i] = sB.arr[sB.off + i] ?? 0;
                }
            }
            return dst;
        }
        if (name === 'memset') {
            const dst = args[0];
            const val = Math.trunc(Number(args[1]) || 0) & 0xff;
            const n   = Math.trunc(Number(args[2]) || 0);
            if (Array.isArray(dst)) {
                for (let i = 0; i < n && i < dst.length; i++) dst[i] = val;
            } else if (dst && dst.__ptr && dst.kind === 'heap') {
                for (let i = 0; i < n && dst.offset + i < dst.block.data.length; i++) dst.block.data[dst.offset + i] = val;
            } else if (dst && dst.__ptr && dst.kind === 'elem') {
                for (let i = 0; i < n; i++) dst.arr[dst.index + i] = val;
            }
            return dst;
        }

        // String & char built-ins
        if (name === 'strlen') return cValToJSString(args[0] ?? '').length;
        if (name === 'strcmp') {
            const a = cValToJSString(args[0] ?? '');
            const b = cValToJSString(args[1] ?? '');
            return a === b ? 0 : (a < b ? -1 : 1);
        }
        if (name === 'strncmp') {
            const n = Math.trunc(Number(args[2]) || 0);
            const a = cValToJSString(args[0] ?? '').slice(0, n);
            const b = cValToJSString(args[1] ?? '').slice(0, n);
            return a === b ? 0 : (a < b ? -1 : 1);
        }
        if (name === 'strcpy') {
            writeStringIntoDest(args[0], cValToJSString(args[1] ?? ''), null, line);
            return args[0];
        }
        if (name === 'strncpy') {
            const n = Math.trunc(Number(args[2]) || 0);
            writeStringIntoDest(args[0], cValToJSString(args[1] ?? ''), n + 1, line);
            return args[0];
        }
        if (name === 'strcat') {
            const cur = cValToJSString(args[0] ?? '');
            const add = cValToJSString(args[1] ?? '');
            writeStringIntoDest(args[0], cur + add, null, line);
            return args[0];
        }
        if (name === 'atoi') return parseInt(cValToJSString(args[0] ?? ''), 10) || 0;
        if (name === 'toupper') {
            const c = Number(args[0]) || 0;
            return (c >= 97 && c <= 122) ? c - 32 : c;
        }
        if (name === 'tolower') {
            const c = Number(args[0]) || 0;
            return (c >= 65 && c <= 90) ? c + 32 : c;
        }
        if (name === 'isdigit') {
            const c = Number(args[0]) || 0;
            return (c >= 48 && c <= 57) ? 1 : 0;
        }
        if (name === 'isalpha') {
            const c = Number(args[0]) || 0;
            return ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) ? 1 : 0;
        }
        if (name === 'isspace') {
            const c = Number(args[0]) || 0;
            return (c === 32 || c === 9 || c === 10 || c === 13) ? 1 : 0;
        }

        // Math built-ins
        if (name === 'abs' || name === 'fabs') return Math.abs(Number(args[0]) || 0);
        if (name === 'sqrt') return Math.sqrt(Number(args[0]) || 0);
        if (name === 'pow') return Math.pow(Number(args[0]) || 0, Number(args[1]) || 0);
        if (name === 'floor') return Math.floor(Number(args[0]) || 0);
        if (name === 'ceil') return Math.ceil(Number(args[0]) || 0);

        const fn = ast.functions[name];
        if (!fn) {
            throw new Error(`Line ${line}: Implicit or undefined function '${name}'`);
        }

        const localScope = { __types: {}, __fnName: name };
        fn.params.forEach((p, idx) => {
            let argVal = args[idx] ?? 0;
            if (argVal && argVal.__struct) {
                argVal = cloneStruct(argVal); // C passes structs by value
            }
            if (p.type && p.type.includes('*') && Array.isArray(argVal)) {
                argVal = { __ptr: true, kind: 'elem', arr: argVal, index: 0, addr: nextAddr += 8 };
            }
            localScope[p.name] = argVal;
            localScope.__types[p.name] = p.type;
        });

        const callEnv = [envRoot, localScope];
        const res = execStmt(fn.body, callEnv, name);
        if (res && res.type === 'return') {
            return res.value;
        }
        return 0;
    }

    function execStmt(stmt, env, currentFn = '') {
        if (!stmt) return null;
        tick(stmt.line);

        switch (stmt.kind) {
            case 'Empty':
                return null;

            case 'InlineAsm':
                execInlineAsm(stmt, env);
                return null;

            case 'Block': {
                const blockScope = { __types: {} };
                env.push(blockScope);
                try {
                    for (const child of stmt.body) {
                        const signal = execStmt(child, env, currentFn);
                        if (signal) return signal;
                    }
                } finally {
                    env.pop();
                }
                return null;
            }

            case 'VarDecl': {
                const currentScope = env[env.length - 1];
                if (!currentScope.__types) currentScope.__types = {};

                for (const d of stmt.decls) {
                    currentScope.__types[d.name] = d.baseType;

                    // Static local variable persists across calls
                    if (stmt.isStatic && currentFn) {
                        const sKey = `${currentFn}:${d.name}:${stmt.line}`;
                        if (!Object.prototype.hasOwnProperty.call(staticStore, sKey)) {
                            const initVal = d.init ? evalExpr(d.init, env) : 0;
                            staticStore[sKey] = { val: typeof initVal === 'number' ? castNumericValue(initVal, d.baseType) : initVal };
                        }
                        // Bind a getter/setter on currentScope pointing directly at staticStore[sKey]
                        Object.defineProperty(currentScope, d.name, {
                            enumerable: true,
                            configurable: true,
                            get() { return staticStore[sKey].val; },
                            set(v) { staticStore[sKey].val = v; },
                        });
                        lastExprVal = staticStore[sKey].val;
                        continue;
                    }

                    if (d.isArray) {
                        const isCharArr = /\bchar\b/.test(d.baseType) && !d.isPointer;
                        if (isCharArr && d.init && d.init.kind === 'Literal' && d.init.isString) {
                            const len = d.arraySize ? Math.trunc(evalExpr(d.arraySize, env)) : d.init.value.length + 1;
                            currentScope[d.name] = stringToCharArray(d.init.value, len);
                        } else {
                            const initItems = d.init && d.init.kind === 'InitList'
                                ? d.init.items.map((it) => {
                                    if (it.kind === 'InitList') {
                                        const st = createStructInstance(d.baseType, it, env);
                                        return st !== null ? st : it.items.map((sub) => evalExpr(sub, env));
                                    }
                                    return evalExpr(it, env);
                                })
                                : [];
                            const len = d.arraySize ? Math.trunc(evalExpr(d.arraySize, env)) : initItems.length;
                            const arr = new Array(Math.max(len, initItems.length)).fill(0);
                            if (isCharArr) arr.__isCharArray = true;
                            for (let k = 0; k < arr.length; k++) {
                                if (k < initItems.length) {
                                    arr[k] = initItems[k];
                                } else {
                                    const st = createStructInstance(d.baseType, null, env);
                                    if (st !== null) arr[k] = st;
                                }
                            }
                            currentScope[d.name] = arr;
                        }
                    } else if (!d.isPointer && (resolveTypeName(d.baseType).startsWith('struct ') || resolveTypeName(d.baseType).startsWith('union '))) {
                        if (d.init && d.init.kind === 'InitList') {
                            currentScope[d.name] = createStructInstance(d.baseType, d.init, env);
                        } else if (d.init) {
                            const v = evalExpr(d.init, env);
                            currentScope[d.name] = (v && v.__struct) ? cloneStruct(v) : v;
                        } else {
                            currentScope[d.name] = createStructInstance(d.baseType, null, env);
                        }
                    } else {
                        let val = d.init ? evalExpr(d.init, env) : (d.isPointer ? { __ptr: true, kind: 'null', addr: 0 } : 0);
                        if (d.isPointer && Array.isArray(val)) {
                            val = { __ptr: true, kind: 'elem', arr: val, index: 0, addr: nextAddr += 8 };
                        } else if (d.isPointer && typeof val === 'string') {
                            val = { __ptr: true, kind: 'str', str: val, index: 0, addr: nextAddr += 8 };
                        } else if (d.isPointer && val && val.__ptr && val.kind === 'heap') {
                            const pointee = d.baseType.replace(/\s*\*\s*/g, ' ').trim();
                            const resolved = resolveTypeName(pointee);
                            if ((resolved.startsWith('struct ') || resolved.startsWith('union ')) && val.block.data[val.offset] === 0) {
                                const inst = createStructInstance(pointee, null, env);
                                if (inst) val.block.data[val.offset] = inst;
                            }
                        } else if (typeof val === 'number') {
                            val = castNumericValue(val, d.baseType);
                        }
                        currentScope[d.name] = val;
                    }
                    lastExprVal = currentScope[d.name];
                }
                return null;
            }

            case 'ExprStmt':
                lastExprVal = evalExpr(stmt.expr, env);
                return null;

            case 'If': {
                const c = evalExpr(stmt.cond, env);
                const truthy = (c && c.__ptr) ? c.kind !== 'null' : Boolean(c);
                if (truthy) {
                    return execStmt(stmt.thenBranch, env, currentFn);
                } else if (stmt.elseBranch) {
                    return execStmt(stmt.elseBranch, env, currentFn);
                }
                return null;
            }

            case 'Switch': {
                const targetVal = evalExpr(stmt.disc, env);
                let matchedIdx = -1;
                let defaultIdx = -1;
                stmt.cases.forEach((c, idx) => {
                    if (c.isDefault) {
                        defaultIdx = idx;
                    } else if (matchedIdx === -1 && evalExpr(c.testExpr, env) === targetVal) {
                        matchedIdx = idx;
                    }
                });
                const startIdx = matchedIdx !== -1 ? matchedIdx : defaultIdx;
                if (startIdx === -1) return null;
                for (let i = startIdx; i < stmt.cases.length; i++) {
                    for (const child of stmt.cases[i].stmts) {
                        const sig = execStmt(child, env, currentFn);
                        if (sig) {
                            if (sig.type === 'break') return null;
                            return sig;
                        }
                    }
                }
                return null;
            }

            case 'While':
                while (true) {
                    const c = evalExpr(stmt.cond, env);
                    if (!((c && c.__ptr) ? c.kind !== 'null' : Boolean(c))) break;
                    const sig = execStmt(stmt.body, env, currentFn);
                    if (sig) {
                        if (sig.type === 'break') break;
                        if (sig.type === 'continue') continue;
                        return sig;
                    }
                }
                return null;

            case 'DoWhile':
                do {
                    const sig = execStmt(stmt.body, env, currentFn);
                    if (sig) {
                        if (sig.type === 'break') break;
                        if (sig.type === 'continue') continue;
                        return sig;
                    }
                    const c = evalExpr(stmt.cond, env);
                    if (!((c && c.__ptr) ? c.kind !== 'null' : Boolean(c))) break;
                } while (true);
                return null;

            case 'For': {
                const forScope = { __types: {} };
                env.push(forScope);
                try {
                    if (stmt.init) {
                        if (stmt.init.kind === 'VarDecl') execStmt(stmt.init, env, currentFn);
                        else evalExpr(stmt.init, env);
                    }
                    while (true) {
                        if (stmt.cond) {
                            const c = evalExpr(stmt.cond, env);
                            if (!((c && c.__ptr) ? c.kind !== 'null' : Boolean(c))) break;
                        }
                        const sig = execStmt(stmt.body, env, currentFn);
                        if (sig) {
                            if (sig.type === 'break') break;
                            if (sig.type !== 'continue') return sig;
                        }
                        if (stmt.step) evalExpr(stmt.step, env);
                    }
                } finally {
                    env.pop();
                }
                return null;
            }

            case 'Return':
                return { type: 'return', value: stmt.expr ? evalExpr(stmt.expr, env) : 0 };

            case 'Break':
                return { type: 'break' };

            case 'Continue':
                return { type: 'continue' };
        }
        return null;
    }

    const envRoot = { __types: {} };
    const topEnv  = [envRoot];

    for (const stmt of ast.topStatements) {
        execStmt(stmt, topEnv, '');
    }

    if (ast.functions.main) {
        lastExprVal = invokeFunction('main', [], ast.functions.main.line);
    }

    const outLines = stdoutBuf.length > 0
        ? stdoutBuf.replace(/\n$/, '').split('\n')
        : [];

    return { outLines, lastExprVal, envRoot };
}

// Runs a complete C source string and returns `{ outLines, errLines }`.
async function runCFile(codeString) {
    try {
        const cleaned = preprocessCCode(codeString);
        const tokens  = tokenizeC(cleaned);
        const ast     = parseCProgram(tokens);
        const result  = executeCProgram(ast);
        return { outLines: result.outLines, errLines: [] };
    } catch (err) {
        return { outLines: [], errLines: [String(err.message || err)] };
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// PART 2 — x86-64 / x86 ASSEMBLY (NASM / INTEL SYNTAX) INTERPRETER
// ══════════════════════════════════════════════════════════════════════════════

// Maps 64-bit, 32-bit, 16-bit, and 8-bit x86-64 register aliases to their canonical 64-bit register name.
const ASM_REGISTER_MAP = {
    rax: 'rax', eax: 'rax', ax: 'rax', al: 'rax',
    rbx: 'rbx', ebx: 'rbx', bx: 'rbx', bl: 'rbx',
    rcx: 'rcx', ecx: 'rcx', cx: 'rcx', cl: 'rcx',
    rdx: 'rdx', edx: 'rdx', dx: 'rdx', dl: 'rdx',
    rsi: 'rsi', esi: 'rsi', si: 'rsi',
    rdi: 'rdi', edi: 'rdi', di: 'rdi',
    rbp: 'rbp', ebp: 'rbp', bp: 'rbp',
    rsp: 'rsp', esp: 'rsp', sp: 'rsp',
    r8:  'r8',  r8d: 'r8',
    r9:  'r9',  r9d: 'r9',
    r10: 'r10', r10d: 'r10',
    r11: 'r11', r11d: 'r11',
    r12: 'r12', r12d: 'r12',
    r13: 'r13', r13d: 'r13',
    r14: 'r14', r14d: 'r14',
    r15: 'r15', r15d: 'r15',
};

// Strips `;`, `//`, or `#` comments from a single assembly line while preserving quoted strings.
function stripAsmComment(line) {
    let inQuotes = false;
    let quoteCh  = '';
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === quoteCh && line[i - 1] !== '\\') inQuotes = false;
        } else {
            if (ch === '"' || ch === '\'') {
                inQuotes = true;
                quoteCh  = ch;
            } else if (ch === ';' || ch === '#' || (ch === '/' && line[i + 1] === '/')) {
                return line.slice(0, i);
            }
        }
    }
    return line;
}

// Splits assembly operand lists by comma while keeping commas inside quotes or brackets intact.
function splitAsmOperands(operandStr) {
    const parts = [];
    let current = '';
    let inQuote = false;
    let quoteCh = '';
    let depth   = 0;

    for (let i = 0; i < operandStr.length; i++) {
        const ch = operandStr[i];
        if (inQuote) {
            current += ch;
            if (ch === quoteCh && operandStr[i - 1] !== '\\') inQuote = false;
        } else if (ch === '"' || ch === '\'') {
            inQuote = true;
            quoteCh = ch;
            current += ch;
        } else if (ch === '[') {
            depth++;
            current += ch;
        } else if (ch === ']') {
            depth = Math.max(0, depth - 1);
            current += ch;
        } else if (ch === ',' && depth === 0) {
            parts.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    if (current.trim()) {
        parts.push(current.trim());
    }
    return parts;
}

// Parses and executes an x86-64 / x86 assembly program and returns its stdout, stderr, and final register state.
function executeAsmProgram(rawSource, stopAtLine = null) {
    const regs = {
        rax: 0, rbx: 0, rcx: 0, rdx: 0,
        rsi: 0, rdi: 0, rbp: ASM_STACK_BASE, rsp: ASM_STACK_BASE,
        r8: 0, r9: 0, r10: 0, r11: 0, r12: 0, r13: 0, r14: 0, r15: 0,
    };
    const flags      = { zf: 0, sf: 0, cf: 0, of: 0 };
    const memory     = new Uint8Array(ASM_STACK_BASE + 4096);
    const dataView   = new DataView(memory.buffer);
    const symbols    = {};
    const touchedRegs = new Set();
    let   nextMemPtr = 256; // Starting address for .data allocations
    let   stdoutBuf  = '';

    const rawLines = rawSource.split('\n');
    const instructions = [];
    const labels = {};

    // First pass: parse data definitions (`db`, `equ`), labels, and instructions
    rawLines.forEach((rawLine, lineIdx) => {
        if (stopAtLine !== null && lineIdx > stopAtLine) {
            return;
        }
        let clean = stripAsmComment(rawLine).trim();
        if (!clean) return;

        // Extract leading label `loop_start:` if present
        const labelMatch = clean.match(/^([A-Za-z_.$][\w.$]*):\s*(.*)$/);
        if (labelMatch) {
            const labelName = labelMatch[1];
            labels[labelName]  = instructions.length;
            symbols[labelName] = nextMemPtr;
            clean = labelMatch[2].trim();
            if (!clean) return;
        }

        // Ignore assembler directives like `section .text`, `global _start`, `bits 64`
        if (/^(section|segment|global|extern|bits|default)\b/i.test(clean)) {
            return;
        }

        // Handle `<name> equ <expr>` constant definitions (including `$ - label`)
        const equMatch = clean.match(/^([A-Za-z_.$][\w.$]*)\s+equ\s+(.+)$/i);
        if (equMatch) {
            const symName = equMatch[1];
            const expr    = equMatch[2].trim();
            const lenDiff = expr.match(/^\$\s*-\s*([A-Za-z_.$][\w.$]*)$/);
            if (lenDiff && symbols[lenDiff[1]] !== undefined) {
                symbols[symName] = nextMemPtr - symbols[lenDiff[1]];
            } else {
                symbols[symName] = parseAsmImmediate(expr, symbols);
            }
            return;
        }

        // Handle `<name> db/dw/dd/dq <values>` data definitions
        const dataMatch = clean.match(/^(?:([A-Za-z_.$][\w.$]*)\s+)?(db|dw|dd|dq)\s+(.+)$/i);
        if (dataMatch) {
            const symName = dataMatch[1];
            const dir     = dataMatch[2].toLowerCase();
            const items   = splitAsmOperands(dataMatch[3]);
            if (symName) {
                symbols[symName] = nextMemPtr;
            }
            for (const item of items) {
                if ((item.startsWith('"') && item.endsWith('"')) || (item.startsWith('\'') && item.endsWith('\''))) {
                    const strContent = item.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t');
                    for (let c = 0; c < strContent.length; c++) {
                        memory[nextMemPtr++] = strContent.charCodeAt(c);
                    }
                } else {
                    const val = parseAsmImmediate(item, symbols);
                    if (dir === 'db') {
                        memory[nextMemPtr++] = val & 0xff;
                    } else if (dir === 'dw') {
                        dataView.setInt16(nextMemPtr, val, true);
                        nextMemPtr += 2;
                    } else if (dir === 'dd') {
                        dataView.setInt32(nextMemPtr, val, true);
                        nextMemPtr += 4;
                    } else {
                        dataView.setInt32(nextMemPtr, val, true);
                        nextMemPtr += 8;
                    }
                }
            }
            return;
        }

        // Parse standard instruction mnemonic and operands
        const insMatch = clean.match(/^([A-Za-z]+)\s*(.*)$/);
        if (insMatch) {
            const op       = insMatch[1].toLowerCase();
            const operands = insMatch[2] ? splitAsmOperands(insMatch[2]) : [];
            instructions.push({ op, operands, line: lineIdx + 1 });
        }
    });

    function parseAsmImmediate(token, symMap) {
        const trimmed = String(token).trim().replace(/^%/, '');
        if (symMap && Object.prototype.hasOwnProperty.call(symMap, trimmed)) {
            return symMap[trimmed];
        }
        if (/^0x[0-9a-f]+$/i.test(trimmed)) return parseInt(trimmed, 16);
        if (/^[0-9a-f]+h$/i.test(trimmed)) return parseInt(trimmed.slice(0, -1), 16);
        if (/^0b[01]+$/i.test(trimmed)) return parseInt(trimmed.slice(2), 2);
        if ((trimmed.startsWith('\'') && trimmed.endsWith('\'')) && trimmed.length === 3) {
            return trimmed.charCodeAt(1);
        }
        const n = Number(trimmed);
        if (!Number.isNaN(n)) return Math.trunc(n);
        return 0;
    }

    function resolveReg(token) {
        if (!token) return null;
        const clean = token.trim().replace(/^%/, '').toLowerCase();
        return ASM_REGISTER_MAP[clean] || null;
    }

    function readEffectiveAddress(innerExpr) {
        // Supports `[reg]`, `[label]`, `[reg + imm]`, `[reg - imm]`
        const parts = innerExpr.replace(/\s+/g, '').split(/([+-])/);
        let addr = 0;
        let sign = 1;
        for (const p of parts) {
            if (p === '+') { sign = 1; continue; }
            if (p === '-') { sign = -1; continue; }
            if (!p) continue;
            const r = resolveReg(p);
            if (r) {
                addr += sign * regs[r];
            } else {
                addr += sign * parseAsmImmediate(p, symbols);
            }
        }
        return Math.max(0, Math.min(addr, memory.length - 8));
    }

    function readOperand(opStr) {
        if (!opStr) return 0;
        const trimmed = opStr.trim().replace(/^(byte|word|dword|qword)\s+(ptr\s+)?/i, '');
        const reg = resolveReg(trimmed);
        if (reg) return regs[reg];

        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            const addr = readEffectiveAddress(trimmed.slice(1, -1));
            return dataView.getInt32(addr, true);
        }

        return parseAsmImmediate(trimmed, symbols);
    }

    function writeOperand(opStr, value) {
        const intVal  = Math.trunc(Number(value) || 0);
        const trimmed = opStr.trim().replace(/^(byte|word|dword|qword)\s+(ptr\s+)?/i, '');
        const reg     = resolveReg(trimmed);
        if (reg) {
            regs[reg] = intVal;
            touchedRegs.add(reg);
            return;
        }
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            const addr = readEffectiveAddress(trimmed.slice(1, -1));
            if (/^byte\b/i.test(opStr.trim())) {
                memory[addr] = intVal & 0xff;
            } else {
                dataView.setInt32(addr, intVal, true);
            }
        }
    }

    function updateFlags(result) {
        const v = Math.trunc(result);
        flags.zf = v === 0 ? 1 : 0;
        flags.sf = v < 0 ? 1 : 0;
    }

    function readCStringFromMemory(addr, maxLen = 256) {
        let out = '';
        for (let i = 0; i < maxLen && addr + i < memory.length; i++) {
            const byte = memory[addr + i];
            if (byte === 0) break;
            out += String.fromCharCode(byte);
        }
        return out;
    }

    // Start at `_start` or `main` if defined, otherwise at instruction 0
    let ip = labels._start ?? labels.main ?? 0;
    let steps = 0;
    const callStack = [];

    while (ip >= 0 && ip < instructions.length) {
        if (++steps > MAX_EXECUTION_STEPS) {
            throw new Error(`Assembly execution exceeded ${MAX_EXECUTION_STEPS} instructions (infinite loop guard)`);
        }

        const ins = instructions[ip];
        const op  = ins.op;
        const [a, b, c] = ins.operands;

        switch (op) {
            case 'nop':
                ip++;
                break;

            case 'mov':
            case 'movzx':
            case 'movsx':
                writeOperand(a, readOperand(b));
                ip++;
                break;

            case 'lea': {
                const inner = b.trim().replace(/^\[|\]$/g, '');
                writeOperand(a, readEffectiveAddress(inner));
                ip++;
                break;
            }

            case 'xchg': {
                const va = readOperand(a);
                const vb = readOperand(b);
                writeOperand(a, vb);
                writeOperand(b, va);
                ip++;
                break;
            }

            case 'add': {
                const res = readOperand(a) + readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'sub': {
                const res = readOperand(a) - readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'inc': {
                const res = readOperand(a) + 1;
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'dec': {
                const res = readOperand(a) - 1;
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'imul':
            case 'mul': {
                if (c !== undefined) {
                    const res = readOperand(b) * readOperand(c);
                    writeOperand(a, res);
                    updateFlags(res);
                } else if (b !== undefined) {
                    const res = readOperand(a) * readOperand(b);
                    writeOperand(a, res);
                    updateFlags(res);
                } else {
                    const res = regs.rax * readOperand(a);
                    regs.rax = res;
                    touchedRegs.add('rax');
                    updateFlags(res);
                }
                ip++;
                break;
            }

            case 'idiv':
            case 'div': {
                const divisor = readOperand(a);
                if (divisor === 0) throw new Error(`Line ${ins.line}: Division by zero`);
                const quotient  = Math.trunc(regs.rax / divisor);
                const remainder = regs.rax % divisor;
                regs.rax = quotient;
                regs.rdx = remainder;
                touchedRegs.add('rax');
                touchedRegs.add('rdx');
                ip++;
                break;
            }

            case 'neg': {
                const res = -readOperand(a);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'and': {
                const res = readOperand(a) & readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'or': {
                const res = readOperand(a) | readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'xor': {
                const res = readOperand(a) ^ readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'not': {
                const res = ~readOperand(a);
                writeOperand(a, res);
                ip++;
                break;
            }

            case 'shl':
            case 'sal': {
                const res = readOperand(a) << readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'shr': {
                const res = readOperand(a) >>> readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'sar': {
                const res = readOperand(a) >> readOperand(b);
                writeOperand(a, res);
                updateFlags(res);
                ip++;
                break;
            }

            case 'cmp': {
                const diff = readOperand(a) - readOperand(b);
                updateFlags(diff);
                flags.cf = readOperand(a) < readOperand(b) ? 1 : 0;
                ip++;
                break;
            }

            case 'test': {
                const res = readOperand(a) & readOperand(b);
                updateFlags(res);
                ip++;
                break;
            }

            case 'push':
                regs.rsp -= ASM_WORD_BYTES;
                dataView.setInt32(regs.rsp, readOperand(a), true);
                ip++;
                break;

            case 'pop':
                writeOperand(a, dataView.getInt32(regs.rsp, true));
                regs.rsp += ASM_WORD_BYTES;
                ip++;
                break;

            case 'jmp':
                if (labels[a] === undefined) throw new Error(`Line ${ins.line}: Unknown label '${a}'`);
                ip = labels[a];
                break;

            case 'je':
            case 'jz':
                ip = flags.zf === 1 ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'jne':
            case 'jnz':
                ip = flags.zf === 0 ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'jg':
            case 'jnle':
                ip = (flags.zf === 0 && flags.sf === 0) ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'jge':
            case 'jnl':
                ip = flags.sf === 0 ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'jl':
            case 'jnge':
                ip = flags.sf === 1 ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'jle':
            case 'jng':
                ip = (flags.zf === 1 || flags.sf === 1) ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'loop':
                regs.rcx -= 1;
                touchedRegs.add('rcx');
                ip = regs.rcx !== 0 ? (labels[a] ?? ip + 1) : ip + 1;
                break;

            case 'call':
                if (a === 'printf' || a === '_printf') {
                    // x86-64 System V ABI: rdi = format string address, rsi, rdx, rcx, r8, r9 = args
                    const fmt = readCStringFromMemory(regs.rdi);
                    stdoutBuf += formatCPrintf(fmt, [regs.rsi, regs.rdx, regs.rcx, regs.r8, regs.r9]);
                    ip++;
                } else {
                    if (labels[a] === undefined) throw new Error(`Line ${ins.line}: Unknown procedure '${a}'`);
                    callStack.push(ip + 1);
                    ip = labels[a];
                }
                break;

            case 'ret':
                if (callStack.length === 0) {
                    ip = instructions.length;
                } else {
                    ip = callStack.pop();
                }
                break;

            case 'syscall':
                // Linux x86-64 syscall ABI: rax=1 (sys_write: rdi=fd, rsi=buf, rdx=len), rax=60 (sys_exit)
                if (regs.rax === 1) {
                    const addr = regs.rsi;
                    const len  = regs.rdx;
                    for (let k = 0; k < len && addr + k < memory.length; k++) {
                        stdoutBuf += String.fromCharCode(memory[addr + k]);
                    }
                    ip++;
                } else if (regs.rax === 60) {
                    ip = instructions.length;
                } else {
                    ip++;
                }
                break;

            case 'int':
                // Linux x86 32-bit interrupt 0x80: eax=4 (sys_write: ebx=fd, ecx=buf, edx=len), eax=1 (sys_exit)
                if (regs.rax === 4) {
                    const addr = regs.rcx;
                    const len  = regs.rdx;
                    for (let k = 0; k < len && addr + k < memory.length; k++) {
                        stdoutBuf += String.fromCharCode(memory[addr + k]);
                    }
                } else if (regs.rax === 1) {
                    ip = instructions.length;
                    break;
                }
                ip++;
                break;

            case 'print': {
                // Convenience instruction: `print rax` or `print msg`
                if (symbols[a] !== undefined && memory[symbols[a]] !== 0) {
                    stdoutBuf += readCStringFromMemory(symbols[a]) + '\n';
                } else {
                    stdoutBuf += `${a} = ${readOperand(a)}\n`;
                }
                ip++;
                break;
            }

            default:
                throw new Error(`Line ${ins.line}: Unsupported assembly instruction '${ins.op}'`);
        }
    }

    const outLines = stdoutBuf.length > 0
        ? stdoutBuf.replace(/\n$/, '').split('\n')
        : [];

    // If no stdout was emitted via syscall/printf/print, display the modified registers summary
    if (outLines.length === 0 && touchedRegs.size > 0) {
        const summary = Array.from(touchedRegs)
            .map((r) => `${r}=${regs[r]} (0x${(regs[r] >>> 0).toString(16)})`)
            .join('  ');
        outLines.push(`Registers: ${summary}`);
    }

    return { outLines, regs, flags, touchedRegs, instructions };
}

// Runs a full x86-64 / x86 assembly file string and returns `{ outLines, errLines }`.
async function runAsmFile(codeString) {
    try {
        const result = executeAsmProgram(codeString);
        return { outLines: result.outLines, errLines: [] };
    } catch (err) {
        return { outLines: [], errLines: [String(err.message || err)] };
    }
}

// Evaluates a C or Assembly buffer up to `cursorRow` when pressing `Ctrl+E` inside PseudoVimim.
async function evaluateVimTarget(allLines, cursorRow, language) {
    if (language === 'asm') {
        try {
            const res = executeAsmProgram(allLines.join('\n'), cursorRow);
            const currentLine = stripAsmComment(allLines[cursorRow] || '').trim();
            const insMatch = currentLine.match(/^([A-Za-z]+)\s+([^,]+)/);
            if (insMatch) {
                const firstOp = insMatch[2].trim();
                const reg = ASM_REGISTER_MAP[firstOp.replace(/^%/, '').toLowerCase()];
                if (reg) {
                    return {
                        targetRow: cursorRow,
                        text:      `${reg} = ${res.regs[reg]} (0x${(res.regs[reg] >>> 0).toString(16)})`,
                        isError:   false,
                    };
                }
            }
            const summary = res.outLines.join(' | ') || `rax = ${res.regs.rax}`;
            return { targetRow: cursorRow, text: summary, isError: false };
        } catch (err) {
            return { targetRow: cursorRow, text: String(err.message || err), isError: true };
        }
    }

    // Evaluate full C buffer first (matching Java/Odin runners), falling back to slice up to cursorRow
    try {
        const fullSource = allLines.join('\n');
        let result;
        try {
            const ast = parseCProgram(tokenizeC(preprocessCCode(fullSource)));
            result = executeCProgram(ast);
        } catch (fullErr) {
            const sliceSource = allLines.slice(0, cursorRow + 1).join('\n');
            try {
                const ast = parseCProgram(tokenizeC(preprocessCCode(sliceSource)));
                result = executeCProgram(ast);
            } catch {
                throw fullErr;
            }
        }

        const printed = result.outLines.join(' | ');
        if (printed) {
            return { targetRow: cursorRow, text: printed, isError: false };
        }
        if (result.lastExprVal !== undefined) {
            return { targetRow: cursorRow, text: String(result.lastExprVal), isError: false };
        }
        return { targetRow: cursorRow, text: 'ok', isError: false };
    } catch (err) {
        return { targetRow: cursorRow, text: String(err.message || err), isError: true };
    }
}

window.CasmRunner = {
    runCFile,
    runAsmFile,
    evaluateVimTarget,
};

})();
