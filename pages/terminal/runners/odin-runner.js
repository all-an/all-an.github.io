// odin-runner.js — In-browser Odin programming language interpreter for the terminal and PseudoVimim

(function () {

// Maximum number of AST steps evaluated per execution to prevent infinite loops
const MAX_EXECUTION_STEPS = 100000;

// Built-in Odin primitive types
const ODIN_PRIMITIVE_TYPES = new Set([
    'bool', 'b8', 'b16', 'b32', 'b64',
    'int', 'i8', 'i16', 'i32', 'i64', 'i128',
    'uint', 'u8', 'u16', 'u32', 'u64', 'u128', 'uintptr',
    'f16', 'f32', 'f64',
    'rune', 'string', 'cstring', 'rawptr', 'typeid', 'any', 'byte',
]);

// Strips single-line `//` and multi-line `/* ... */` comments while preserving line numbers.
function stripOdinComments(rawSource) {
    const withoutBlock = rawSource.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));

    return withoutBlock
        .split('\n')
        .map((line) => {
            let inStr = false;
            let quote = '';
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (inStr) {
                    if (quote !== '`' && ch === '\\') {
                        i++;
                        continue;
                    }
                    if (ch === quote) {
                        inStr = false;
                    }
                } else if (ch === '"' || ch === '\'' || ch === '`') {
                    inStr = true;
                    quote = ch;
                } else if (ch === '/' && line[i + 1] === '/') {
                    return line.slice(0, i);
                }
            }
            return line;
        })
        .join('\n');
}

// Tokenizes Odin source code into a flat stream of lexical tokens with 1-based line numbers.
function tokenizeOdin(source) {
    const tokens = [];
    let i    = 0;
    let line = 1;

    const multiCharOps = [
        '..=', '..<', '...',
        '::', ':=', '->',
        '==', '!=', '<=', '>=', '&&', '||',
        '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '~=', '..'
    ];

    while (i < source.length) {
        const ch = source[i];

        if (ch === '\n') {
            tokens.push({ type: 'NEWLINE', value: '\n', line });
            line++;
            i++;
            continue;
        }
        if (/\s/.test(ch)) {
            i++;
            continue;
        }

        // Skip Odin attributes `@(...)` or `@private` and directives `#partial`, `#bounds_check`
        if (ch === '@' || ch === '#') {
            i++;
            while (i < source.length && /\w/.test(source[i])) i++;
            if (ch === '@' && source[i] === '(') {
                let depth = 1;
                i++;
                while (i < source.length && depth > 0) {
                    if (source[i] === '(') depth++;
                    else if (source[i] === ')') depth--;
                    if (source[i] === '\n') line++;
                    i++;
                }
            }
            continue;
        }

        // Raw string literal `...`
        if (ch === '`') {
            let str = '';
            i++;
            while (i < source.length && source[i] !== '`') {
                if (source[i] === '\n') line++;
                str += source[i++];
            }
            if (source[i] === '`') i++;
            tokens.push({ type: 'STRING', value: str, line });
            continue;
        }

        // Double-quoted string literal "..."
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
                    else str += esc;
                    i += 2;
                } else {
                    if (source[i] === '\n') line++;
                    str += source[i++];
                }
            }
            if (source[i] === '"') i++;
            tokens.push({ type: 'STRING', value: str, line });
            continue;
        }

        // Rune literal 'a' (stored as a single-codepoint rune object / string)
        if (ch === '\'') {
            let runeStr = '';
            i++;
            if (source[i] === '\\' && i + 1 < source.length) {
                const esc = source[i + 1];
                if (esc === 'n') runeStr = '\n';
                else if (esc === 't') runeStr = '\t';
                else if (esc === '0') runeStr = '\0';
                else runeStr = esc;
                i += 2;
            } else if (i < source.length) {
                const cp = source.codePointAt(i);
                runeStr  = String.fromCodePoint(cp);
                i       += runeStr.length;
            }
            if (source[i] === '\'') i++;
            tokens.push({ type: 'RUNE', value: runeStr, line });
            continue;
        }

        // Numeric literal (hex `0x`, binary `0b`, octal `0o`, integer, or float; underscores allowed)
        if (/\d/.test(ch)) {
            let numStr = '';
            if (ch === '0' && (source[i + 1] === 'x' || source[i + 1] === 'X')) {
                i += 2;
                while (i < source.length && /[0-9a-fA-F_]/.test(source[i])) {
                    if (source[i] !== '_') numStr += source[i];
                    i++;
                }
                tokens.push({ type: 'NUMBER', value: parseInt(numStr || '0', 16), line });
                continue;
            }
            if (ch === '0' && (source[i + 1] === 'b' || source[i + 1] === 'B')) {
                i += 2;
                while (i < source.length && /[01_]/.test(source[i])) {
                    if (source[i] !== '_') numStr += source[i];
                    i++;
                }
                tokens.push({ type: 'NUMBER', value: parseInt(numStr || '0', 2), line });
                continue;
            }
            if (ch === '0' && (source[i + 1] === 'o' || source[i + 1] === 'O')) {
                i += 2;
                while (i < source.length && /[0-7_]/.test(source[i])) {
                    if (source[i] !== '_') numStr += source[i];
                    i++;
                }
                tokens.push({ type: 'NUMBER', value: parseInt(numStr || '0', 8), line });
                continue;
            }

            let isFloat = false;
            while (i < source.length) {
                if (source[i] === '_') {
                    i++;
                    continue;
                }
                // Stop before range operators `..=` or `..<` or `..`
                if (source[i] === '.' && source[i + 1] === '.') {
                    break;
                }
                if (/\d/.test(source[i])) {
                    numStr += source[i++];
                } else if (source[i] === '.' && !isFloat) {
                    isFloat = true;
                    numStr += source[i++];
                } else {
                    break;
                }
            }
            tokens.push({
                type:    'NUMBER',
                value:   isFloat ? parseFloat(numStr) : parseInt(numStr, 10),
                isFloat,
                line,
            });
            continue;
        }

        // Identifier or keyword (including polymorphic `$T`)
        if (/[A-Za-z_$]/.test(ch)) {
            let ident = '';
            while (i < source.length && /[\w$]/.test(source[i])) {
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

// Parses an Odin token stream into an AST of procedures, structs, enums, unions, constants, and top-level statements.
function parseOdinProgram(rawTokens) {
    // Filter out NEWLINE tokens but use them only via token line metadata
    const tokens = rawTokens.filter((t) => t.type !== 'NEWLINE');
    let pos = 0;

    const knownTypeNames = new Set(ODIN_PRIMITIVE_TYPES);

    // Pre-scan `Name :: struct`, `Name :: enum`, `Name :: union`, `Name :: bit_set`, `Name :: distinct`
    for (let k = 0; k < tokens.length - 2; k++) {
        if (tokens[k].type === 'IDENT' && tokens[k + 1].type === 'OP' && tokens[k + 1].value === '::') {
            const rhs = tokens[k + 2];
            if (rhs.type === 'IDENT' && ['struct', 'enum', 'union', 'bit_set', 'distinct'].includes(rhs.value)) {
                knownTypeNames.add(tokens[k].value);
            } else if (rhs.type === 'OP' && (rhs.value === '[' || rhs.value === '^')) {
                knownTypeNames.add(tokens[k].value);
            }
        }
    }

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

    function skipOptionalSemicolon() {
        while (matchOp(';')) { /* consume optional `;` */ }
    }

    // Checks if the current position starts an Odin type specifier (`int`, `[3]int`, `[dynamic]int`, `[]rune`, `map[string]int`, `^Node`, `bit_set[...]`).
    function isTypeStart(idx = pos) {
        const tok = tokens[idx];
        if (!tok) return false;
        if (tok.type === 'OP' && tok.value === '^') return true;
        if (tok.type === 'OP' && tok.value === '[') return true;
        if (tok.type === 'IDENT') {
            if (knownTypeNames.has(tok.value)) return true;
            if (['map', 'bit_set', 'distinct', 'proc'].includes(tok.value)) return true;
            if (tok.value.startsWith('$')) return true;
        }
        return false;
    }

    // Parses an Odin type specifier and returns a structured descriptor or string representation.
    function parseTypeSpecifier() {
        if (matchIdent('distinct')) {
            return parseTypeSpecifier();
        }
        if (matchOp('^')) {
            const inner = parseTypeSpecifier();
            return `^${inner}`;
        }
        if (matchOp('[')) {
            if (matchIdent('dynamic')) {
                expectOp(']');
                const elem = parseTypeSpecifier();
                return `[dynamic]${elem}`;
            }
            if (matchOp(']')) {
                const elem = parseTypeSpecifier();
                return `[]${elem}`;
            }
            if (matchOp('?')) {
                expectOp(']');
                const elem = parseTypeSpecifier();
                return `[?]${elem}`;
            }
            // Fixed size `[N]T`
            let count = 0;
            if (peek().type === 'NUMBER') {
                count = next().value;
            } else {
                while (peek().type !== 'EOF' && !(peek().type === 'OP' && peek().value === ']')) {
                    next();
                }
            }
            expectOp(']');
            const elem = parseTypeSpecifier();
            return `[${count}]${elem}`;
        }
        if (matchIdent('map')) {
            expectOp('[');
            const kType = parseTypeSpecifier();
            expectOp(']');
            const vType = parseTypeSpecifier();
            return `map[${kType}]${vType}`;
        }
        if (matchIdent('bit_set')) {
            expectOp('[');
            while (peek().type !== 'EOF' && !matchOp(']')) {
                next();
            }
            if (matchOp(';')) {
                parseTypeSpecifier();
            }
            return 'bit_set';
        }

        const tok = next();
        let name = tok.value;
        // Polymorphic `$T` or `$T/[dynamic]$E`
        if (matchOp('/')) {
            parseTypeSpecifier();
        }
        // Package qualified type `fmt.Stringer`
        if (matchOp('.')) {
            name += '.' + next().value;
        }
        // Generic struct instantiation `Box(int)`
        if (peek().type === 'OP' && peek().value === '(') {
            let depth = 1;
            next();
            while (peek().type !== 'EOF' && depth > 0) {
                const v = next().value;
                if (v === '(') depth++;
                else if (v === ')') depth--;
            }
        }
        return name;
    }

    // Parses a procedure parameter list `(a: int, b: int)` or `(a, b: int)` or `(using p: ^Player, $T: typeid)`.
    function parseProcParams() {
        expectOp('(');
        const params = [];
        while (!matchOp(')') && peek().type !== 'EOF') {
            matchIdent('using');
            const names = [];
            do {
                matchIdent('using');
                if (peek().type === 'OP' && peek().value === '$') next();
                const nameTok = next();
                names.push(nameTok.value.replace(/^\$/, ''));
            } while (matchOp(','));

            let pType = 'any';
            let defaultExpr = null;
            if (matchOp(':')) {
                if (peek().type === 'OP' && peek().value === '=') {
                    next();
                    defaultExpr = parseExpression();
                } else {
                    if (matchOp('..')) { /* variadic `..int` */ }
                    pType = parseTypeSpecifier();
                    if (matchOp('=')) {
                        defaultExpr = parseExpression();
                    }
                }
            } else if (matchOp(':=')) {
                defaultExpr = parseExpression();
            }
            for (const n of names) {
                params.push({ name: n, type: pType, defaultExpr });
            }
            matchOp(',');
        }
        return params;
    }

    // Parses optional procedure return signature `-> int` or `-> (res: int, ok: bool)` before `{`.
    function parseProcReturns() {
        const namedReturns = [];
        if (!matchOp('->')) {
            return namedReturns;
        }
        if (matchOp('(')) {
            while (!matchOp(')') && peek().type !== 'EOF') {
                // Check if `name: Type` or `name1, name2: Type` or just `Type`
                const saved = pos;
                const candidateNames = [];
                let isNamed = false;
                if (peek().type === 'IDENT' && !isTypeStart()) {
                    candidateNames.push(next().value);
                    while (matchOp(',') && peek().type === 'IDENT' && !isTypeStart()) {
                        candidateNames.push(next().value);
                    }
                    if (matchOp(':')) {
                        isNamed = true;
                        const rType = parseTypeSpecifier();
                        for (const cn of candidateNames) {
                            namedReturns.push({ name: cn, type: rType });
                        }
                    }
                }
                if (!isNamed) {
                    pos = saved;
                    parseTypeSpecifier();
                }
                matchOp(',');
            }
        } else {
            parseTypeSpecifier();
        }
        return namedReturns;
    }

    // Parses a block `{ ... }`.
    function parseBlock() {
        const tok = expectOp('{');
        const body = [];
        while (!matchOp('}') && peek().type !== 'EOF') {
            skipOptionalSemicolon();
            if (matchOp('}')) break;
            body.push(parseStatement());
            skipOptionalSemicolon();
        }
        return { kind: 'Block', body, line: tok.line };
    }

    // Checks if a `for` header or `if` header has an init statement before `;` on the same header line.
    function hasSemicolonBeforeBrace() {
        let depthParen = 0;
        let depthBrack = 0;
        const startLine = peek().line;
        for (let k = pos; k < tokens.length; k++) {
            const t = tokens[k];
            if (t.line !== startLine && depthParen === 0 && depthBrack === 0) return false;
            if (t.type === 'OP') {
                if (t.value === '(') depthParen++;
                else if (t.value === ')') depthParen--;
                else if (t.value === '[') depthBrack++;
                else if (t.value === ']') depthBrack--;
                else if (t.value === '{' && depthParen === 0 && depthBrack === 0) return false;
                else if (t.value === ';' && depthParen === 0 && depthBrack === 0) return true;
            }
        }
        return false;
    }

    // Checks if `in` appears at top level before `{` on the same header line (for `for x in items` or `switch v in u`).
    function hasInKeywordBeforeBrace() {
        let depthParen = 0;
        let depthBrack = 0;
        const startLine = peek().line;
        for (let k = pos; k < tokens.length; k++) {
            const t = tokens[k];
            if (t.line !== startLine && depthParen === 0 && depthBrack === 0) return false;
            if (t.type === 'OP') {
                if (t.value === '(') depthParen++;
                else if (t.value === ')') depthParen--;
                else if (t.value === '[') depthBrack++;
                else if (t.value === ']') depthBrack--;
                else if (t.value === '{' && depthParen === 0 && depthBrack === 0) return false;
            } else if (t.type === 'IDENT' && t.value === 'in' && depthParen === 0 && depthBrack === 0) {
                return true;
            }
        }
        return false;
    }

    // Parses an assignment, declaration (`a := 1`, `a, b := 1, 2`, `a: int = 1`, `a: [3]int`), or expression statement.
    function parseSimpleStmt() {
        const line = peek().line;

        // Check for multi-identifier or single-identifier declaration / assignment: `id1, id2 := ...` or `id1: Type = ...` or `id1, id2 = ...`
        const savedPos = pos;
        const firstLhs = parseExpression();
        const lhsExprs = [firstLhs];
        while (peek().type === 'OP' && peek().value === ',' && peek().line === firstLhs.line) {
            next();
            lhsExprs.push(parseExpression());
        }

        // `a := expr` or `a, b := expr1, expr2`
        if (matchOp(':=')) {
            const firstRhs = parseExpression();
            const rhsExprs = [firstRhs];
            while (peek().type === 'OP' && peek().value === ',' && peek().line === firstRhs.line) {
                next();
                rhsExprs.push(parseExpression());
            }
            const names = lhsExprs.map((e) => e.name || '_');
            return { kind: 'VarDecl', names, explicitType: null, rhsExprs, line };
        }

        // `a :: expr` (local constant, procedure, or type)
        if (matchOp('::')) {
            const name = lhsExprs[0].name;
            if (matchIdent('proc')) {
                const params       = parseProcParams();
                const namedReturns = parseProcReturns();
                const body         = parseBlock();
                return { kind: 'LocalProc', name, proc: { name, params, namedReturns, body, line }, line };
            }
            const valExpr = parseExpression();
            return { kind: 'VarDecl', names: [name], explicitType: null, rhsExprs: [valExpr], line };
        }

        // `a: Type` or `a: Type = expr`
        if (matchOp(':')) {
            const explicitType = parseTypeSpecifier();
            let rhsExprs = [];
            if (matchOp('=')) {
                const firstRhs = parseExpression();
                rhsExprs = [firstRhs];
                while (peek().type === 'OP' && peek().value === ',' && peek().line === firstRhs.line) {
                    next();
                    rhsExprs.push(parseExpression());
                }
            }
            const names = lhsExprs.map((e) => e.name || '_');
            return { kind: 'VarDecl', names, explicitType, rhsExprs, line };
        }

        // Assignment `a = 1`, `a, b = b, a`, `a += 1`, etc.
        const assignOps = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '~=', '<<=', '>>=']);
        if (peek().type === 'OP' && assignOps.has(peek().value)) {
            const op = next().value;
            const firstRhs = parseExpression();
            const rhsExprs = [firstRhs];
            while (peek().type === 'OP' && peek().value === ',' && peek().line === firstRhs.line) {
                next();
                rhsExprs.push(parseExpression());
            }
            return { kind: 'AssignStmt', op, lhsExprs, rhsExprs, line };
        }

        if (lhsExprs.length === 1) {
            return { kind: 'ExprStmt', expr: lhsExprs[0], line };
        }

        pos = savedPos;
        const expr = parseExpression();
        return { kind: 'ExprStmt', expr, line };
    }

    // Parses a single statement inside a block or top-level scope.
    function parseStatement() {
        const tok = peek();

        if (peek().type === 'OP' && peek().value === '{') {
            return parseBlock();
        }

        if (matchIdent('using')) {
            const expr = parseExpression();
            return { kind: 'Using', expr, line: tok.line };
        }

        if (matchIdent('defer')) {
            const stmt = parseStatement();
            return { kind: 'Defer', stmt, line: tok.line };
        }

        if (matchIdent('if') || matchIdent('when')) {
            let initStmt = null;
            let cond     = null;
            if (hasSemicolonBeforeBrace()) {
                initStmt = parseSimpleStmt();
                expectOp(';');
                cond = parseExpression();
            } else {
                cond = parseExpression();
            }
            let thenBranch;
            if (matchIdent('do')) {
                thenBranch = parseStatement();
            } else {
                thenBranch = parseBlock();
            }
            let elseBranch = null;
            if (matchIdent('else')) {
                elseBranch = parseStatement();
            }
            return { kind: 'If', initStmt, cond, thenBranch, elseBranch, line: tok.line };
        }

        if (matchIdent('for')) {
            // `for { ... }` infinite loop
            if (peek().type === 'OP' && peek().value === '{') {
                return { kind: 'ForCond', init: null, cond: null, post: null, body: parseBlock(), line: tok.line };
            }

            // `for item in iterable` or `for val, idx in iterable`
            if (hasInKeywordBeforeBrace()) {
                const vars = [];
                do {
                    if (peek().type === 'OP' && peek().value === '&') next();
                    vars.push(next().value);
                } while (matchOp(','));
                matchIdent('in');
                const iterable = parseExpression();
                const body = matchIdent('do') ? parseStatement() : parseBlock();
                return {
                    kind:     'ForIn',
                    valVar:   vars[0] || '_',
                    idxVar:   vars[1] || null,
                    iterable,
                    body,
                    line:     tok.line,
                };
            }

            // Classic C-style `for i := 0; i < n; i += 1 { ... }`
            if (hasSemicolonBeforeBrace()) {
                let init = null;
                if (!matchOp(';')) {
                    init = parseSimpleStmt();
                    expectOp(';');
                }
                let cond = null;
                if (!matchOp(';')) {
                    cond = parseExpression();
                    expectOp(';');
                }
                let post = null;
                if (!(peek().type === 'OP' && peek().value === '{') && !(peek().type === 'IDENT' && peek().value === 'do')) {
                    post = parseSimpleStmt();
                }
                const body = matchIdent('do') ? parseStatement() : parseBlock();
                return { kind: 'ForCond', init, cond, post, body, line: tok.line };
            }

            // Condition-only `for n < 32 { ... }`
            const cond = parseExpression();
            const body = matchIdent('do') ? parseStatement() : parseBlock();
            return { kind: 'ForCond', init: null, cond, post: null, body, line: tok.line };
        }

        if (matchIdent('switch')) {
            // Check for type switch `switch v in u { ... }`
            let switchVar = null;
            let expr      = null;
            if (hasInKeywordBeforeBrace()) {
                switchVar = next().value;
                matchIdent('in');
                expr = parseExpression();
            } else if (!(peek().type === 'OP' && peek().value === '{')) {
                expr = parseExpression();
            }
            expectOp('{');
            const cases = [];
            let defaultBody = null;

            while (!matchOp('}') && peek().type !== 'EOF') {
                if (matchIdent('case')) {
                    if (matchOp(':')) {
                        // `case:` is Odin's default case
                        const body = [];
                        while (peek().type !== 'EOF' &&
                               !(peek().type === 'IDENT' && peek().value === 'case') &&
                               !(peek().type === 'OP' && peek().value === '}')) {
                            body.push(parseStatement());
                            skipOptionalSemicolon();
                        }
                        defaultBody = body;
                    } else {
                        const values = [parseExpression()];
                        while (matchOp(',')) {
                            values.push(parseExpression());
                        }
                        expectOp(':');
                        const body = [];
                        while (peek().type !== 'EOF' &&
                               !(peek().type === 'IDENT' && peek().value === 'case') &&
                               !(peek().type === 'OP' && peek().value === '}')) {
                            body.push(parseStatement());
                            skipOptionalSemicolon();
                        }
                        cases.push({ values, body });
                    }
                } else {
                    next();
                }
            }
            return { kind: 'Switch', switchVar, expr, cases, defaultBody, line: tok.line };
        }

        if (matchIdent('return')) {
            const values = [];
            // If return is followed by `}`, `case`, or EOF, it's an empty return
            if (peek().type !== 'EOF' &&
                !(peek().type === 'OP' && (peek().value === '}' || peek().value === ';')) &&
                !(peek().type === 'IDENT' && peek().value === 'case') &&
                peek().line === tok.line) {
                values.push(parseExpression());
                while (matchOp(',')) {
                    values.push(parseExpression());
                }
            }
            return { kind: 'Return', values, line: tok.line };
        }

        if (matchIdent('break')) {
            return { kind: 'Break', line: tok.line };
        }

        if (matchIdent('continue')) {
            return { kind: 'Continue', line: tok.line };
        }

        if (matchIdent('fallthrough')) {
            return { kind: 'Fallthrough', line: tok.line };
        }

        return parseSimpleStmt();
    }

    // ── Expression precedence hierarchy ───────────────────────────────────────

    function parseExpression() {
        return parseOrElse();
    }

    function parseOrElse() {
        let left = parseTernary();
        if (matchIdent('or_else')) {
            const fallback = parseOrElse();
            left = { kind: 'OrElse', left, fallback, line: left.line };
        }
        if (matchIdent('or_return')) {
            left = { kind: 'OrReturn', expr: left, line: left.line };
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
        } else if (peek().type === 'IDENT' && peek().value === 'if' && peek().line === expr.line) {
            next();
            const cond = parseLogicalOr();
            matchIdent('else');
            const elseExpr = parseTernary();
            expr = { kind: 'Ternary', cond, thenExpr: expr, elseExpr, line: expr.line };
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
        let left = parseComparison();
        while (matchOp('&&')) {
            left = { kind: 'Binary', op: '&&', left, right: parseComparison(), line: left.line };
        }
        return left;
    }

    function parseComparison() {
        let left = parseRange();
        while (true) {
            if (peek().type === 'OP' && ['==', '!=', '<', '<=', '>', '>='].includes(peek().value)) {
                const op = next().value;
                left = { kind: 'Binary', op, left, right: parseRange(), line: left.line };
            } else if (matchIdent('in')) {
                left = { kind: 'Binary', op: 'in', left, right: parseRange(), line: left.line };
            } else if (matchIdent('not_in')) {
                left = { kind: 'Binary', op: 'not_in', left, right: parseRange(), line: left.line };
            } else {
                break;
            }
        }
        return left;
    }

    function parseRange() {
        let left = parseAdditive();
        if (peek().type === 'OP' && (peek().value === '..=' || peek().value === '..<' || peek().value === '..')) {
            const op = next().value;
            const right = parseAdditive();
            return { kind: 'Range', op, start: left, end: right, line: left.line };
        }
        return left;
    }

    function parseAdditive() {
        let left = parseMultiplicative();
        while (peek().type === 'OP' && ['+', '-', '|', '~'].includes(peek().value)) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseMultiplicative(), line: left.line };
        }
        return left;
    }

    function parseMultiplicative() {
        let left = parseUnary();
        while (peek().type === 'OP' && ['*', '/', '%', '%%', '&', '&~', '<<', '>>'].includes(peek().value)) {
            const op = next().value;
            left = { kind: 'Binary', op, left, right: parseUnary(), line: left.line };
        }
        return left;
    }

    function parseUnary() {
        const tok = peek();
        if (tok.type === 'OP' && ['+', '-', '!', '~', '&'].includes(tok.value)) {
            const op = next().value;
            return { kind: 'Unary', op, expr: parseUnary(), line: tok.line };
        }
        if (matchIdent('cast') || matchIdent('transmute')) {
            expectOp('(');
            const targetType = parseTypeSpecifier();
            expectOp(')');
            return { kind: 'Cast', targetType, expr: parseUnary(), line: tok.line };
        }
        if (matchIdent('auto_cast')) {
            return parseUnary();
        }
        return parsePostfix();
    }

    // Parses composite literal body `{ a, b }` or `{ x = 1, y = 2 }`.
    function parseCompositeBody(typeName, line) {
        expectOp('{');
        const items  = [];
        const fields = {};
        let isFieldInit = false;

        while (!matchOp('}') && peek().type !== 'EOF') {
            if (peek().type === 'IDENT' && peek(1).type === 'OP' && peek(1).value === '=') {
                isFieldInit = true;
                const fName = next().value;
                expectOp('=');
                fields[fName] = parseExpression();
            } else {
                const firstExpr = parseExpression();
                // Check for range key `0..=2 = val` or `key = val`
                if (matchOp('=')) {
                    isFieldInit = true;
                    fields[String(firstExpr.value ?? firstExpr.name ?? items.length)] = parseExpression();
                } else {
                    items.push(firstExpr);
                }
            }
            matchOp(',');
        }
        return { kind: 'CompositeLit', typeName, isFieldInit, items, fields, line };
    }

    function parsePostfix() {
        let expr = parsePrimary();
        while (true) {
            // Pointer dereference `p^`
            if (matchOp('^')) {
                expr = { kind: 'Deref', target: expr, line: expr.line };
                continue;
            }
            // Type assertion `u.(int)`
            if (peek().type === 'OP' && peek().value === '.' && peek(1).type === 'OP' && peek(1).value === '(') {
                next();
                next();
                const targetType = parseTypeSpecifier();
                expectOp(')');
                expr = { kind: 'TypeAssert', target: expr, targetType, line: expr.line };
                continue;
            }
            // Selector `a.b` or optional unwrap `a.?`
            if (matchOp('.')) {
                if (matchOp('?')) {
                    continue;
                }
                const prop = next().value;
                expr = { kind: 'Member', target: expr, property: prop, line: expr.line };
                continue;
            }
            // Indexing `a[i]` or slicing `a[lo:hi]` or `a[:]`
            if (matchOp('[')) {
                let low = null;
                if (!(peek().type === 'OP' && peek().value === ':')) {
                    low = parseExpression();
                }
                if (matchOp(':')) {
                    let high = null;
                    if (!(peek().type === 'OP' && peek().value === ']')) {
                        high = parseExpression();
                    }
                    expectOp(']');
                    expr = { kind: 'Slice', target: expr, low, high, line: expr.line };
                } else {
                    expectOp(']');
                    expr = { kind: 'Index', target: expr, index: low, line: expr.line };
                }
                continue;
            }
            // Procedure call `fn(a, b)`
            if (matchOp('(')) {
                const isMakeOrTypeCall = expr.kind === 'Var' && ['make', 'new', 'size_of', 'align_of', 'typeid_of', 'type_info_of'].includes(expr.name);
                const args = [];
                while (!matchOp(')') && peek().type !== 'EOF') {
                    // Named argument `x = 10` or type argument
                    if (peek().type === 'IDENT' && peek(1).type === 'OP' && peek(1).value === '=') {
                        next();
                        next();
                        args.push(parseExpression());
                    } else if ((isMakeOrTypeCall && args.length === 0 && isTypeStart()) ||
                               (isTypeStart() && (peek(1).value === ',' || peek(1).value === ')'))) {
                        const tName = parseTypeSpecifier();
                        args.push({ kind: 'TypeArg', typeName: tName, line: expr.line });
                    } else {
                        args.push(parseExpression());
                    }
                    matchOp(',');
                }
                expr = { kind: 'Call', callee: expr, args, line: expr.line };
                continue;
            }
            // Struct or enum composite literal `Vec2{3, 4}` (only when `expr` is a known type or capitalized struct name)
            if (expr.kind === 'Var' &&
                (knownTypeNames.has(expr.name) || /^[A-Z]/.test(expr.name)) &&
                peek().type === 'OP' && peek().value === '{') {
                // Guard against `if x == Foo { ... }` where `{` opens a block: only parse composite if not preceded by comparison or if inside parens/rhs
                expr = parseCompositeBody(expr.name, expr.line);
                continue;
            }
            break;
        }
        return expr;
    }

    function parsePrimary() {
        const tok = peek();

        // Implicit enum selector `.North`
        if (matchOp('.')) {
            const memberName = next().value;
            return { kind: 'ImplicitSelector', property: memberName, line: tok.line };
        }

        // Untyped composite literal `{ 1, 2, 3 }`
        if (peek().type === 'OP' && peek().value === '{') {
            return parseCompositeBody('', tok.line);
        }

        // Array/Slice/Dynamic/BitSet composite literal `[3]int{10, 20, 30}`, `[]int{1, 2}`, `[?]int{1, 2}`
        if (peek().type === 'OP' && peek().value === '[') {
            const typeName = parseTypeSpecifier();
            if (peek().type === 'OP' && peek().value === '{') {
                return parseCompositeBody(typeName, tok.line);
            }
            return { kind: 'TypeArg', typeName, line: tok.line };
        }

        if (matchIdent('bit_set')) {
            expectOp('[');
            while (peek().type !== 'EOF' && !matchOp(']')) next();
            if (peek().type === 'OP' && peek().value === '{') {
                return parseCompositeBody('bit_set', tok.line);
            }
            return { kind: 'TypeArg', typeName: 'bit_set', line: tok.line };
        }

        if (matchOp('(')) {
            const expr = parseExpression();
            expectOp(')');
            return expr;
        }

        if (tok.type === 'NUMBER') {
            next();
            return { kind: 'Literal', value: tok.value, isFloat: Boolean(tok.isFloat), line: tok.line };
        }

        if (tok.type === 'STRING') {
            next();
            return { kind: 'Literal', value: tok.value, line: tok.line };
        }

        if (tok.type === 'RUNE') {
            next();
            return { kind: 'RuneLiteral', value: tok.value, line: tok.line };
        }

        if (tok.type === 'IDENT') {
            next();
            if (tok.value === 'true') return { kind: 'Literal', value: true, line: tok.line };
            if (tok.value === 'false') return { kind: 'Literal', value: false, line: tok.line };
            if (tok.value === 'nil') return { kind: 'Literal', value: null, line: tok.line };
            if (tok.value === 'context') return { kind: 'Var', name: 'context', line: tok.line };
            return { kind: 'Var', name: tok.value, line: tok.line };
        }

        throw new Error(`Line ${tok.line}: Unexpected token '${tok.value || tok.type}'`);
    }

    // ── Top-level declarations (`package`, `import`, `Name :: proc/struct/enum/union/const`) ──

    const procs         = {};
    const structs       = {};
    const enums         = {};
    const constants     = {};
    const topStatements = [];

    while (peek().type !== 'EOF') {
        skipOptionalSemicolon();
        if (peek().type === 'EOF') break;

        if (matchIdent('package')) {
            next(); // package name
            continue;
        }

        if (matchIdent('import')) {
            // `import "core:fmt"` or `import fmt "core:fmt"`
            if (peek().type === 'IDENT') next();
            if (peek().type === 'STRING') next();
            continue;
        }

        // Top-level constant / procedure / type declaration `Name :: ...`
        if (peek().type === 'IDENT' && peek(1).type === 'OP' && peek(1).value === '::') {
            const nameTok = next();
            expectOp('::');
            const name = nameTok.value;

            if (matchIdent('proc')) {
                // Procedure group `proc{add_int, add_f64}`
                if (matchOp('{')) {
                    const members = [];
                    while (!matchOp('}') && peek().type !== 'EOF') {
                        members.push(next().value);
                        matchOp(',');
                    }
                    procs[name] = { name, isGroup: true, members, line: nameTok.line };
                    continue;
                }
                const params       = parseProcParams();
                const namedReturns = parseProcReturns();
                const body         = parseBlock();
                procs[name]        = { name, params, namedReturns, body, line: nameTok.line };
                continue;
            }

            if (matchIdent('struct')) {
                // Optional polymorphic parameters `struct($T: typeid)`
                if (peek().type === 'OP' && peek().value === '(') {
                    parseProcParams();
                }
                expectOp('{');
                const fields = [];
                while (!matchOp('}') && peek().type !== 'EOF') {
                    const usingField = matchIdent('using');
                    const fNames = [];
                    do {
                        fNames.push(next().value);
                    } while (matchOp(','));
                    expectOp(':');
                    const fType = parseTypeSpecifier();
                    for (const fn of fNames) {
                        fields.push({ name: fn, type: fType, using: usingField });
                    }
                    matchOp(',');
                    skipOptionalSemicolon();
                }
                structs[name] = { name, fields, line: nameTok.line };
                knownTypeNames.add(name);
                continue;
            }

            if (matchIdent('enum')) {
                // Optional backing integer type `enum u8 { ... }`
                if (peek().type === 'IDENT') next();
                expectOp('{');
                const members = {};
                let nextVal   = 0;
                while (!matchOp('}') && peek().type !== 'EOF') {
                    const mName = next().value;
                    if (matchOp('=')) {
                        const vExpr = parseExpression();
                        if (vExpr.kind === 'Literal' && typeof vExpr.value === 'number') {
                            nextVal = vExpr.value;
                        }
                    }
                    members[mName] = { __enum: name, name: mName, value: nextVal, toString() { return `.${mName}`; } };
                    nextVal++;
                    matchOp(',');
                    skipOptionalSemicolon();
                }
                enums[name] = { name, members, line: nameTok.line };
                knownTypeNames.add(name);
                continue;
            }

            if (matchIdent('union')) {
                expectOp('{');
                while (!matchOp('}') && peek().type !== 'EOF') {
                    parseTypeSpecifier();
                    matchOp(',');
                }
                knownTypeNames.add(name);
                continue;
            }

            if (matchIdent('bit_set')) {
                expectOp('[');
                while (!matchOp(']') && peek().type !== 'EOF') next();
                knownTypeNames.add(name);
                continue;
            }

            if (matchIdent('distinct')) {
                parseTypeSpecifier();
                knownTypeNames.add(name);
                continue;
            }

            // Compile-time constant `MAX :: 100`
            constants[name] = parseExpression();
            continue;
        }

        topStatements.push(parseStatement());
    }

    return { procs, structs, enums, constants, topStatements };
}

// ── Runtime representation and execution ──────────────────────────────────────

// Creates a rune wrapper so rune arrays (`[]rune`) format as characters or codepoints cleanly.
function makeRune(ch) {
    const str = typeof ch === 'number' ? String.fromCodePoint(ch) : String(ch || '\0');
    return { __rune: true, char: str, code: str.codePointAt(0) || 0 };
}

function isRune(val) {
    return Boolean(val && typeof val === 'object' && val.__rune);
}

function isFloatBox(v) {
    return Boolean(v && typeof v === 'object' && v.__float);
}

function toNum(v) {
    if (isFloatBox(v)) return v.val;
    if (isRune(v)) return v.code;
    if (v && typeof v === 'object' && v.__enum) return v.value;
    return v;
}

// Formats an Odin runtime value for `fmt.println`, `fmt.print`, and `fmt.tprintf`.
function formatOdinValue(val) {
    if (val === null || val === undefined) return 'nil';
    if (isFloatBox(val)) return String(val.val);
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (isRune(val)) return val.char;
    if (val && typeof val === 'object' && val.__ptr) {
        return formatOdinValue(val.get());
    }
    if (val && typeof val === 'object' && val.__enum) {
        return `.${val.name}`;
    }
    if (val && typeof val === 'object' && val.__bitset) {
        const items = Array.from(val.set).map(formatOdinValue);
        return `${val.typeName || 'bit_set'}{${items.join(', ')}}`;
    }
    if (Array.isArray(val)) {
        return `[${val.map(formatOdinValue).join(', ')}]`;
    }
    if (val instanceof Map) {
        const entries = [];
        for (const [k, v] of val.entries()) {
            entries.push(`${formatOdinValue(k)}=${formatOdinValue(v)}`);
        }
        return `map[${entries.join(', ')}]`;
    }
    if (typeof val === 'object' && val.__struct) {
        const parts = Object.entries(val)
            .filter(([k]) => !k.startsWith('__'))
            .map(([k, v]) => `${k} = ${formatOdinValue(v)}`);
        return `${val.__struct}{${parts.join(', ')}}`;
    }
    return String(val);
}

// Formats an Odin `fmt.printf` / `fmt.tprintf` format string (`%s`, `%d`, `%v`, `%f`, `%.2f`, `%x`, `%b`, `%r`, `%T`).
function formatOdinPrintf(fmtStr, args) {
    let argIdx = 0;
    return String(fmtStr).replace(/%(-?\d*(?:\.\d+)?)([svdfxXobrT%])/g, (full, spec, conv) => {
        if (conv === '%') return '%';
        const val = args[argIdx++];
        switch (conv) {
            case 's':
            case 'v':
                return formatOdinValue(val);
            case 'r':
                return isRune(val) ? val.char : String(val ?? '');
            case 'b':
                if (typeof val === 'boolean') return val ? 'true' : 'false';
                return (Math.trunc(Number(val) || 0) >>> 0).toString(2);
            case 'd': {
                const raw = isRune(val) ? val.code : (val && val.__enum ? val.value : val);
                return String(Math.trunc(Number(raw) || 0));
            }
            case 'x':
                return (Math.trunc(Number(val) || 0) >>> 0).toString(16);
            case 'X':
                return (Math.trunc(Number(val) || 0) >>> 0).toString(16).toUpperCase();
            case 'o':
                return (Math.trunc(Number(val) || 0) >>> 0).toString(8);
            case 'f': {
                const num = Number(val) || 0;
                const precMatch = spec.match(/\.(\d+)/);
                const digits = precMatch ? parseInt(precMatch[1], 10) : 6;
                return num.toFixed(digits);
            }
            case 'T':
                if (val && val.__struct) return val.__struct;
                if (isRune(val)) return 'rune';
                if (Array.isArray(val)) return '[]any';
                return typeof val;
            default:
                return formatOdinValue(val);
        }
    });
}

// Returns the zero-initialized default value for an Odin type specifier.
function defaultOdinValue(typeSpec, ast) {
    if (!typeSpec) return null;
    if (/^f\d+$/.test(typeSpec)) {
        return { __float: true, val: 0 };
    }
    if (typeSpec === 'int' || typeSpec === 'uint' || /^[iu]\d+$/.test(typeSpec) || typeSpec === 'byte' || typeSpec === 'uintptr') {
        return 0;
    }
    if (typeSpec === 'bool' || /^b\d+$/.test(typeSpec)) return false;
    if (typeSpec === 'string' || typeSpec === 'cstring') return '';
    if (typeSpec === 'rune') return makeRune('\0');
    if (typeSpec.startsWith('[dynamic]')) return [];
    if (typeSpec.startsWith('[]')) return [];
    const fixedMatch = typeSpec.match(/^\[(\d+)\](.+)$/);
    if (fixedMatch) {
        const count = parseInt(fixedMatch[1], 10);
        const elemT = fixedMatch[2];
        return Array.from({ length: count }, () => defaultOdinValue(elemT, ast));
    }
    if (typeSpec.startsWith('map[')) return new Map();
    if (typeSpec === 'bit_set') return { __bitset: true, set: new Set() };
    if (ast && ast.structs && ast.structs[typeSpec]) {
        return createStructInstance(ast.structs[typeSpec], {}, [], ast);
    }
    if (ast && ast.enums && ast.enums[typeSpec]) {
        const firstKey = Object.keys(ast.enums[typeSpec].members)[0];
        return firstKey ? ast.enums[typeSpec].members[firstKey] : 0;
    }
    return null;
}

// Instantiates an Odin struct with default zero fields and applies positional or named initializers.
function createStructInstance(structDef, namedFields, posItems, ast) {
    const inst = { __struct: structDef.name, __using: [] };
    structDef.fields.forEach((f, idx) => {
        if (f.using) inst.__using.push(f.name);
        if (Object.prototype.hasOwnProperty.call(namedFields, f.name)) {
            inst[f.name] = namedFields[f.name];
        } else if (idx < posItems.length) {
            inst[f.name] = posItems[idx];
        } else {
            inst[f.name] = defaultOdinValue(f.type, ast);
        }
    });
    return inst;
}

// Executes a parsed Odin AST and returns captured stdout lines and the last evaluated expression.
function executeOdinProgram(ast) {
    let steps       = 0;
    let stdoutBuf   = '';
    let lastExprVal = undefined;

    function tick(line) {
        if (++steps > MAX_EXECUTION_STEPS) {
            throw new Error(`Line ${line}: Execution exceeded ${MAX_EXECUTION_STEPS} steps (infinite loop guard)`);
        }
    }

    const globalScope = {
        context: {
            __struct:       'Context',
            user_index:     0,
            user_ptr:       null,
            allocator:      'default_allocator',
            temp_allocator: 'default_temp_allocator',
        },
    };
    const rootEnv = [globalScope];

    // Evaluate top-level constants
    for (const [cName, cExpr] of Object.entries(ast.constants)) {
        globalScope[cName] = evalExpr(cExpr, rootEnv);
    }

    function findScope(env, name) {
        for (let s = env.length - 1; s >= 0; s--) {
            if (Object.prototype.hasOwnProperty.call(env[s], name)) {
                return env[s];
            }
        }
        return null;
    }

    // Resolves an implicit enum selector `.North` against all declared enums.
    function resolveImplicitEnum(memberName) {
        for (const enumDef of Object.values(ast.enums)) {
            if (Object.prototype.hasOwnProperty.call(enumDef.members, memberName)) {
                return enumDef.members[memberName];
            }
        }
        return { __enum: 'Enum', name: memberName, value: memberName };
    }

    // Compares two Odin values for equality (handling enums, runes, and primitives).
    function odinEquals(a, b) {
        if (a && a.__enum && b && b.__enum) return a.name === b.name;
        if (isRune(a) && isRune(b)) return a.code === b.code;
        if (isRune(a) && typeof b === 'string') return a.char === b;
        if (typeof a === 'string' && isRune(b)) return a === b.char;
        return a === b;
    }

    function applyAssignOp(op, cur, rhs) {
        const isF  = isFloatBox(cur) || isFloatBox(rhs) || (typeof cur === 'number' && !Number.isInteger(cur)) || (typeof rhs === 'number' && !Number.isInteger(rhs));
        const lNum = toNum(cur);
        const rNum = toNum(rhs);
        const box  = (n) => (isF ? { __float: true, val: n } : n);
        switch (op) {
            case '=':   return rhs;
            case '+=':  return box(lNum + rNum);
            case '-=':  return box(lNum - rNum);
            case '*=':  return box(lNum * rNum);
            case '/=':  return isF ? box(lNum / rNum) : Math.trunc(lNum / rNum);
            case '%=':  return box(lNum % rNum);
            case '&=':  return lNum & rNum;
            case '|=':  return lNum | rNum;
            case '~=':  return lNum ^ rNum;
            case '<<=': return lNum << rNum;
            case '>>=': return lNum >> rNum;
            default:    return rhs;
        }
    }

    // Creates a first-class reference pointer (`&x`, `&arr[i]`, `&s.field`) supporting `.get()` and `.set(v)`.
    function makePointer(node, env) {
        if (node.kind === 'Var') {
            const scope = findScope(env, node.name) || env[env.length - 1];
            return {
                __ptr: true,
                get: () => scope[node.name],
                set: (v) => { scope[node.name] = v; },
            };
        }
        if (node.kind === 'Index') {
            const target = evalExpr(node.target, env);
            const idx    = Math.trunc(Number(evalExpr(node.index, env)) || 0);
            return {
                __ptr: true,
                get: () => target[idx],
                set: (v) => { target[idx] = v; },
            };
        }
        if (node.kind === 'Member') {
            const target = unwrapPtr(evalExpr(node.target, env));
            return {
                __ptr: true,
                get: () => getStructField(target, node.property),
                set: (v) => setStructField(target, node.property, v),
            };
        }
        const val = evalExpr(node, env);
        let box = val;
        return {
            __ptr: true,
            get: () => box,
            set: (v) => { box = v; },
        };
    }

    function unwrapPtr(val) {
        if (val && typeof val === 'object' && val.__ptr) {
            return val.get();
        }
        return val;
    }

    function getStructField(obj, prop) {
        if (!obj || typeof obj !== 'object') return undefined;
        if (Object.prototype.hasOwnProperty.call(obj, prop)) {
            return obj[prop];
        }
        // Check `using` embedded fields
        if (Array.isArray(obj.__using)) {
            for (const uField of obj.__using) {
                const sub = obj[uField];
                if (sub && typeof sub === 'object' && Object.prototype.hasOwnProperty.call(sub, prop)) {
                    return sub[prop];
                }
            }
        }
        return undefined;
    }

    function setStructField(obj, prop, val) {
        if (!obj || typeof obj !== 'object') return;
        if (Object.prototype.hasOwnProperty.call(obj, prop)) {
            obj[prop] = val;
            return;
        }
        if (Array.isArray(obj.__using)) {
            for (const uField of obj.__using) {
                const sub = obj[uField];
                if (sub && typeof sub === 'object' && Object.prototype.hasOwnProperty.call(sub, prop)) {
                    sub[prop] = val;
                    return;
                }
            }
        }
        obj[prop] = val;
    }

    // Assigns a value into an L-value AST node (`Var`, `Deref`, `Index`, `Member`).
    function assignLValue(lhsNode, rhsVal, op, env) {
        if (lhsNode.kind === 'Var') {
            if (lhsNode.name === '_') return;
            const scope = findScope(env, lhsNode.name);
            if (!scope) {
                throw new Error(`Line ${lhsNode.line}: Undeclared identifier '${lhsNode.name}'`);
            }
            scope[lhsNode.name] = applyAssignOp(op, scope[lhsNode.name], rhsVal);
            return;
        }
        if (lhsNode.kind === 'Deref') {
            const ptr = evalExpr(lhsNode.target, env);
            if (!ptr || !ptr.__ptr) {
                throw new Error(`Line ${lhsNode.line}: Cannot dereference non-pointer`);
            }
            ptr.set(applyAssignOp(op, ptr.get(), rhsVal));
            return;
        }
        if (lhsNode.kind === 'Index') {
            const target = unwrapPtr(evalExpr(lhsNode.target, env));
            const idx    = evalExpr(lhsNode.index, env);
            if (target instanceof Map) {
                const cur = target.get(idx) ?? 0;
                target.set(idx, applyAssignOp(op, cur, rhsVal));
                return;
            }
            if (Array.isArray(target)) {
                const i = Math.trunc(Number(idx) || 0);
                target[i] = applyAssignOp(op, target[i], rhsVal);
                return;
            }
            throw new Error(`Line ${lhsNode.line}: Cannot index non-array/map`);
        }
        if (lhsNode.kind === 'Member') {
            const target = unwrapPtr(evalExpr(lhsNode.target, env));
            const cur    = getStructField(target, lhsNode.property);
            setStructField(target, lhsNode.property, applyAssignOp(op, cur, rhsVal));
            return;
        }
        throw new Error(`Line ${lhsNode.line}: Invalid assignment target`);
    }

    function evalExpr(node, env) {
        if (!node) return null;
        tick(node.line);

        switch (node.kind) {
            case 'Literal':
                if (node.isFloat) return { __float: true, val: node.value };
                return node.value;

            case 'RuneLiteral':
                return makeRune(node.value);

            case 'TypeArg':
                return { __typeArg: node.typeName };

            case 'ImplicitSelector':
                return resolveImplicitEnum(node.property);

            case 'CompositeLit': {
                const tName = node.typeName;
                if (tName === 'bit_set' || (ast.constants[tName] === undefined && !ast.structs[tName] && !tName.startsWith('['))) {
                    if (tName === 'bit_set' || (node.items.length > 0 && node.items[0].kind === 'ImplicitSelector')) {
                        const set = new Set();
                        for (const item of node.items) {
                            const v = evalExpr(item, env);
                            set.add(v && v.__enum ? `.${v.name}` : v);
                        }
                        return { __bitset: true, typeName: tName, set };
                    }
                }
                if (ast.structs[tName]) {
                    const named = {};
                    for (const [k, vNode] of Object.entries(node.fields)) {
                        named[k] = evalExpr(vNode, env);
                    }
                    const posItems = node.items.map((it) => evalExpr(it, env));
                    return createStructInstance(ast.structs[tName], named, posItems, ast);
                }
                // Array / slice literal
                return node.items.map((it) => evalExpr(it, env));
            }

            case 'Range': {
                const s = Math.trunc(Number(evalExpr(node.start, env)) || 0);
                const e = Math.trunc(Number(evalExpr(node.end, env)) || 0);
                const inclusive = node.op !== '..<';
                const arr = [];
                const limit = inclusive ? e : e - 1;
                for (let k = s; k <= limit; k++) {
                    arr.push(k);
                }
                return arr;
            }

            case 'Var': {
                const Packages = new Set(['fmt', 'strings', 'slice', 'math', 'linalg', 'strconv', 'utf8', 'mem', 'os', 'time', 'sort']);
                if (Packages.has(node.name)) {
                    return { __package: node.name };
                }
                if (ast.enums[node.name]) {
                    return { __enumType: node.name, members: ast.enums[node.name].members };
                }
                if (ast.structs[node.name]) {
                    return { __typeArg: node.name };
                }
                if (ODIN_PRIMITIVE_TYPES.has(node.name)) {
                    return { __typeArg: node.name };
                }
                if (ast.procs[node.name]) {
                    return { __proc: ast.procs[node.name] };
                }
                const scope = findScope(env, node.name);
                if (scope) return scope[node.name];
                throw new Error(`Line ${node.line}: Undeclared identifier '${node.name}'`);
            }

            case 'Deref': {
                const ptr = evalExpr(node.target, env);
                if (ptr && ptr.__ptr) return ptr.get();
                return ptr;
            }

            case 'TypeAssert': {
                return evalExpr(node.target, env);
            }

            case 'Member': {
                const rawTarget = evalExpr(node.target, env);
                const target    = unwrapPtr(rawTarget);

                if (target && target.__package) {
                    return { __pkgProc: `${target.__package}.${node.property}` };
                }
                if (target && target.__enumType) {
                    return target.members[node.property];
                }
                // Swizzling on numeric arrays (`v.x`, `v.y`, `v.z`, `v.w`, `v.yx`, `v.rgb`)
                if (Array.isArray(target)) {
                    const swizzleMap = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };
                    const chars = node.property.split('');
                    if (chars.length >= 1 && chars.every((c) => Object.prototype.hasOwnProperty.call(swizzleMap, c))) {
                        if (chars.length === 1) return target[swizzleMap[chars[0]]];
                        return chars.map((c) => target[swizzleMap[c]]);
                    }
                }
                if (target && typeof target === 'object') {
                    const val = getStructField(target, node.property);
                    if (val !== undefined) return val;
                }
                throw new Error(`Line ${node.line}: Unknown field '${node.property}'`);
            }

            case 'Index': {
                const target = unwrapPtr(evalExpr(node.target, env));
                const idx    = evalExpr(node.index, env);

                if (target instanceof Map) {
                    // In Odin, `val, ok := m[k]` is supported as well as `v := m[k]`
                    const has = target.has(idx);
                    const val = has ? target.get(idx) : 0;
                    return { __multi: [val, has], primary: val };
                }
                if (typeof target === 'string') {
                    const i = Math.trunc(Number(idx) || 0);
                    return target.charCodeAt(i) || 0;
                }
                if (Array.isArray(target)) {
                    const i = Math.trunc(Number(idx) || 0);
                    if (i < 0 || i >= target.length) {
                        throw new Error(`Line ${node.line}: Index ${i} is out of bounds for length ${target.length}`);
                    }
                    return target[i];
                }
                throw new Error(`Line ${node.line}: Cannot index value`);
            }

            case 'Slice': {
                const target = unwrapPtr(evalExpr(node.target, env));
                const len    = typeof target === 'string' || Array.isArray(target) ? target.length : 0;
                const lo     = node.low ? Math.trunc(Number(evalExpr(node.low, env)) || 0) : 0;
                const hi     = node.high ? Math.trunc(Number(evalExpr(node.high, env)) || 0) : len;
                if (typeof target === 'string') {
                    return target.slice(lo, hi);
                }
                if (Array.isArray(target)) {
                    // Return a shared view or sub-array
                    return target.slice(lo, hi);
                }
                throw new Error(`Line ${node.line}: Cannot slice value`);
            }

            case 'Cast': {
                const val = unwrapValue(evalExpr(node.expr, env));
                const t   = node.targetType;
                if (t === 'string') {
                    if (Array.isArray(val)) {
                        return val.map((item) => {
                            if (isRune(item)) return item.char;
                            if (typeof item === 'number') return String.fromCodePoint(item);
                            return String(item);
                        }).join('');
                    }
                    if (isRune(val)) return val.char;
                    return String(val ?? '');
                }
                if (t === '[]u8' || t === '[]byte') {
                    if (typeof val === 'string') {
                        return Array.from(val).map((ch) => ch.charCodeAt(0));
                    }
                }
                if (t === '[]rune') {
                    if (typeof val === 'string') {
                        return Array.from(val).map((ch) => makeRune(ch));
                    }
                }
                if (t === 'int' || t === 'uint' || /^[iu]\d+$/.test(t) || t === 'byte') {
                    if (isFloatBox(val)) return Math.trunc(val.val);
                    if (isRune(val)) return val.code;
                    if (val && typeof val === 'object' && val.__enum) return val.value;
                    if (typeof val === 'string' && val.length === 1) return val.codePointAt(0);
                    return Math.trunc(Number(val) || 0);
                }
                if (/^f\d+$/.test(t)) {
                    return { __float: true, val: Number(toNum(val)) || 0 };
                }
                if (t === 'rune') {
                    return makeRune(val);
                }
                return val;
            }

            case 'Unary': {
                if (node.op === '&') {
                    return makePointer(node.expr, env);
                }
                const val = unwrapValue(evalExpr(node.expr, env));
                if (node.op === '-') {
                    if (Array.isArray(val)) return val.map((x) => -x);
                    return -val;
                }
                if (node.op === '+') return +val;
                if (node.op === '!') return !val;
                if (node.op === '~') return ~val;
                return val;
            }

            case 'Binary': {
                if (node.op === '&&') return Boolean(unwrapValue(evalExpr(node.left, env))) && Boolean(unwrapValue(evalExpr(node.right, env)));
                if (node.op === '||') return Boolean(unwrapValue(evalExpr(node.left, env))) || Boolean(unwrapValue(evalExpr(node.right, env)));

                const l = unwrapValue(evalExpr(node.left, env));
                const r = unwrapValue(evalExpr(node.right, env));

                // `in` / `not_in` on bit_set or map
                if (node.op === 'in' || node.op === 'not_in') {
                    let found = false;
                    if (r && r.__bitset) {
                        const key = l && l.__enum ? `.${l.name}` : l;
                        found = r.set.has(key);
                    } else if (r instanceof Map) {
                        found = r.has(l);
                    } else if (Array.isArray(r)) {
                        found = r.some((item) => odinEquals(item, l));
                    }
                    return node.op === 'in' ? found : !found;
                }

                // Array vector arithmetic (`a + b`, `a * b`)
                if (Array.isArray(l) && Array.isArray(r) && ['+', '-', '*', '/'].includes(node.op)) {
                    return l.map((lv, idx) => {
                        const rv = r[idx] ?? 0;
                        if (node.op === '+') return lv + rv;
                        if (node.op === '-') return lv - rv;
                        if (node.op === '*') return lv * rv;
                        return Number.isInteger(lv) && Number.isInteger(rv) ? Math.trunc(lv / rv) : lv / rv;
                    });
                }

                // Bit-set union `+` /`|`, difference `-`, intersection `&`
                if (l && l.__bitset && r && r.__bitset) {
                    const nextSet = new Set(l.set);
                    if (node.op === '+' || node.op === '|') {
                        for (const item of r.set) nextSet.add(item);
                    } else if (node.op === '-') {
                        for (const item of r.set) nextSet.delete(item);
                    } else if (node.op === '&') {
                        for (const item of nextSet) {
                            if (!r.set.has(item)) nextSet.delete(item);
                        }
                    }
                    return { __bitset: true, typeName: l.typeName, set: nextSet };
                }

                const isF  = isFloatBox(l) || isFloatBox(r) || (typeof l === 'number' && !Number.isInteger(l)) || (typeof r === 'number' && !Number.isInteger(r));
                const lVal = toNum(l);
                const rVal = toNum(r);
                const box  = (n) => (isF ? { __float: true, val: n } : n);

                switch (node.op) {
                    case '+':  return box(lVal + rVal);
                    case '-':  return box(lVal - rVal);
                    case '*':  return box(lVal * rVal);
                    case '/':
                        if (rVal === 0) throw new Error(`Line ${node.line}: Division by zero`);
                        return isF ? box(lVal / rVal) : Math.trunc(lVal / rVal);
                    case '%':  return box(lVal % rVal);
                    case '%%': return box(((lVal % rVal) + rVal) % rVal);
                    case '==': return isF ? lVal === rVal : odinEquals(l, r);
                    case '!=': return isF ? lVal !== rVal : !odinEquals(l, r);
                    case '<':  return lVal < rVal;
                    case '<=': return lVal <= rVal;
                    case '>':  return lVal > rVal;
                    case '>=': return lVal >= rVal;
                    case '&':  return lVal & rVal;
                    case '|':  return lVal | rVal;
                    case '~':  return lVal ^ rVal;
                    case '&~': return lVal & (~rVal);
                    case '<<': return lVal << rVal;
                    case '>>': return lVal >> rVal;
                }
                return 0;
            }

            case 'Ternary':
                return unwrapValue(evalExpr(node.cond, env))
                    ? unwrapValue(evalExpr(node.thenExpr, env))
                    : unwrapValue(evalExpr(node.elseExpr, env));

            case 'OrElse': {
                const raw = evalExpr(node.left, env);
                if (raw && raw.__multi) {
                    const [val, ok] = raw.__multi;
                    return ok ? val : unwrapValue(evalExpr(node.fallback, env));
                }
                return raw !== null && raw !== undefined && raw !== false
                    ? raw
                    : unwrapValue(evalExpr(node.fallback, env));
            }

            case 'OrReturn': {
                const raw = evalExpr(node.expr, env);
                if (raw && raw.__multi) {
                    const vals = raw.__multi;
                    const ok   = vals[vals.length - 1];
                    if (!ok) {
                        throw { __orReturn: true, value: ok };
                    }
                    return vals.length === 2 ? vals[0] : { __multi: vals.slice(0, -1), primary: vals[0] };
                }
                return raw;
            }

            case 'Call':
                return invokeCall(node, env);
        }

        return null;
    }

    function unwrapValue(v) {
        if (v && typeof v === 'object' && v.__multi) {
            return v.primary;
        }
        return v;
    }

    // Invokes built-in Odin procedures, core package procedures (`fmt.*`, `strings.*`, `slice.*`, `math.*`, `utf8.*`, `strconv.*`), or user procedures.
    function invokeCall(node, env) {
        // Handle built-in type casts like `string(runes)`, `int(x)`, `f64(x)`, `rune(65)`
        if (node.callee.kind === 'Var' && ODIN_PRIMITIVE_TYPES.has(node.callee.name)) {
            return evalExpr({ kind: 'Cast', targetType: node.callee.name, expr: node.args[0], line: node.line }, env);
        }

        // Built-in `append(&dyn, items...)`
        if (node.callee.kind === 'Var' && node.callee.name === 'append') {
            const firstArg = node.args[0];
            const target = firstArg.kind === 'Unary' && firstArg.op === '&'
                ? unwrapPtr(makePointer(firstArg.expr, env))
                : unwrapPtr(evalExpr(firstArg, env));
            if (!Array.isArray(target)) {
                throw new Error(`Line ${node.line}: append expects a dynamic array`);
            }
            for (let i = 1; i < node.args.length; i++) {
                target.push(unwrapValue(evalExpr(node.args[i], env)));
            }
            return target.length;
        }

        // Built-in `pop(&dyn)`
        if (node.callee.kind === 'Var' && node.callee.name === 'pop') {
            const firstArg = node.args[0];
            const target = firstArg.kind === 'Unary' && firstArg.op === '&'
                ? unwrapPtr(makePointer(firstArg.expr, env))
                : unwrapPtr(evalExpr(firstArg, env));
            if (Array.isArray(target)) return target.pop();
            return null;
        }

        // Built-in `clear(&dyn)`
        if (node.callee.kind === 'Var' && node.callee.name === 'clear') {
            const firstArg = node.args[0];
            const target = firstArg.kind === 'Unary' && firstArg.op === '&'
                ? unwrapPtr(makePointer(firstArg.expr, env))
                : unwrapPtr(evalExpr(firstArg, env));
            if (Array.isArray(target)) target.length = 0;
            else if (target instanceof Map) target.clear();
            return null;
        }

        const calleeVal = node.callee.kind === 'Var' && !findScope(env, node.callee.name) && !ast.procs[node.callee.name]
            ? { __builtin: node.callee.name }
            : evalExpr(node.callee, env);

        const args = node.args.map((a) => unwrapValue(evalExpr(a, env)));

        // Built-in Odin procedures (`len`, `cap`, `make`, `delete`, `new`, `free`, `min`, `max`, `abs`, `clamp`, `size_of`, `type_of`, `println`, `print`)
        const builtinName = (calleeVal && calleeVal.__builtin) || (node.callee.kind === 'Var' ? node.callee.name : '');
        if (builtinName) {
            if (builtinName === 'len') {
                const v = unwrapPtr(args[0]);
                if (typeof v === 'string' || Array.isArray(v)) return v.length;
                if (v instanceof Map) return v.size;
                return 0;
            }
            if (builtinName === 'cap') {
                const v = unwrapPtr(args[0]);
                if (Array.isArray(v)) return v.length;
                return 0;
            }
            if (builtinName === 'make') {
                const tArg = args[0] && args[0].__typeArg ? args[0].__typeArg : '';
                if (tArg.startsWith('map[')) return new Map();
                const len = Math.max(0, Math.trunc(Number(args[1]) || 0));
                const elemType = tArg.replace(/^\[(?:dynamic)?\]/, '');
                return Array.from({ length: len }, () => defaultOdinValue(elemType, ast));
            }
            if (builtinName === 'new') {
                const tArg = args[0] && args[0].__typeArg ? args[0].__typeArg : '';
                let box = defaultOdinValue(tArg, ast);
                return { __ptr: true, get: () => box, set: (v) => { box = v; } };
            }
            if (builtinName === 'delete' || builtinName === 'free' || builtinName === 'free_all' || builtinName === 'reserve' || builtinName === 'resize') {
                return null;
            }
            if (builtinName === 'min') return Math.min(...args.map(Number));
            if (builtinName === 'max') return Math.max(...args.map(Number));
            if (builtinName === 'abs') return Math.abs(Number(args[0]) || 0);
            if (builtinName === 'clamp') {
                const [v, lo, hi] = args.map(Number);
                return Math.min(Math.max(v, lo), hi);
            }
            if (builtinName === 'size_of') return 8;
            if (builtinName === 'println') {
                stdoutBuf += args.map(formatOdinValue).join(' ') + '\n';
                return null;
            }
            if (builtinName === 'print') {
                stdoutBuf += args.map(formatOdinValue).join(' ');
                return null;
            }
        }

        // Core library package calls (`fmt.*`, `strings.*`, `slice.*`, `math.*`, `utf8.*`, `strconv.*`)
        if (calleeVal && calleeVal.__pkgProc) {
            const p = calleeVal.__pkgProc;

            // core:fmt
            if (p === 'fmt.println') {
                stdoutBuf += args.map(formatOdinValue).join(' ') + '\n';
                return null;
            }
            if (p === 'fmt.print') {
                stdoutBuf += args.map(formatOdinValue).join('');
                return null;
            }
            if (p === 'fmt.printf' || p === 'fmt.printfln') {
                stdoutBuf += formatOdinPrintf(args[0] ?? '', args.slice(1)) + (p === 'fmt.printfln' ? '\n' : '');
                return null;
            }
            if (p === 'fmt.tprintf' || p === 'fmt.aprintf') {
                return formatOdinPrintf(args[0] ?? '', args.slice(1));
            }
            if (p === 'fmt.tprint' || p === 'fmt.aprint') {
                return args.map(formatOdinValue).join('');
            }
            if (p === 'fmt.tprintln' || p === 'fmt.aprintln') {
                return args.map(formatOdinValue).join(' ');
            }

            // core:strings
            if (p === 'strings.to_upper') return String(args[0] ?? '').toUpperCase();
            if (p === 'strings.to_lower') return String(args[0] ?? '').toLowerCase();
            if (p === 'strings.trim_space') return String(args[0] ?? '').trim();
            if (p === 'strings.trim') return String(args[0] ?? '').trim();
            if (p === 'strings.contains') return String(args[0] ?? '').includes(String(args[1] ?? ''));
            if (p === 'strings.has_prefix') return String(args[0] ?? '').startsWith(String(args[1] ?? ''));
            if (p === 'strings.has_suffix') return String(args[0] ?? '').endsWith(String(args[1] ?? ''));
            if (p === 'strings.split') return String(args[0] ?? '').split(String(args[1] ?? ''));
            if (p === 'strings.join') return (Array.isArray(args[0]) ? args[0] : []).map(formatOdinValue).join(String(args[1] ?? ''));
            if (p === 'strings.repeat') return String(args[0] ?? '').repeat(Math.max(0, Number(args[1]) || 0));
            if (p === 'strings.replace_all') return String(args[0] ?? '').split(String(args[1] ?? '')).join(String(args[2] ?? ''));
            if (p === 'strings.reverse') return Array.from(String(args[0] ?? '')).reverse().join('');
            if (p === 'strings.clone') return String(args[0] ?? '');
            if (p === 'strings.builder_make') return { __builder: true, buf: '' };
            if (p === 'strings.write_string') {
                const b = unwrapPtr(args[0]);
                if (b && b.__builder) b.buf += String(args[1] ?? '');
                return null;
            }
            if (p === 'strings.write_rune') {
                const b = unwrapPtr(args[0]);
                if (b && b.__builder) b.buf += isRune(args[1]) ? args[1].char : String(args[1] ?? '');
                return null;
            }
            if (p === 'strings.write_int') {
                const b = unwrapPtr(args[0]);
                if (b && b.__builder) b.buf += String(args[1] ?? 0);
                return null;
            }
            if (p === 'strings.to_string') {
                const b = unwrapPtr(args[0]);
                return b && b.__builder ? b.buf : '';
            }

            // core:utf8
            if (p === 'utf8.string_to_runes') {
                return Array.from(String(args[0] ?? '')).map((ch) => makeRune(ch));
            }
            if (p === 'utf8.runes_to_string') {
                const arr = Array.isArray(args[0]) ? args[0] : [];
                return arr.map((r) => (isRune(r) ? r.char : String(r))).join('');
            }
            if (p === 'utf8.rune_count_in_string' || p === 'utf8.rune_count') {
                return Array.from(String(args[0] ?? '')).length;
            }

            // core:slice
            if (p === 'slice.sort') {
                if (Array.isArray(args[0])) {
                    args[0].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
                }
                return null;
            }
            if (p === 'slice.reverse') {
                if (Array.isArray(args[0])) {
                    args[0].reverse();
                }
                return null;
            }
            if (p === 'slice.fill') {
                if (Array.isArray(args[0])) {
                    args[0].fill(args[1]);
                }
                return null;
            }
            if (p === 'slice.contains') {
                return Array.isArray(args[0]) ? args[0].includes(args[1]) : false;
            }

            // core:math & core:math/linalg
            if (p === 'math.sqrt' || p === 'linalg.sqrt') return Math.sqrt(Number(args[0]) || 0);
            if (p === 'math.pow') return Math.pow(Number(args[0]) || 0, Number(args[1]) || 0);
            if (p === 'math.abs') return Math.abs(Number(args[0]) || 0);
            if (p === 'math.floor') return Math.floor(Number(args[0]) || 0);
            if (p === 'math.ceil') return Math.ceil(Number(args[0]) || 0);
            if (p === 'math.round') return Math.round(Number(args[0]) || 0);
            if (p === 'math.sin') return Math.sin(Number(args[0]) || 0);
            if (p === 'math.cos') return Math.cos(Number(args[0]) || 0);
            if (p === 'math.max') return Math.max(Number(args[0]) || 0, Number(args[1]) || 0);
            if (p === 'math.min') return Math.min(Number(args[0]) || 0, Number(args[1]) || 0);
            if (p === 'math.gcd') {
                let a = Math.abs(Math.trunc(Number(args[0]) || 0));
                let b = Math.abs(Math.trunc(Number(args[1]) || 0));
                while (b !== 0) { const t = b; b = a % b; a = t; }
                return a;
            }
            if (p === 'math.lcm') {
                let a = Math.abs(Math.trunc(Number(args[0]) || 0));
                let b = Math.abs(Math.trunc(Number(args[1]) || 0));
                if (a === 0 || b === 0) return 0;
                let g = a, r = b;
                while (r !== 0) { const t = r; r = g % r; g = t; }
                return Math.trunc((a / g) * b);
            }
            if (p === 'linalg.dot') {
                const a = Array.isArray(args[0]) ? args[0] : [];
                const b = Array.isArray(args[1]) ? args[1] : [];
                return a.reduce((sum, v, i) => sum + v * (b[i] ?? 0), 0);
            }
            if (p === 'linalg.length') {
                const a = Array.isArray(args[0]) ? args[0] : [];
                return Math.sqrt(a.reduce((sum, v) => sum + v * v, 0));
            }
            if (p === 'linalg.cross') {
                const a = Array.isArray(args[0]) ? args[0] : [0, 0, 0];
                const b = Array.isArray(args[1]) ? args[1] : [0, 0, 0];
                return [
                    a[1] * b[2] - a[2] * b[1],
                    a[2] * b[0] - a[0] * b[2],
                    a[0] * b[1] - a[1] * b[0],
                ];
            }

            // core:mem
            if (p === 'mem.arena_init') {
                const arena = unwrapPtr(args[0]);
                const buf   = unwrapPtr(args[1]);
                if (arena && typeof arena === 'object') {
                    arena.buf    = Array.isArray(buf) ? buf : [];
                    arena.offset = 0;
                }
                return null;
            }
            if (p === 'mem.arena_allocator') {
                return { __allocator: 'arena', arena: unwrapPtr(args[0]) };
            }
            if (p === 'mem.tracking_allocator_init') {
                return null;
            }
            if (p === 'mem.tracking_allocator') {
                return { __allocator: 'tracking' };
            }

            // core:strconv
            if (p === 'strconv.atoi' || p === 'strconv.parse_int') {
                const n = parseInt(String(args[0] ?? '0'), 10);
                return { __multi: [Number.isNaN(n) ? 0 : n, !Number.isNaN(n)], primary: Number.isNaN(n) ? 0 : n };
            }
        }

        // User-defined procedure or procedure group
        let procDef = calleeVal && calleeVal.__proc ? calleeVal.__proc : null;
        if (!procDef && node.callee.kind === 'Var' && ast.procs[node.callee.name]) {
            procDef = ast.procs[node.callee.name];
        }
        if (!procDef) {
            throw new Error(`Line ${node.line}: Unknown procedure '${node.callee.name || ''}'`);
        }

        // Resolve overloaded procedure group `proc{add_int, add_str}` based on argument types
        if (procDef.isGroup) {
            let chosen = ast.procs[procDef.members[0]];
            for (const mName of procDef.members) {
                const candidate = ast.procs[mName];
                if (!candidate) continue;
                if (candidate.params.length !== args.length) continue;
                const firstParamType = candidate.params[0] ? candidate.params[0].type : '';
                if (typeof args[0] === 'string' && firstParamType === 'string') {
                    chosen = candidate;
                    break;
                }
                if ((isFloatBox(args[0]) || (typeof args[0] === 'number' && !Number.isInteger(args[0]))) && /^f\d+$/.test(firstParamType)) {
                    chosen = candidate;
                    break;
                }
                if (typeof args[0] === 'number' && Number.isInteger(args[0]) && (firstParamType === 'int' || /^[iu]\d+$/.test(firstParamType))) {
                    chosen = candidate;
                    break;
                }
                if (Array.isArray(args[0]) && firstParamType.startsWith('[')) {
                    chosen = candidate;
                    break;
                }
            }
            procDef = chosen;
        }

        return invokeProcDef(procDef, node.args, env);
    }

    // Executes an Odin procedure definition with `defer` stack and named return variables.
    function invokeProcDef(procDef, rawArgNodes, callerEnv) {
        const localScope = {};

        // Initialize named return parameters to their zero defaults
        for (const nr of procDef.namedReturns) {
            localScope[nr.name] = defaultOdinValue(nr.type, ast);
        }

        // Bind arguments (preserving pointers if a parameter expects `^T` or if `&x` was passed)
        procDef.params.forEach((p, idx) => {
            const argNode = rawArgNodes[idx];
            if (argNode !== undefined) {
                const val = evalExpr(argNode, callerEnv);
                localScope[p.name] = unwrapValue(val);
            } else if (p.defaultExpr) {
                localScope[p.name] = unwrapValue(evalExpr(p.defaultExpr, [globalScope, localScope]));
            } else {
                localScope[p.name] = defaultOdinValue(p.type, ast);
            }
        });

        const callEnv = [globalScope, localScope];
        let returnResult = null;
        try {
            returnResult = execBlock(procDef.body, callEnv, false);
        } catch (err) {
            if (err && err.__orReturn) {
                returnResult = { type: 'return', values: [defaultOdinValue('int', ast), err.value] };
            } else {
                throw err;
            }
        }

        if (returnResult && returnResult.type === 'return') {
            const vals = returnResult.values;
            if (vals.length === 0 && procDef.namedReturns.length > 0) {
                const namedVals = procDef.namedReturns.map((nr) => localScope[nr.name]);
                return namedVals.length === 1 ? namedVals[0] : { __multi: namedVals, primary: namedVals[0] };
            }
            if (vals.length === 1) return vals[0];
            if (vals.length > 1) return { __multi: vals, primary: vals[0] };
            return null;
        }

        if (procDef.namedReturns.length > 0) {
            const namedVals = procDef.namedReturns.map((nr) => localScope[nr.name]);
            return namedVals.length === 1 ? namedVals[0] : { __multi: namedVals, primary: namedVals[0] };
        }

        return null;
    }

    // Executes a block `{ ... }` and runs any registered `defer` statements in LIFO order on exit.
    function execBlock(blockNode, env, createNewScope = true) {
        const defers = [];
        if (createNewScope) {
            env.push({});
        }
        try {
            for (const stmt of blockNode.body) {
                if (stmt.kind === 'Defer') {
                    defers.push(stmt.stmt);
                    continue;
                }
                const r = execStmt(stmt, env);
                if (r) return r;
            }
        } finally {
            for (let i = defers.length - 1; i >= 0; i--) {
                execStmt(defers[i], env);
            }
            if (createNewScope) {
                env.pop();
            }
        }
        return null;
    }

    function execStmt(stmt, env) {
        if (!stmt) return null;
        tick(stmt.line);

        switch (stmt.kind) {
            case 'Block':
                return execBlock(stmt, env);

            case 'LocalProc': {
                ast.procs[stmt.name] = stmt.proc;
                env[env.length - 1][stmt.name] = { __proc: stmt.proc };
                return null;
            }

            case 'Using': {
                const target = unwrapPtr(evalExpr(stmt.expr, env));
                if (target && typeof target === 'object') {
                    const curScope = env[env.length - 1];
                    for (const [k, v] of Object.entries(target)) {
                        if (!k.startsWith('__')) {
                            curScope[k] = v;
                        }
                    }
                }
                return null;
            }

            case 'VarDecl': {
                const curScope = env[env.length - 1];
                const evaluatedRhs = [];
                for (const rNode of stmt.rhsExprs) {
                    const raw = evalExpr(rNode, env);
                    if (raw && raw.__multi && stmt.names.length > 1 && stmt.rhsExprs.length === 1) {
                        evaluatedRhs.push(...raw.__multi);
                    } else {
                        evaluatedRhs.push(unwrapValue(raw));
                    }
                }

                stmt.names.forEach((name, idx) => {
                    let val = idx < evaluatedRhs.length
                        ? evaluatedRhs[idx]
                        : defaultOdinValue(stmt.explicitType, ast);
                    // Coerce single-character literal to rune when declared as `r: rune = 'A'`
                    if (stmt.explicitType === 'rune' && typeof val === 'string') {
                        val = makeRune(val);
                    }
                    if (name !== '_') {
                        curScope[name] = val;
                    }
                    lastExprVal = val;
                });
                return null;
            }

            case 'AssignStmt': {
                // Evaluate all RHS expressions before assigning to support tuple swaps `a, b = b, a`
                const evaluatedRhs = [];
                for (const rNode of stmt.rhsExprs) {
                    const raw = evalExpr(rNode, env);
                    if (raw && raw.__multi && stmt.lhsExprs.length > 1 && stmt.rhsExprs.length === 1) {
                        evaluatedRhs.push(...raw.__multi);
                    } else {
                        evaluatedRhs.push(unwrapValue(raw));
                    }
                }
                stmt.lhsExprs.forEach((lhsNode, idx) => {
                    assignLValue(lhsNode, evaluatedRhs[idx], stmt.op, env);
                });
                return null;
            }

            case 'If': {
                env.push({});
                try {
                    if (stmt.initStmt) {
                        execStmt(stmt.initStmt, env);
                    }
                    if (unwrapValue(evalExpr(stmt.cond, env))) {
                        return execStmt(stmt.thenBranch, env);
                    } else if (stmt.elseBranch) {
                        return execStmt(stmt.elseBranch, env);
                    }
                } finally {
                    env.pop();
                }
                return null;
            }

            case 'ForCond': {
                env.push({});
                try {
                    if (stmt.init) execStmt(stmt.init, env);
                    while (!stmt.cond || unwrapValue(evalExpr(stmt.cond, env))) {
                        tick(stmt.line);
                        const r = stmt.body.kind === 'Block'
                            ? execBlock(stmt.body, env, false)
                            : execStmt(stmt.body, env);
                        if (r) {
                            if (r.type === 'break') break;
                            if (r.type === 'continue') {
                                if (stmt.post) execStmt(stmt.post, env);
                                continue;
                            }
                            return r;
                        }
                        if (stmt.post) execStmt(stmt.post, env);
                    }
                } finally {
                    env.pop();
                }
                return null;
            }

            case 'ForIn': {
                const rawIter = unwrapPtr(evalExpr(stmt.iterable, env));
                const loopScope = {};
                env.push(loopScope);
                const runLoopBody = () => (stmt.body.kind === 'Block' ? execBlock(stmt.body, env, false) : execStmt(stmt.body, env));
                try {
                    if (rawIter instanceof Map) {
                        for (const [k, v] of rawIter.entries()) {
                            tick(stmt.line);
                            if (stmt.valVar !== '_') loopScope[stmt.valVar] = k;
                            if (stmt.idxVar && stmt.idxVar !== '_') loopScope[stmt.idxVar] = v;
                            const r = runLoopBody();
                            if (r) {
                                if (r.type === 'break') break;
                                if (r.type === 'continue') continue;
                                return r;
                            }
                        }
                    } else if (typeof rawIter === 'string') {
                        const runes = Array.from(rawIter);
                        let byteIdx = 0;
                        for (const ch of runes) {
                            tick(stmt.line);
                            if (stmt.valVar !== '_') loopScope[stmt.valVar] = makeRune(ch);
                            if (stmt.idxVar && stmt.idxVar !== '_') loopScope[stmt.idxVar] = byteIdx;
                            byteIdx += ch.length;
                            const r = runLoopBody();
                            if (r) {
                                if (r.type === 'break') break;
                                if (r.type === 'continue') continue;
                                return r;
                            }
                        }
                    } else if (Array.isArray(rawIter)) {
                        for (let idx = 0; idx < rawIter.length; idx++) {
                            tick(stmt.line);
                            if (stmt.valVar !== '_') loopScope[stmt.valVar] = rawIter[idx];
                            if (stmt.idxVar && stmt.idxVar !== '_') loopScope[stmt.idxVar] = idx;
                            const r = runLoopBody();
                            if (r) {
                                if (r.type === 'break') break;
                                if (r.type === 'continue') continue;
                                return r;
                            }
                        }
                    }
                } finally {
                    env.pop();
                }
                return null;
            }

            case 'Switch': {
                const targetVal = stmt.expr ? unwrapValue(evalExpr(stmt.expr, env)) : true;
                const switchScope = {};
                if (stmt.switchVar) {
                    switchScope[stmt.switchVar] = targetVal;
                }
                env.push(switchScope);
                try {
                    let matched = false;
                    let fall    = false;
                    for (const c of stmt.cases) {
                        const caseMatches = fall || c.values.some((vNode) => {
                            if (vNode.kind === 'Range') {
                                const rangeArr = evalExpr(vNode, env);
                                return rangeArr.includes(targetVal);
                            }
                            if (stmt.switchVar && vNode.kind === 'Var' && ODIN_PRIMITIVE_TYPES.has(vNode.name)) {
                                if (vNode.name === 'int' && typeof targetVal === 'number' && Number.isInteger(targetVal)) return true;
                                if (vNode.name === 'f64' && typeof targetVal === 'number') return true;
                                if (vNode.name === 'string' && typeof targetVal === 'string') return true;
                                return false;
                            }
                            const cv = unwrapValue(evalExpr(vNode, env));
                            return odinEquals(cv, targetVal);
                        });
                        if (caseMatches) {
                            matched = true;
                            fall    = false;
                            for (const s of c.body) {
                                const r = execStmt(s, env);
                                if (r) {
                                    if (r.type === 'fallthrough') {
                                        fall = true;
                                        break;
                                    }
                                    if (r.type === 'break') return null;
                                    return r;
                                }
                            }
                            if (!fall) break;
                        }
                    }
                    if ((!matched || fall) && stmt.defaultBody) {
                        for (const s of stmt.defaultBody) {
                            const r = execStmt(s, env);
                            if (r) {
                                if (r.type === 'break') return null;
                                return r;
                            }
                        }
                    }
                } finally {
                    env.pop();
                }
                return null;
            }

            case 'Return': {
                const vals = [];
                for (const vNode of stmt.values) {
                    const raw = evalExpr(vNode, env);
                    if (raw && raw.__multi && stmt.values.length === 1) {
                        vals.push(...raw.__multi);
                    } else {
                        vals.push(unwrapValue(raw));
                    }
                }
                return { type: 'return', values: vals };
            }

            case 'Break':
                return { type: 'break' };

            case 'Continue':
                return { type: 'continue' };

            case 'Fallthrough':
                return { type: 'fallthrough' };

            case 'ExprStmt':
                lastExprVal = unwrapValue(evalExpr(stmt.expr, env));
                return null;
        }

        return null;
    }

    // Execute any top-level statements first
    for (const stmt of ast.topStatements) {
        execStmt(stmt, rootEnv);
    }

    // Invoke `main` procedure if declared
    if (ast.procs.main) {
        invokeProcDef(ast.procs.main, [], rootEnv);
    }

    const outLines = stdoutBuf.length > 0
        ? stdoutBuf.replace(/\n$/, '').split('\n')
        : [];

    return { outLines, lastExprVal, globalScope };
}

// Runs a complete Odin source file string and returns `{ outLines, errLines }`.
async function runOdinFile(codeString) {
    try {
        const cleaned = stripOdinComments(codeString);
        const tokens  = tokenizeOdin(cleaned);
        const ast     = parseOdinProgram(tokens);
        const result  = executeOdinProgram(ast);
        return { outLines: result.outLines, errLines: [] };
    } catch (err) {
        return { outLines: [], errLines: [String(err.message || err)] };
    }
}

// Evaluates an Odin buffer on `Ctrl+E` inside PseudoVimim.
async function evaluateVimTarget(allLines, cursorRow) {
    try {
        const fullSource = allLines.join('\n');
        let result;
        try {
            const ast = parseOdinProgram(tokenizeOdin(stripOdinComments(fullSource)));
            result = executeOdinProgram(ast);
        } catch (fullErr) {
            const sliceSource = allLines.slice(0, cursorRow + 1).join('\n');
            try {
                const ast = parseOdinProgram(tokenizeOdin(stripOdinComments(sliceSource)));
                result = executeOdinProgram(ast);
            } catch {
                throw fullErr;
            }
        }

        const printed = result.outLines.join(' | ');
        if (printed) {
            return { targetRow: cursorRow, text: printed, isError: false };
        }
        if (result.lastExprVal !== undefined && result.lastExprVal !== null) {
            return { targetRow: cursorRow, text: formatOdinValue(result.lastExprVal), isError: false };
        }
        return { targetRow: cursorRow, text: 'ok', isError: false };
    } catch (err) {
        return { targetRow: cursorRow, text: String(err.message || err), isError: true };
    }
}

window.OdinRunner = {
    runOdinFile,
    evaluateVimTarget,
};

})();
