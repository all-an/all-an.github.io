// odin-highlight.js — Lightweight Odin syntax highlighter for PseudoVimim (strings, procedures/types, keywords, variables)

(function () {

// Built-in Odin types and core package identifiers highlighted as keywords
const ODIN_TYPES = new Set([
    'bool', 'b8', 'b16', 'b32', 'b64',
    'int', 'i8', 'i16', 'i32', 'i64', 'i128',
    'uint', 'u8', 'u16', 'u32', 'u64', 'u128', 'uintptr',
    'f16', 'f32', 'f64',
    'rune', 'string', 'cstring', 'rawptr', 'typeid', 'any',
    'byte',
]);

// Core Odin language keywords and built-in procedures
const ODIN_KEYWORDS = new Set([
    'package', 'import', 'foreign', 'when',
    'if', 'else', 'for', 'in', 'not_in', 'switch', 'case', 'break', 'continue', 'fallthrough',
    'defer', 'return', 'proc', 'struct', 'union', 'enum', 'bit_set', 'map', 'dynamic',
    'distinct', 'using', 'context', 'or_else', 'or_return',
    'cast', 'transmute', 'auto_cast',
    'true', 'false', 'nil',
    'len', 'cap', 'size_of', 'align_of', 'offset_of', 'type_of', 'type_info_of', 'typeid_of',
    'make', 'delete', 'new', 'free', 'free_all', 'append', 'pop', 'clear', 'reserve', 'resize', 'min', 'max', 'abs', 'clamp',
]);

// Splits a single Odin source line into `{ text, cls }` segments for strings, definitions, keywords, and variables.
function tokenizeLine(lineText) {
    if (!lineText) {
        return [];
    }

    // Odin attributes (`@(private)`, `@require`) and compiler directives (`#partial`, `#bounds_check`)
    if (/^\s*@[A-Za-z_(]/.test(lineText)) {
        return [{ text: lineText, cls: 'hl-def' }];
    }

    const tokens = [];
    let i = 0;

    while (i < lineText.length) {
        const ch = lineText[i];

        // Single-line `//` comment
        if (ch === '/' && lineText[i + 1] === '/') {
            tokens.push({ text: lineText.slice(i), cls: 'hl-comment' });
            break;
        }

        // Compiler directive `#partial`, `#soa`, `#force_inline`, etc.
        if (ch === '#' && /[A-Za-z_]/.test(lineText[i + 1] || '')) {
            let end = i + 1;
            while (end < lineText.length && /\w/.test(lineText[end])) {
                end++;
            }
            tokens.push({ text: lineText.slice(i, end), cls: 'hl-keyword' });
            i = end;
            continue;
        }

        // String, raw string (`...`), or rune literal ('a')
        if (ch === '"' || ch === '\'' || ch === '`') {
            const quote = ch;
            let end = i + 1;
            while (end < lineText.length) {
                if (quote !== '`' && lineText[end] === '\\') {
                    end += 2;
                    continue;
                }
                if (lineText[end] === quote) {
                    end++;
                    break;
                }
                end++;
            }
            tokens.push({ text: lineText.slice(i, end), cls: 'hl-string' });
            i = end;
            continue;
        }

        // Identifier, keyword, procedure/type definition, or variable
        if (/[A-Za-z_]/.test(ch)) {
            let end = i + 1;
            while (end < lineText.length && /\w/.test(lineText[end])) {
                end++;
            }
            const word = lineText.slice(i, end);
            const rest = lineText.slice(end);

            let cls = '';
            if (ODIN_TYPES.has(word) || ODIN_KEYWORDS.has(word)) {
                cls = 'hl-keyword';
            } else if (/^\s*::\s*(proc|struct|union|enum|bit_set|distinct)\b/.test(rest)) {
                cls = 'hl-def';
            } else if (/^\s*::/.test(rest)) {
                cls = 'hl-def';
            } else if (/^\s*\(/.test(rest)) {
                cls = 'hl-def';
            } else if (/^\s*(:=|:(?!:)|=[^=])/.test(rest)) {
                cls = 'hl-var';
            }

            tokens.push({ text: word, cls });
            i = end;
            continue;
        }

        // Plain whitespace or punctuation
        let end = i + 1;
        while (end < lineText.length && !/[A-Za-z_"'`/#]/.test(lineText[end])) {
            end++;
        }
        tokens.push({ text: lineText.slice(i, end), cls: '' });
        i = end;
    }

    return tokens;
}

window.OdinHighlight = {
    tokenizeLine,
};

})();
