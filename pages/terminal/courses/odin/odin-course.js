// odin-course.js — Interactive 40-part Odin programming language, memory/allocators, mathematics & algorithms course

(function () {

// Default buffer filename used for the interactive Odin course inside PseudoVimim
const ODIN_COURSE_FILENAME = 'main.odin';

// Suffix appended to evaluation errors in Odin course mode to guide the learner to `:hint`
const ERROR_HINT_SUFFIX = ' — type :hint';

// Builds a validator that checks for no runtime errors and verifies the output against a predicate.
function expectOutput(predicate, expectedDesc) {
    return function (evalResult) {
        if (evalResult.isError) {
            return {
                targetRow: evalResult.targetRow,
                text:      evalResult.text + ERROR_HINT_SUFFIX,
                isError:   true,
            };
        }
        const out = (evalResult.text || '').trim();
        if (!out || out === 'ok') {
            return {
                targetRow: evalResult.targetRow,
                text:      'Error: no output produced' + ERROR_HINT_SUFFIX,
                isError:   true,
            };
        }
        if (predicate && !predicate(out)) {
            return {
                targetRow: evalResult.targetRow,
                text:      `Expected ${expectedDesc} (got "${out}")` + ERROR_HINT_SUFFIX,
                isError:   true,
            };
        }
        return {
            targetRow: evalResult.targetRow,
            text:      `${out}  [OK — type :next]`,
            isError:   false,
        };
    };
}

// 40 progressive hands-on Odin lessons covering core syntax, defer & allocators, algorithms, and mathematics
const ODIN_COURSE_STEPS = [
    {
        partNumber: 0,
        title:      'Introduction',
        lines: [
            '// welcome to learning the odin programming language (40 parts)',
            '// commands: :next (next) | :prev (prev) | :part <1-40> | :restart (reset)',
            '//           :hint (right split hint) | :score (right split score) | :vimst',
            '// split focus: press Tab (or Ctrl+W) in NORMAL mode to focus right split',
            '//              and scroll with j / k / gg / G, or :q to close split',
            '// terminal size: press + / - in NORMAL mode (or Ctrl++ / Ctrl+- / titlebar)',
            '// font size:     :font <8-36> (e.g. :font 14) | :font show | :font reset',
        ],
        hint: '// Type :next and press Enter to begin Part 1 (Hello Odin).\n// Type :vimst at any time to view PseudoVimim keybindings.',
    },
    {
        partNumber: 1,
        title:      'Part 1 — Package, Import & Hello Odin',
        lines: [
            '// part 1/40: declare package main, import "core:fmt",',
            '// and inside main :: proc() print "Hello, Odin!" with fmt.println',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    fmt.println("Hello, Odin!")',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out.toLowerCase().includes('hello') && out.toLowerCase().includes('odin'), '"Hello, Odin!"'),
    },
    {
        partNumber: 2,
        title:      'Part 2 — Variables (:=), Constants (::) & Arithmetic',
        lines: [
            '// part 2/40: declare constant BASE :: 10 and variable x := 5',
            '// print BASE + x (15) and BASE * x (50) using fmt.println',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    BASE :: 10',
            '    x := 5',
            '    fmt.println(BASE + x)',
            '    fmt.println(BASE * x)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out.includes('15') && out.includes('50'), '15 and 50'),
    },
    {
        partNumber: 3,
        title:      'Part 3 — Explicit Types & Type Casting',
        lines: [
            '// part 3/40: declare price: f64 = 19.99',
            '// cast price to int with int(price) and print 19',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    price: f64 = 19.99',
            '    whole := int(price)',
            '    fmt.println(whole)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '19', '19'),
    },
    {
        partNumber: 4,
        title:      'Part 4 — Strings, Runes & core:strings',
        lines: [
            '// part 4/40: import "core:strings", declare s := "  odin lang  "',
            '// trim and uppercase with strings.to_upper(strings.trim_space(s)) and print',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            'import "core:strings"',
            '',
            'main :: proc() {',
            '    s := "  odin lang  "',
            '    clean := strings.to_upper(strings.trim_space(s))',
            '    fmt.println(clean)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'ODIN LANG', '"ODIN LANG"'),
    },
    {
        partNumber: 5,
        title:      'Part 5 — Conditionals (if / else) & Init Statements',
        lines: [
            '// part 5/40: use if score := 85; score >= 90 print "A"',
            '// else if score >= 80 print "B" else print "C"',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    if score := 85; score >= 90 {',
            '        fmt.println("A")',
            '    } else if score >= 80 {',
            '        fmt.println("B")',
            '    } else {',
            '        fmt.println("C")',
            '    }',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'B', '"B"'),
    },
    {
        partNumber: 6,
        title:      'Part 6 — Loops & Range Operators (..= and ..<)',
        lines: [
            '// part 6/40: loop for i in 1..=5 and accumulate sum += i',
            '// print sum after the loop finishes (15)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    sum := 0',
            '    for i in 1..=5 {',
            '        sum += i',
            '    }',
            '    fmt.println(sum)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '15', '15'),
    },
    {
        partNumber: 7,
        title:      'Part 7 — Switch Statements & Range Cases',
        lines: [
            '// part 7/40: given day := 6, switch day: case 1..=5: print "Weekday"',
            '// case 6, 7: print "Weekend", case: print "Invalid"',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    day := 6',
            '    switch day {',
            '    case 1..=5:',
            '        fmt.println("Weekday")',
            '    case 6, 7:',
            '        fmt.println("Weekend")',
            '    case:',
            '        fmt.println("Invalid")',
            '    }',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'Weekend', '"Weekend"'),
    },
    {
        partNumber: 8,
        title:      'Part 8 — Fixed-Size Arrays & Array Programming',
        lines: [
            '// part 8/40: create a := [3]int{1, 2, 3} and b := [3]int{10, 20, 30}',
            '// add them directly with c := a + b and print c ([11, 22, 33])',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    a := [3]int{1, 2, 3}',
            '    b := [3]int{10, 20, 30}',
            '    c := a + b',
            '    fmt.println(c)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '[11, 22, 33]', '"[11, 22, 33]"'),
    },
    {
        partNumber: 9,
        title:      'Part 9 — Slices ([:] & [low:high])',
        lines: [
            '// part 9/40: create arr := [5]int{10, 20, 30, 40, 50}',
            '// take slice s := arr[1:4] and print s and len(s)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    arr := [5]int{10, 20, 30, 40, 50}',
            '    s := arr[1:4]',
            '    fmt.println(s, len(s))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out.includes('[20, 30, 40]') && out.includes('3'), '"[20, 30, 40] 3"'),
    },
    {
        partNumber: 10,
        title:      'Part 10 — Dynamic Arrays ([dynamic]T & append)',
        lines: [
            '// part 10/40: declare nums: [dynamic]int; defer delete(nums)',
            '// append(&nums, 10, 20, 30) and print nums',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    nums: [dynamic]int',
            '    defer delete(nums)',
            '    append(&nums, 10, 20, 30)',
            '    fmt.println(nums)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '[10, 20, 30]', '"[10, 20, 30]"'),
    },
    {
        partNumber: 11,
        title:      'Part 11 — Hash Maps (map[K]V & Existence Check)',
        lines: [
            '// part 11/40: declare m := make(map[string]int); defer delete(m)',
            '// set m["odin"] = 100, read val, ok := m["odin"] and print val, ok',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    m := make(map[string]int)',
            '    defer delete(m)',
            '    m["odin"] = 100',
            '    val, ok := m["odin"]',
            '    fmt.println(val, ok)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '100 true', '"100 true"'),
    },
    {
        partNumber: 12,
        title:      'Part 12 — Procedures & Multiple Return Values',
        lines: [
            '// part 12/40: define swap :: proc(a, b: int) -> (int, int) returning b, a',
            '// in main call x, y := swap(7, 9) and print x, y (9 7)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'swap :: proc(a, b: int) -> (int, int) {',
            '    return b, a',
            '}',
            '',
            'main :: proc() {',
            '    x, y := swap(7, 9)',
            '    fmt.println(x, y)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '9 7', '"9 7"'),
    },
    {
        partNumber: 13,
        title:      'Part 13 — Named Return Parameters & Naked Return',
        lines: [
            '// part 13/40: write stats :: proc(a, b: int) -> (sum: int, diff: int)',
            '// set sum = a + b, diff = a - b, return, and print stats(12, 5) (17 7)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'stats :: proc(a, b: int) -> (sum: int, diff: int) {',
            '    sum = a + b',
            '    diff = a - b',
            '    return',
            '}',
            '',
            'main :: proc() {',
            '    s, d := stats(12, 5)',
            '    fmt.println(s, d)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '17 7', '"17 7"'),
    },
    {
        partNumber: 14,
        title:      'Part 14 — What defer Does (Scope-Exit & LIFO Stack)',
        lines: [
            '// part 14/40: defer delays a statement until the enclosing scope exits (in LIFO order)',
            '// register defer fmt.println("3"), defer fmt.println("2"), then fmt.println("1") -> 1 | 2 | 3',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    defer fmt.println("3")',
            '    defer fmt.println("2")',
            '    fmt.println("1")',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '1 | 2 | 3', '"1 | 2 | 3"'),
    },
    {
        partNumber: 15,
        title:      'Part 15 — Block-Scoped defer & Resource Pairing',
        lines: [
            '// part 15/40: defer runs at the end of its own { } block, not just the whole procedure!',
            '// inside an inner { defer fmt.println("unlock"); fmt.println("work") } then print "done"',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    {',
            '        defer fmt.println("unlock")',
            '        fmt.println("work")',
            '    }',
            '    fmt.println("done")',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'work | unlock | done', '"work | unlock | done"'),
    },
    {
        partNumber: 16,
        title:      'Part 16 — Pointers (^T), Address-Of (&) & Dereference (^)',
        lines: [
            '// part 16/40: write inc :: proc(p: ^int) { p^ += 10 }',
            '// in main declare val := 32, call inc(&val), and print val (42)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'inc :: proc(p: ^int) {',
            '    p^ += 10',
            '}',
            '',
            'main :: proc() {',
            '    val := 32',
            '    inc(&val)',
            '    fmt.println(val)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '42', '42'),
    },
    {
        partNumber: 17,
        title:      'Part 17 — Heap Allocators: new(T), free, make & delete',
        lines: [
            '// part 17/40: Odin has no GC; new(T) allocates on context.allocator and free(p) releases it',
            '// allocate p := new(int); defer free(p); set p^ = 77; make s := make([]int, 2); defer delete(s); set s[0] = p^ and print s[0]',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    p := new(int); defer free(p)',
            '    p^ = 77',
            '    s := make([]int, 2); defer delete(s)',
            '    s[0] = p^',
            '    fmt.println(s[0])',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '77', '77'),
    },
    {
        partNumber: 18,
        title:      'Part 18 — Implicit context.allocator & context.temp_allocator',
        lines: [
            '// part 18/40: every procedure receives an implicit context carrying allocator & temp_allocator',
            '// allocate scratch slice buf := make([]int, 3, context.temp_allocator), defer free_all(context.temp_allocator), set buf[2] = 99 and print buf',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    buf := make([]int, 3, context.temp_allocator)',
            '    defer free_all(context.temp_allocator)',
            '    buf[2] = 99',
            '    fmt.println(buf)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '[0, 0, 99]', '"[0, 0, 99]"'),
    },
    {
        partNumber: 19,
        title:      'Part 19 — Custom Arena Allocator & Overriding context.allocator',
        lines: [
            '// part 19/40: replace context.allocator = context.temp_allocator inside a scope',
            '// allocate list := make([dynamic]int, 0, 4), append(&list, 5, 10), and print list ([5, 10])',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    context.allocator = context.temp_allocator',
            '    defer free_all(context.allocator)',
            '    list := make([dynamic]int, 0, 4)',
            '    append(&list, 5, 10)',
            '    fmt.println(list)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '[5, 10]', '"[5, 10]"'),
    },
    {
        partNumber: 20,
        title:      'Part 20 — Structs & Using Composition',
        lines: [
            '// part 20/40: define Vec2 :: struct { x, y: int } and Entity :: struct { using pos: Vec2, hp: int }',
            '// instantiate e := Entity{Vec2{4, 8}, 100} and print e.x, e.y, e.hp',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'Vec2 :: struct { x, y: int }',
            'Entity :: struct {',
            '    using pos: Vec2,',
            '    hp: int,',
            '}',
            '',
            'main :: proc() {',
            '    e := Entity{Vec2{4, 8}, 100}',
            '    fmt.println(e.x, e.y, e.hp)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '4 8 100', '"4 8 100"'),
    },
    {
        partNumber: 21,
        title:      'Part 21 — Enumerations & Implicit Selector (.Member)',
        lines: [
            '// part 21/40: define Dir :: enum { North, East, South, West }',
            '// set d: Dir = .East and print d and int(d) (.East 1)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'Dir :: enum { North, East, South, West }',
            '',
            'main :: proc() {',
            '    d: Dir = .East',
            '    fmt.println(d, int(d))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '.East 1', '".East 1"'),
    },
    {
        partNumber: 22,
        title:      'Part 22 — Tagged Unions & Type Switch (switch v in u)',
        lines: [
            '// part 22/40: define Val :: union { int, string } and set u: Val = 99',
            '// use switch v in u { case int: fmt.println(v * 2) case string: fmt.println(v) }',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'Val :: union { int, string }',
            '',
            'main :: proc() {',
            '    u: Val = 99',
            '    switch v in u {',
            '    case int:',
            '        fmt.println(v * 2)',
            '    case string:',
            '        fmt.println(v)',
            '    }',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '198', '198'),
    },
    {
        partNumber: 23,
        title:      'Part 23 — Bit Sets (bit_set[Enum])',
        lines: [
            '// part 23/40: define Perm :: enum { Read, Write, Exec } and Perms :: bit_set[Perm]',
            '// create p := Perms{.Read, .Write} and print (.Read in p) and (.Exec in p)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'Perm :: enum { Read, Write, Exec }',
            'Perms :: bit_set[Perm]',
            '',
            'main :: proc() {',
            '    p := Perms{.Read, .Write}',
            '    fmt.println(.Read in p, .Exec in p)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'true false', '"true false"'),
    },
    {
        partNumber: 24,
        title:      'Part 24 — Error Handling Idioms (or_else & or_return)',
        lines: [
            '// part 24/40: write safe_div :: proc(a, b: int) -> (int, bool) returning 0, false if b == 0',
            '// in main use res := safe_div(10, 0) or_else -1 and print res (-1)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'safe_div :: proc(a, b: int) -> (int, bool) {',
            '    if b == 0 {',
            '        return 0, false',
            '    }',
            '    return a / b, true',
            '}',
            '',
            'main :: proc() {',
            '    res := safe_div(10, 0) or_else -1',
            '    fmt.println(res)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '-1', '-1'),
    },
    {
        partNumber: 25,
        title:      'Part 25 — Explicit Procedure Overloading (proc{...})',
        lines: [
            '// part 25/40: define double_int(x: int) -> int and double_str(s: string) -> string',
            '// group them as double :: proc{double_int, double_str} and print double(21), double("Go")',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'double_int :: proc(x: int) -> int { return x * 2 }',
            'double_str :: proc(s: string) -> string {',
            '    return fmt.tprintf("%s%s", s, s)',
            '}',
            'double :: proc{double_int, double_str}',
            '',
            'main :: proc() {',
            '    fmt.println(double(21), double("Go"))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '42 GoGo', '"42 GoGo"'),
    },
    {
        partNumber: 26,
        title:      'Part 26 — Parametric Polymorphism ($T Generics)',
        lines: [
            '// part 26/40: write generic max_val :: proc(a, b: $T) -> T returning a if a > b else b',
            '// print max_val(14, 99) and max_val(3.5, 1.2) inside main',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'max_val :: proc(a, b: $T) -> T {',
            '    return a if a > b else b',
            '}',
            '',
            'main :: proc() {',
            '    fmt.println(max_val(14, 99), max_val(3.5, 1.2))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '99 3.5', '"99 3.5"'),
    },
    {
        partNumber: 27,
        title:      'Part 27 — Algorithm: Reverse a String by Swapping Runes',
        lines: [
            '// part 27/40: convert "odin" to runes with utf8.string_to_runes("odin")',
            '// swap runes[i], runes[j] = runes[j], runes[i] with two pointers and print utf8.runes_to_string(runes)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            'import "core:unicode/utf8"',
            '',
            'reverse_runes :: proc(s: string) -> string {',
            '    runes := utf8.string_to_runes(s)',
            '    i, j := 0, len(runes) - 1',
            '    for i < j {',
            '        runes[i], runes[j] = runes[j], runes[i]',
            '        i += 1; j -= 1',
            '    }',
            '    return utf8.runes_to_string(runes)',
            '}',
            '',
            'main :: proc() {',
            '    fmt.println(reverse_runes("odin"))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'nido', '"nido"'),
    },
    {
        partNumber: 28,
        title:      'Part 28 — Algorithm: Two-Pointer Palindrome Rune Check',
        lines: [
            '// part 28/40: write is_palindrome :: proc(s: string) -> bool comparing runes from both ends',
            '// print is_palindrome("racecar") and is_palindrome("odin") (true false)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            'import "core:unicode/utf8"',
            '',
            'is_palindrome :: proc(s: string) -> bool {',
            '    r := utf8.string_to_runes(s)',
            '    lo, hi := 0, len(r) - 1',
            '    for lo < hi {',
            '        if r[lo] != r[hi] { return false }',
            '        lo += 1; hi -= 1',
            '    }',
            '    return true',
            '}',
            '',
            'main :: proc() {',
            '    fmt.println(is_palindrome("racecar"), is_palindrome("odin"))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'true false', '"true false"'),
    },
    {
        partNumber: 29,
        title:      'Part 29 — Algorithm: Binary Search on a Sorted Slice',
        lines: [
            '// part 29/40: implement binary_search(arr: []int, target: int) -> int',
            '// search for 23 in []int{4, 8, 15, 16, 23, 42} and print index 4',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'binary_search :: proc(arr: []int, target: int) -> int {',
            '    lo, hi := 0, len(arr) - 1',
            '    for lo <= hi {',
            '        mid := (lo + hi) / 2',
            '        if arr[mid] == target { return mid }',
            '        if arr[mid] < target { lo = mid + 1 } else { hi = mid - 1 }',
            '    }',
            '    return -1',
            '}',
            '',
            'main :: proc() {',
            '    nums := []int{4, 8, 15, 16, 23, 42}',
            '    fmt.println(binary_search(nums, 23))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '4', '4'),
    },
    {
        partNumber: 30,
        title:      'Part 30 — Algorithm: In-Place Slice Sorting by Swapping',
        lines: [
            '// part 30/40: sort arr := []int{9, 3, 7, 1, 5} in-place by swapping elements',
            '// print the sorted slice [1, 3, 5, 7, 9]',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'sort_slice :: proc(a: []int) {',
            '    n := len(a)',
            '    for i in 0..<n {',
            '        for j in 0..<n - 1 - i {',
            '            if a[j] > a[j + 1] {',
            '                a[j], a[j + 1] = a[j + 1], a[j]',
            '            }',
            '        }',
            '    }',
            '}',
            '',
            'main :: proc() {',
            '    arr := []int{9, 3, 7, 1, 5}',
            '    sort_slice(arr)',
            '    fmt.println(arr)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '[1, 3, 5, 7, 9]', '"[1, 3, 5, 7, 9]"'),
    },
    {
        partNumber: 31,
        title:      'Part 31 — Algorithm: Two-Sum with a Hash Map (O(n))',
        lines: [
            '// part 31/40: find indices i, j in []int{2, 7, 11, 15} that sum to target = 9',
            '// use map[int]int to store seen numbers and print 0 1',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'two_sum :: proc(nums: []int, target: int) -> (int, int) {',
            '    seen := make(map[int]int); defer delete(seen)',
            '    for x, i in nums {',
            '        if idx, ok := seen[target - x]; ok {',
            '            return idx, i',
            '        }',
            '        seen[x] = i',
            '    }',
            '    return -1, -1',
            '}',
            '',
            'main :: proc() {',
            '    a, b := two_sum([]int{2, 7, 11, 15}, 9)',
            '    fmt.println(a, b)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '0 1', '"0 1"'),
    },
    {
        partNumber: 32,
        title:      'Part 32 — Algorithm: Kadane\'s Maximum Subarray Sum',
        lines: [
            '// part 32/40: find the maximum contiguous subarray sum of []int{-2, 1, -3, 4, -1, 2, 1, -5, 4}',
            '// track cur = max(x, cur + x) and best = max(best, cur) and print 6',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'max_subarray :: proc(nums: []int) -> int {',
            '    cur, best := nums[0], nums[0]',
            '    for i in 1..<len(nums) {',
            '        x := nums[i]',
            '        cur = max(x, cur + x)',
            '        best = max(best, cur)',
            '    }',
            '    return best',
            '}',
            '',
            'main :: proc() {',
            '    arr := []int{-2, 1, -3, 4, -1, 2, 1, -5, 4}',
            '    fmt.println(max_subarray(arr))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '6', '6'),
    },
    {
        partNumber: 33,
        title:      'Part 33 — Algorithm: Valid Parentheses Stack ([dynamic]rune)',
        lines: [
            '// part 33/40: use a [dynamic]rune stack to validate balanced brackets in "({[]})"',
            '// print is_valid("({[]})") and is_valid("([)]") (true false)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'is_valid :: proc(s: string) -> bool {',
            '    st: [dynamic]rune; defer delete(st)',
            '    for r in s {',
            '        if r == \'(\' { append(&st, \')\') }',
            '        else if r == \'[\' { append(&st, \']\') }',
            '        else if r == \'{\' { append(&st, \'}\') }',
            '        else if len(st) == 0 || pop(&st) != r { return false }',
            '    }',
            '    return len(st) == 0',
            '}',
            '',
            'main :: proc() {',
            '    fmt.println(is_valid("({[]})"), is_valid("([)]"))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'true false', '"true false"'),
    },
    {
        partNumber: 34,
        title:      'Part 34 — Algorithm: Breadth-First Search (BFS) Shortest Path',
        lines: [
            '// part 34/40: use BFS on adjacency list graph (0->{1,2}, 1->{3}, 2->{3,4}, 3->{5}, 4->{5})',
            '// find and print the shortest edge distance from node 0 to node 5 (3)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'bfs_shortest :: proc() -> int {',
            '    adj := [6][]int{{1, 2}, {3}, {3, 4}, {5}, {5}, {}}',
            '    dist := [6]int{0, -1, -1, -1, -1, -1}',
            '    q: [dynamic]int; defer delete(q); append(&q, 0)',
            '    for head := 0; head < len(q); head += 1 {',
            '        u := q[head]',
            '        for v in adj[u] {',
            '            if dist[v] == -1 { dist[v] = dist[u] + 1; append(&q, v) }',
            '        }',
            '    }',
            '    return dist[5]',
            '}',
            'main :: proc() { fmt.println(bfs_shortest()) }',
        ].join('\n'),
        validate: expectOutput((out) => out === '3', '3'),
    },
    {
        partNumber: 35,
        title:      'Part 35 — Mathematics: Vector Swizzling, Dot Product & Length',
        lines: [
            '// part 35/40: Odin has native vector math & swizzling! With u := [2]int{3, 4} and v := [2]int{2, 5}',
            '// compute dot := u.x * v.x + u.y * v.y (26) and len_sq := u.x * u.x + u.y * u.y (25) and print dot, len_sq',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    u := [2]int{3, 4}',
            '    v := [2]int{2, 5}',
            '    dot := u.x * v.x + u.y * v.y',
            '    len_sq := u.x * u.x + u.y * u.y',
            '    fmt.println(dot, len_sq)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '26 25', '"26 25"'),
    },
    {
        partNumber: 36,
        title:      'Part 36 — Mathematics: 2x2 Matrix Determinant & Linear Transformation',
        lines: [
            '// part 36/40: for matrix M = [[4, 7], [2, 6]] and vector v = [3, 1], compute det = a*d - b*c (10)',
            '// and transformed vector M*v = [4*3 + 7*1, 2*3 + 6*1] ([19, 12]), then print det and M*v',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'main :: proc() {',
            '    a, b, c, d := 4, 7, 2, 6',
            '    det := a * d - b * c',
            '    vx, vy := 3, 1',
            '    res := [2]int{a * vx + b * vy, c * vx + d * vy}',
            '    fmt.println(det, res)',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '10 [19, 12]', '"10 [19, 12]"'),
    },
    {
        partNumber: 37,
        title:      'Part 37 — Mathematics: Number Theory (Euclidean GCD & LCM)',
        lines: [
            '// part 37/40: implement Euclidean gcd(a, b: int) -> int using for b != 0 { a, b = b, a % b }',
            '// and lcm(a, b) = (a / gcd(a, b)) * b; print gcd(48, 18) and lcm(12, 18) (6 36)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'gcd :: proc(a_in, b_in: int) -> int {',
            '    a, b := a_in, b_in',
            '    for b != 0 { a, b = b, a % b }',
            '    return a',
            '}',
            'lcm :: proc(a, b: int) -> int { return (a / gcd(a, b)) * b }',
            '',
            'main :: proc() {',
            '    fmt.println(gcd(48, 18), lcm(12, 18))',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '6 36', '"6 36"'),
    },
    {
        partNumber: 38,
        title:      'Part 38 — Mathematics: Sieve of Eratosthenes (Prime Numbers)',
        lines: [
            '// part 38/40: count how many prime numbers exist up to N = 30 using a boolean sieve',
            '// mark multiples of each prime p (from p*p..=30) as composite and print the prime count (10)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'count_primes :: proc(n: int) -> int {',
            '    comp := make([]bool, n + 1); defer delete(comp)',
            '    count := 0',
            '    for p in 2..=n {',
            '        if !comp[p] {',
            '            count += 1',
            '            for m := p * p; m <= n; m += p { comp[m] = true }',
            '        }',
            '    }',
            '    return count',
            '}',
            'main :: proc() { fmt.println(count_primes(30)) }',
        ].join('\n'),
        validate: expectOutput((out) => out === '10', '10'),
    },
    {
        partNumber: 39,
        title:      'Part 39 — Mathematics: Fast Modular Exponentiation (b^e mod m)',
        lines: [
            '// part 39/40: compute (base^exp) % mod in O(log exp) time using binary exponentiation',
            '// print mod_pow(3, 13, 1000) (3^13 mod 1000 = 323)',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'mod_pow :: proc(b_in, e_in, m: int) -> int {',
            '    res, b, e := 1, b_in % m, e_in',
            '    for e > 0 {',
            '        if e % 2 == 1 { res = (res * b) % m }',
            '        b = (b * b) % m',
            '        e /= 2',
            '    }',
            '    return res',
            '}',
            'main :: proc() { fmt.println(mod_pow(3, 13, 1000)) }',
        ].join('\n'),
        validate: expectOutput((out) => out === '323', '323'),
    },
    {
        partNumber: 40,
        title:      'Part 40 — Mathematics: Numerical Calculus (Newton-Raphson & Definite Integral)',
        lines: [
            '// part 40/40: integrate f(x) = 3*x^2 from 0 to 2 (exact integral x^3 = 8) using the midpoint rule',
            '// sum f(x_mid) * dx over N = 1000 steps, round to int(area + 0.5), and print 8',
            '// hit ctrl + e at the end of your procedure to evaluate',
            '',
        ],
        hint: [
            'package main',
            'import "core:fmt"',
            '',
            'integrate_3x2 :: proc(a, b: f64, n: int) -> int {',
            '    dx := (b - a) / f64(n)',
            '    area := 0.0',
            '    for i in 0..<n {',
            '        xm := a + (f64(i) + 0.5) * dx',
            '        area += (3.0 * xm * xm) * dx',
            '    }',
            '    return int(area + 0.5)',
            '}',
            'main :: proc() { fmt.println(integrate_3x2(0.0, 2.0, 1000)) }',
        ].join('\n'),
        validate: expectOutput((out) => out === '8', '8'),
    },
];

let currentStepIndex = 0;
let courseStarted    = false;

// Score tracking across the course session (per part and overall totals)
let totalHintsUsed = 0;
let totalErrors    = 0;
const partStats    = {};

// Ensures a stats record exists for the given course step index.
function getPartStat(stepIdx) {
    if (!partStats[stepIdx]) {
        partStats[stepIdx] = {
            hints:     0,
            errors:    0,
            completed: false,
        };
    }
    return partStats[stepIdx];
}

// Returns the initial buffer lines when the Odin course opens for the first time.
function getInitialLines() {
    currentStepIndex = 0;
    courseStarted    = true;
    return [...ODIN_COURSE_STEPS[0].lines];
}

// Returns whether the course session has already been initialized in this page load.
function isStarted() {
    return courseStarted;
}

// Returns the total number of numbered lesson parts (40).
function getTotalParts() {
    return ODIN_COURSE_STEPS.length - 1;
}

// Advances to the next lesson step when the learner runs `:next` in PseudoVimim.
function nextStep() {
    if (currentStepIndex < ODIN_COURSE_STEPS.length - 1) {
        currentStepIndex++;
        getPartStat(currentStepIndex);
        return {
            advanced: true,
            lines:    [...ODIN_COURSE_STEPS[currentStepIndex].lines],
        };
    }
    return {
        advanced: false,
        lines:    null,
    };
}

// Moves back to the previous lesson step when the learner runs `:prev` in PseudoVimim.
function prevStep() {
    if (currentStepIndex > 0) {
        currentStepIndex--;
        getPartStat(currentStepIndex);
        return {
            advanced: true,
            lines:    [...ODIN_COURSE_STEPS[currentStepIndex].lines],
        };
    }
    return {
        advanced: false,
        lines:    null,
    };
}

// Jumps directly to a specific lesson part number (`:part 1` .. `:part 40`).
function goToPart(partNum) {
    const idx = parseInt(partNum, 10);
    if (!Number.isNaN(idx) && idx >= 0 && idx < ODIN_COURSE_STEPS.length) {
        currentStepIndex = idx;
        getPartStat(currentStepIndex);
        return {
            advanced: true,
            lines:    [...ODIN_COURSE_STEPS[currentStepIndex].lines],
        };
    }
    return {
        advanced: false,
        lines:    null,
    };
}

// Restarts the entire Odin course from Part 0 and resets all progress, hints, and error counters.
function restartCourse() {
    currentStepIndex = 0;
    courseStarted    = true;
    totalHintsUsed   = 0;
    totalErrors      = 0;
    for (const key of Object.keys(partStats)) {
        delete partStats[key];
    }
    return {
        advanced: true,
        lines:    [...ODIN_COURSE_STEPS[0].lines],
    };
}

// Formats or validates a Ctrl+E evaluation result and updates error/completion counters for `:score`.
function formatEvalResult(evalResult) {
    if (!evalResult) {
        return evalResult;
    }
    const step   = ODIN_COURSE_STEPS[currentStepIndex];
    let   result = evalResult;

    if (step && typeof step.validate === 'function') {
        result = step.validate(evalResult);
    } else if (evalResult.isError) {
        result = {
            targetRow: evalResult.targetRow,
            text:      evalResult.text + ERROR_HINT_SUFFIX,
            isError:   true,
        };
    }

    // Track errors and completion on active course parts (partNumber >= 1)
    if (step && step.partNumber >= 1) {
        const stat = getPartStat(currentStepIndex);
        if (result.isError) {
            totalErrors++;
            stat.errors++;
        } else {
            stat.completed = true;
        }
    }

    return result;
}

// Increments the hint counter (for active course parts) and returns `{ title, lines, highlight }` for the right vertical split buffer.
function getHintSplitData() {
    const step     = ODIN_COURSE_STEPS[currentStepIndex];
    const hintCode = step && step.hint ? step.hint : null;
    if (!hintCode) {
        return null;
    }

    if (step && step.partNumber >= 1) {
        totalHintsUsed++;
        getPartStat(currentStepIndex).hints++;
    }

    return {
        title:     `hint — ${step.title}`,
        lines:     hintCode.split('\n'),
        highlight: true,
    };
}

// Builds `{ title, lines, highlight }` for the right vertical split buffer displaying mastery progress across all 40 parts.
function getScoreSplitData() {
    const totalParts = ODIN_COURSE_STEPS.length - 1;
    let completedCount = 0;
    let perfectCount   = 0;

    // Build a compact 8-row grid of the 40 parts (5 parts per row) so it fits cleanly inside the right split pane
    const colsPerRow = 5;
    const numRows    = Math.ceil(totalParts / colsPerRow);
    const gridRows   = [];
    for (let r = 0; r < numRows; r++) {
        const cells = [];
        for (let c = 1; c <= colsPerRow; c++) {
            const pIdx = r * colsPerRow + c;
            if (pIdx > totalParts) break;
            const stat = getPartStat(pIdx);
            let badge = '·';
            if (stat.completed) {
                completedCount++;
                if (stat.hints === 0 && stat.errors === 0) {
                    perfectCount++;
                    badge = '★';
                } else {
                    badge = '✓';
                }
            } else if (pIdx === currentStepIndex) {
                badge = '▶';
            }
            const label = `P${String(pIdx).padStart(2, '0')}[${badge}]`;
            cells.push(label);
        }
        gridRows.push(' ' + cells.join('  '));
    }

    const activeStep = ODIN_COURSE_STEPS[currentStepIndex];
    const activeStat = getPartStat(currentStepIndex);
    const isPerfect  = totalHintsUsed === 0 && totalErrors === 0;

    const summaryLines = [
        '═════ Odin Developer Mastery Score ═════',
        `Goal: 0 hints & 0 errors on all ${totalParts} parts`,
        `Part: ${activeStep.partNumber}/${totalParts} (Hints: ${activeStat.hints}, Errors: ${activeStat.errors})`,
        '',
        'Parts (★=Perfect ✓=Done ▶=Active ·=Todo):',
        ...gridRows,
        '',
        '────────────────────────────────────────',
        `Completed Parts    : ${completedCount} / ${totalParts} (${perfectCount} perfect)`,
        `Total Hints Called : ${totalHintsUsed}`,
        `Total Errors       : ${totalErrors}`,
        `Rating: ${isPerfect ? 'PERFECT (0 hints, 0 errors)' : 'Keep practicing for 0/0'}`,
    ];

    return {
        title:     `score — odin (${totalParts} parts)`,
        lines:     summaryLines,
        highlight: false,
    };
}

// Configures the terminal for Odin course mode (`?course=odin`) and opens PseudoVimim.
function setupTerminal(termContext) {
    const { commands, virtualFiles, termShell, printLine, scrollBottom } = termContext;

    // Keep only the Odin course file (`main.odin`) in the virtual directory so `ls` shows only it
    for (const key of Object.keys(virtualFiles)) {
        delete virtualFiles[key];
    }
    virtualFiles[ODIN_COURSE_FILENAME] = ODIN_COURSE_STEPS[currentStepIndex].lines.join('\n');

    // Launches or resumes the PseudoVimim editor on the Odin course buffer.
    function openCourseEditor() {
        termShell.classList.add('hidden');
        window.PseudoVimim.open(
            ODIN_COURSE_FILENAME,
            virtualFiles,
            (exitMsg) => {
                termShell.classList.remove('hidden');
                if (exitMsg) {
                    printLine(exitMsg);
                }
                scrollBottom();
            },
            { course: window.OdinCourse }
        );
    }

    // In the Odin course terminal, `help` lists `learn odin` and resize shortcuts
    commands.help = function () {
        return [
            'Available commands:',
            '  learn odin        Return to the PseudoVimim Odin course',
            '  + / -             Increase or reduce terminal & font size (or Ctrl++ / Ctrl+-)',
            '  :font <8-36>      Set font size in px (e.g. :font 14) or :font show / :font reset',
            '',
        ];
    };

    // Typing `learn odin` returns the learner to the PseudoVimim Odin course
    commands.learn = function (args) {
        if (!args[0] || args[0].toLowerCase() !== 'odin') {
            return ['Usage: learn odin'];
        }
        openCourseEditor();
        return null;
    };

    // Point the titlebar back controls to the Skillset page
    const backLink = document.getElementById('term-back');
    const redDot   = document.querySelector('.term-dot.red');
    if (backLink) {
        backLink.href        = '../skillset/skillset.html';
        backLink.textContent = '← skillset';
    }
    if (redDot) {
        redDot.href  = '../skillset/skillset.html';
        redDot.title = 'Back to Skillset';
    }

    openCourseEditor();
}

window.OdinCourse = {
    filename:          ODIN_COURSE_FILENAME,
    getTotalParts,
    getInitialLines,
    isStarted,
    nextStep,
    prevStep,
    goToPart,
    restartCourse,
    formatEvalResult,
    getHintSplitData,
    getScoreSplitData,
    setupTerminal,
};

})();
