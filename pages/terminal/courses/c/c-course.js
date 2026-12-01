// c-course.js — Interactive 45-part C, Memory, Undefined Behavior, Inline Assembly & Complex Projects course

(function () {

// Default buffer filename used for the interactive C course inside PseudoVimim
const C_COURSE_FILENAME = 'main.c';

// Suffix appended to evaluation errors in C course mode to guide the learner to `:hint`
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

// 45 progressive hands-on C lessons: fundamentals, pointers & memory, systems data structures,
// undefined behavior, inline x86-64 assembly inside C, and complex mini-projects.
const C_COURSE_STEPS = [
    {
        partNumber: 0,
        title:      'Introduction',
        lines: [
            '// welcome to learning C, Systems, Undefined Behavior & Inline Assembly (45 parts)',
            '// commands: :next (next) | :prev (prev) | :part <1-45> | :restart (reset)',
            '//           :hint (right split hint) | :score (right split score) | :vimst',
            '// split focus: press Tab (or Ctrl+W) in NORMAL mode to focus right split',
            '//              and scroll with j / k / gg / G, or :q to close split',
            '// terminal size: press + / - in NORMAL mode (or Ctrl++ / Ctrl+- / titlebar)',
            '// font size:     :font <8-36> (e.g. :font 14) | :font show | :font reset',
        ],
        hint: '// Type :next and press Enter to begin Part 1 (Hello, C!).\n// Type :vimst at any time to view PseudoVimim keybindings.',
    },

    // ── PHASE 1: C FUNDAMENTALS (Parts 1–10) ─────────────────────────────────
    {
        partNumber: 1,
        title:      'Part 1 — #include <stdio.h>, main() & Hello World',
        lines: [
            '// part 1/45: include <stdio.h>, define int main(void),',
            '// print "Hello, C!" using printf and return 0',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    printf("Hello, C!\\n");',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out.toLowerCase().includes('hello') && out.toLowerCase().includes('c'), '"Hello, C!"'),
    },
    {
        partNumber: 2,
        title:      'Part 2 — Primitive Types, sizeof & Integer Division',
        lines: [
            '// part 2/45: declare int a = 17, b = 5;',
            '// print a / b (3), a % b (2), and sizeof(int) (4) separated by spaces',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int a = 17, b = 5;',
            '    printf("%d %d %zu\\n", a / b, a % b, sizeof(int));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '3 2 4', '"3 2 4"'),
    },
    {
        partNumber: 3,
        title:      'Part 3 — printf Formatting (%d, %.2f, %04x, %c)',
        lines: [
            '// part 3/45: given double pi = 3.14159, int hex = 255, char grade = \'A\'',
            '// print "3.14 00ff A" using printf("%.2f %04x %c\\n", pi, hex, grade)',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    double pi = 3.14159;',
            '    int hex = 255;',
            '    char grade = \'A\';',
            '    printf("%.2f %04x %c\\n", pi, hex, grade);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '3.14 00ff A', '"3.14 00ff A"'),
    },
    {
        partNumber: 4,
        title:      'Part 4 — Conditionals (if / else if / else) & Ternary',
        lines: [
            '// part 4/45: given int score = 84, classify >=90 "A", >=80 "B", else "C"',
            '// also compute int bonus = (score >= 80) ? 10 : 0; and print "B 10"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int score = 84;',
            '    const char *grade = "C";',
            '    if (score >= 90) {',
            '        grade = "A";',
            '    } else if (score >= 80) {',
            '        grade = "B";',
            '    }',
            '    int bonus = (score >= 80) ? 10 : 0;',
            '    printf("%s %d\\n", grade, bonus);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'B 10', '"B 10"'),
    },
    {
        partNumber: 5,
        title:      'Part 5 — switch / case & Intentional Fallthrough',
        lines: [
            '// part 5/45: switch on int day = 6; cases 1..5 print "Weekday",',
            '// cases 6 and 7 fall through to print "Weekend", default prints "Invalid"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int day = 6;',
            '    switch (day) {',
            '        case 1: case 2: case 3: case 4: case 5:',
            '            printf("Weekday\\n");',
            '            break;',
            '        case 6:',
            '        case 7:',
            '            printf("Weekend\\n");',
            '            break;',
            '        default:',
            '            printf("Invalid\\n");',
            '    }',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'Weekend', '"Weekend"'),
    },
    {
        partNumber: 6,
        title:      'Part 6 — Loops (for, while, continue, break)',
        lines: [
            '// part 6/45: sum all odd numbers from 1 to 10 (skipping evens with continue)',
            '// print the resulting sum (25)',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int sum = 0;',
            '    for (int i = 1; i <= 10; i++) {',
            '        if (i % 2 == 0) continue;',
            '        sum += i;',
            '    }',
            '    printf("%d\\n", sum);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '25', '25'),
    },
    {
        partNumber: 7,
        title:      'Part 7 — Functions, Prototypes & Recursion',
        lines: [
            '// part 7/45: declare a prototype int factorial(int n); above main',
            '// implement factorial(n) recursively and print factorial(6) (720)',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int factorial(int n);',
            '',
            'int main(void) {',
            '    printf("%d\\n", factorial(6));',
            '    return 0;',
            '}',
            '',
            'int factorial(int n) {',
            '    if (n <= 1) return 1;',
            '    return n * factorial(n - 1);',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '720', '720'),
    },
    {
        partNumber: 8,
        title:      'Part 8 — Fixed-Size Arrays & sizeof(arr) / sizeof(arr[0])',
        lines: [
            '// part 8/45: create int nums[] = {4, 8, 15, 16, 23, 42};',
            '// compute n = sizeof(nums) / sizeof(nums[0]), sum the elements, and print "6 108"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int nums[] = {4, 8, 15, 16, 23, 42};',
            '    int n = sizeof(nums) / sizeof(nums[0]);',
            '    int sum = 0;',
            '    for (int i = 0; i < n; i++) sum += nums[i];',
            '    printf("%d %d\\n", n, sum);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '6 108', '"6 108"'),
    },
    {
        partNumber: 9,
        title:      'Part 9 — Null-Terminated C Strings (char[], strlen, strcmp)',
        lines: [
            '// part 9/45: create char word[] = "systems";',
            '// uppercase its first letter (word[0] = \'S\') and print word and strlen(word) ("Systems 7")',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <string.h>',
            '',
            'int main(void) {',
            '    char word[] = "systems";',
            '    word[0] = \'S\';',
            '    printf("%s %zu\\n", word, strlen(word));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'Systems 7', '"Systems 7"'),
    },
    {
        partNumber: 10,
        title:      'Part 10 — Preprocessor: #define Constants & Function-Like Macros',
        lines: [
            '// part 10/45: define #define MAX(a, b) ((a) > (b) ? (a) : (b))',
            '// and #define SQUARE(x) ((x) * (x)) — parenthesize args to avoid precedence bugs!',
            '// print MAX(12, 27) and SQUARE(3 + 2) ("27 25")',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#define MAX(a, b) ((a) > (b) ? (a) : (b))',
            '#define SQUARE(x) ((x) * (x))',
            '',
            'int main(void) {',
            '    printf("%d %d\\n", MAX(12, 27), SQUARE(3 + 2));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '27 25', '"27 25"'),
    },

    // ── PHASE 2: POINTERS, MEMORY & STRUCTS (Parts 11–20) ────────────────────
    {
        partNumber: 11,
        title:      'Part 11 — Pointers Basics (&, *) & Mutating via Pointer',
        lines: [
            '// part 11/45: write void swap(int *a, int *b) that swaps two ints through pointers',
            '// start with int x = 10, y = 99; call swap(&x, &y); and print "99 10"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'void swap(int *a, int *b) {',
            '    int tmp = *a;',
            '    *a = *b;',
            '    *b = tmp;',
            '}',
            '',
            'int main(void) {',
            '    int x = 10, y = 99;',
            '    swap(&x, &y);',
            '    printf("%d %d\\n", x, y);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '99 10', '"99 10"'),
    },
    {
        partNumber: 12,
        title:      'Part 12 — Pointer Arithmetic & Array Decay (*(p + i))',
        lines: [
            '// part 12/45: given int arr[] = {5, 10, 15, 20}; and int *p = arr;',
            '// sum the array using pointer arithmetic *(p + i) and print 50',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int arr[] = {5, 10, 15, 20};',
            '    int *p = arr;',
            '    int total = 0;',
            '    for (int i = 0; i < 4; i++) {',
            '        total += *(p + i);',
            '    }',
            '    printf("%d\\n", total);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '50', '50'),
    },
    {
        partNumber: 13,
        title:      'Part 13 — const Correctness & Pointer-to-Pointer',
        lines: [
            '// part 13/45: write int sum_const(const int *arr, int n) taking a read-only pointer',
            '// also use int **pp = &p to read *(*pp); print sum_const({2,4,6}, 3) and **pp ("12 42")',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int sum_const(const int *arr, int n) {',
            '    int s = 0;',
            '    for (int i = 0; i < n; i++) s += arr[i];',
            '    return s;',
            '}',
            '',
            'int main(void) {',
            '    int vals[] = {2, 4, 6};',
            '    int v = 42;',
            '    int *p = &v;',
            '    int **pp = &p;',
            '    printf("%d %d\\n", sum_const(vals, 3), **pp);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '12 42', '"12 42"'),
    },
    {
        partNumber: 14,
        title:      'Part 14 — struct, typedef & Member Access (. and ->)',
        lines: [
            '// part 14/45: define typedef struct { int hp; int gold; } Player;',
            '// write void reward(Player *p, int g) { p->gold += g; }',
            '// create Player hero = {100, 5}; call reward(&hero, 25); print "100 30"',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef struct {',
            '    int hp;',
            '    int gold;',
            '} Player;',
            '',
            'void reward(Player *p, int g) {',
            '    p->gold += g;',
            '}',
            '',
            'int main(void) {',
            '    Player hero = { .hp = 100, .gold = 5 };',
            '    reward(&hero, 25);',
            '    printf("%d %d\\n", hero.hp, hero.gold);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '100 30', '"100 30"'),
    },
    {
        partNumber: 15,
        title:      'Part 15 — enum & Finite State Machines',
        lines: [
            '// part 15/45: define typedef enum { IDLE, RUNNING, DONE } State;',
            '// transition state IDLE -> RUNNING -> DONE with a switch and print "DONE 2"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef enum { IDLE, RUNNING, DONE } State;',
            '',
            'State step(State s) {',
            '    switch (s) {',
            '        case IDLE:    return RUNNING;',
            '        case RUNNING: return DONE;',
            '        default:      return DONE;',
            '    }',
            '}',
            '',
            'int main(void) {',
            '    State s = IDLE;',
            '    s = step(step(s));',
            '    printf("%s %d\\n", s == DONE ? "DONE" : "OTHER", s);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'DONE 2', '"DONE 2"'),
    },
    {
        partNumber: 16,
        title:      'Part 16 — union & Tagged Unions (Sum Types in C)',
        lines: [
            '// part 16/45: build a tagged Value struct with enum Tag { TAG_INT, TAG_FLOAT }',
            '// and union { int i; double f; } as; print an int (42) and float (3.50) ("42 3.50")',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef enum { TAG_INT, TAG_FLOAT } Tag;',
            'typedef struct {',
            '    Tag tag;',
            '    union { int i; double f; } as;',
            '} Value;',
            '',
            'int main(void) {',
            '    Value a = { .tag = TAG_INT, .as = { .i = 42 } };',
            '    Value b = { .tag = TAG_FLOAT, .as = { .f = 3.5 } };',
            '    printf("%d %.2f\\n", a.as.i, b.as.f);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '42 3.50', '"42 3.50"'),
    },
    {
        partNumber: 17,
        title:      'Part 17 — Dynamic Heap Memory (malloc, calloc, free)',
        lines: [
            '// part 17/45: allocate int *arr = (int *)calloc(4, sizeof(int));',
            '// set arr[i] = (i + 1) * 10, sum them, free(arr), and print 100',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdlib.h>',
            '',
            'int main(void) {',
            '    int *arr = (int *)calloc(4, sizeof(int));',
            '    if (!arr) return 1;',
            '    int sum = 0;',
            '    for (int i = 0; i < 4; i++) {',
            '        arr[i] = (i + 1) * 10;',
            '        sum += arr[i];',
            '    }',
            '    free(arr);',
            '    printf("%d\\n", sum);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '100', '100'),
    },
    {
        partNumber: 18,
        title:      'Part 18 — Resizable Buffers with realloc (Dynamic Vector)',
        lines: [
            '// part 18/45: start with cap = 2, malloc 2 ints, push 10, 20, then grow via realloc',
            '// to cap = 4 and push 30, 40; print count and sum ("4 100") and free(data)',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdlib.h>',
            '',
            'int main(void) {',
            '    int cap = 2, len = 0;',
            '    int *data = (int *)malloc(cap * sizeof(int));',
            '    for (int v = 10; v <= 40; v += 10) {',
            '        if (len == cap) {',
            '            cap *= 2;',
            '            data = (int *)realloc(data, cap * sizeof(int));',
            '        }',
            '        data[len++] = v;',
            '    }',
            '    int sum = 0;',
            '    for (int i = 0; i < len; i++) sum += data[i];',
            '    free(data);',
            '    printf("%d %d\\n", len, sum);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '4 100', '"4 100"'),
    },
    {
        partNumber: 19,
        title:      'Part 19 — static Local Variables & Storage Duration',
        lines: [
            '// part 19/45: write int next_id(void) using static int counter = 0; return ++counter;',
            '// call it three times and print "1 2 3"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int next_id(void) {',
            '    static int counter = 0;',
            '    return ++counter;',
            '}',
            '',
            'int main(void) {',
            '    int a = next_id();',
            '    int b = next_id();',
            '    int c = next_id();',
            '    printf("%d %d %d\\n", a, b, c);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '1 2 3', '"1 2 3"'),
    },
    {
        partNumber: 20,
        title:      'Part 20 — Bitwise Operators, Flags & Bitmasks',
        lines: [
            '// part 20/45: define FLAG_READ=1, FLAG_WRITE=2, FLAG_EXEC=4',
            '// set READ|WRITE, toggle EXEC with ^, clear WRITE with & ~FLAG_WRITE',
            '// print final flags value (5 = READ|EXEC)',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#define FLAG_READ  (1u << 0)',
            '#define FLAG_WRITE (1u << 1)',
            '#define FLAG_EXEC  (1u << 2)',
            '',
            'int main(void) {',
            '    unsigned int flags = FLAG_READ | FLAG_WRITE;',
            '    flags ^= FLAG_EXEC;',
            '    flags &= ~FLAG_WRITE;',
            '    printf("%u\\n", flags);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '5', '5'),
    },

    // ── PHASE 3: INTERMEDIATE & SYSTEMS C (Parts 21–28) ──────────────────────
    {
        partNumber: 21,
        title:      'Part 21 — Fixed-Width Integers (stdint.h) & Byte Packing',
        lines: [
            '// part 21/45: pack four uint8_t bytes (0xDE, 0xAD, 0xBE, 0xEF) into a uint32_t',
            '// using shifts and bitwise OR, then print "deadbeef" with printf("%08x\\n", word)',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdint.h>',
            '',
            'int main(void) {',
            '    uint8_t b0 = 0xDE, b1 = 0xAD, b2 = 0xBE, b3 = 0xEF;',
            '    uint32_t word = ((uint32_t)b0 << 24) | ((uint32_t)b1 << 16)',
            '                  | ((uint32_t)b2 << 8)  | (uint32_t)b3;',
            '    printf("%08x\\n", word);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'deadbeef', '"deadbeef"'),
    },
    {
        partNumber: 22,
        title:      'Part 22 — Function Pointers & Higher-Order Callbacks',
        lines: [
            '// part 22/45: define typedef int (*BinOp)(int, int); and int apply(int a, int b, BinOp op)',
            '// pass add and mul callbacks on (6, 7) and print "13 42"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef int (*BinOp)(int, int);',
            'int add(int a, int b) { return a + b; }',
            'int mul(int a, int b) { return a * b; }',
            'int apply(int a, int b, BinOp op) { return op(a, b); }',
            '',
            'int main(void) {',
            '    printf("%d %d\\n", apply(6, 7, add), apply(6, 7, mul));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '13 42', '"13 42"'),
    },
    {
        partNumber: 23,
        title:      'Part 23 — void * Generic Pointers & memcpy',
        lines: [
            '// part 23/45: write void copy_buf(void *dst, const void *src, size_t n) using memcpy',
            '// copy "kernel" into char out[16] and print "kernel"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <string.h>',
            '',
            'void copy_buf(void *dst, const void *src, size_t n) {',
            '    memcpy(dst, src, n);',
            '}',
            '',
            'int main(void) {',
            '    char out[16];',
            '    copy_buf(out, "kernel", 7);',
            '    printf("%s\\n", out);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'kernel', '"kernel"'),
    },
    {
        partNumber: 24,
        title:      'Part 24 — Struct Vtables: Runtime Polymorphism in Pure C',
        lines: [
            '// part 24/45: create struct Shape { int w; int h; int (*area)(struct Shape *); };',
            '// attach rect_area (w*h) and tri_area (w*h/2) function pointers; print areas for (6,4) ("24 12")',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef struct Shape {',
            '    int w;',
            '    int h;',
            '    int (*area)(struct Shape *self);',
            '} Shape;',
            '',
            'int rect_area(Shape *s) { return s->w * s->h; }',
            'int tri_area(Shape *s)  { return (s->w * s->h) / 2; }',
            '',
            'int main(void) {',
            '    Shape r = { 6, 4, rect_area };',
            '    Shape t = { 6, 4, tri_area };',
            '    printf("%d %d\\n", r.area(&r), t.area(&t));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '24 12', '"24 12"'),
    },
    {
        partNumber: 25,
        title:      'Part 25 — Singly Linked List on the Heap',
        lines: [
            '// part 25/45: build Node { int val; struct Node *next; } and push 10, 20, 30 at head',
            '// walk the list summing values (60), free every node, and print 60',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdlib.h>',
            '',
            'typedef struct Node {',
            '    int val;',
            '    struct Node *next;',
            '} Node;',
            '',
            'Node *push_front(Node *head, int v) {',
            '    Node *n = (Node *)malloc(sizeof(Node));',
            '    n->val = v;',
            '    n->next = head;',
            '    return n;',
            '}',
            '',
            'int main(void) {',
            '    Node *head = NULL;',
            '    head = push_front(head, 10);',
            '    head = push_front(head, 20);',
            '    head = push_front(head, 30);',
            '    int sum = 0;',
            '    for (Node *cur = head; cur != NULL; ) {',
            '        sum += cur->val;',
            '        Node *next = cur->next;',
            '        free(cur);',
            '        cur = next;',
            '    }',
            '    printf("%d\\n", sum);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '60', '60'),
    },
    {
        partNumber: 26,
        title:      'Part 26 — Arena (Bump) Allocator in Pure C',
        lines: [
            '// part 26/45: implement Arena { uint8_t buf[64]; size_t offset; }',
            '// bump-allocate 16 bytes then 24 bytes (aligned to 8), print offset (40), then reset to 0 ("40 0")',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdint.h>',
            '',
            'typedef struct {',
            '    uint8_t buf[64];',
            '    size_t offset;',
            '} Arena;',
            '',
            'uint8_t *arena_alloc(Arena *a, size_t size) {',
            '    size_t aligned = (size + 7) & ~7u;',
            '    if (a->offset + aligned > 64) return NULL;',
            '    uint8_t *ptr = &a->buf[a->offset];',
            '    a->offset += aligned;',
            '    return ptr;',
            '}',
            '',
            'int main(void) {',
            '    Arena a = { .offset = 0 };',
            '    arena_alloc(&a, 16);',
            '    arena_alloc(&a, 24);',
            '    size_t used = a.offset;',
            '    a.offset = 0;',
            '    printf("%zu %zu\\n", used, a.offset);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '40 0', '"40 0"'),
    },
    {
        partNumber: 27,
        title:      'Part 27 — Ring Buffer (Circular Queue) with Power-of-Two Masking',
        lines: [
            '// part 27/45: build RingBuf with capacity 4 (mask = 3), head, tail, count',
            '// push 10, 20, 30, pop 10, push 40, 50 (wrapping around!) and print remaining pop order "20 30 40 50"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#define RB_CAP 4',
            '#define RB_MASK (RB_CAP - 1)',
            '',
            'typedef struct { int data[RB_CAP]; int head; int tail; int count; } RingBuf;',
            '',
            'void rb_push(RingBuf *r, int v) {',
            '    if (r->count == RB_CAP) return;',
            '    r->data[r->tail] = v;',
            '    r->tail = (r->tail + 1) & RB_MASK;',
            '    r->count++;',
            '}',
            'int rb_pop(RingBuf *r) {',
            '    int v = r->data[r->head];',
            '    r->head = (r->head + 1) & RB_MASK;',
            '    r->count--;',
            '    return v;',
            '}',
            '',
            'int main(void) {',
            '    RingBuf rb = { .head = 0, .tail = 0, .count = 0 };',
            '    rb_push(&rb, 10); rb_push(&rb, 20); rb_push(&rb, 30);',
            '    rb_pop(&rb);',
            '    rb_push(&rb, 40); rb_push(&rb, 50);',
            '    printf("%d %d %d %d\\n", rb_pop(&rb), rb_pop(&rb), rb_pop(&rb), rb_pop(&rb));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '20 30 40 50', '"20 30 40 50"'),
    },
    {
        partNumber: 28,
        title:      'Part 28 — Open-Addressing Hash Table (Linear Probing)',
        lines: [
            '// part 28/45: implement an 8-slot open-addressing int->int hash table (keys > 0)',
            '// insert (5 -> 500) and (13 -> 1300) which collide mod 8; look up both and print "500 1300"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#define CAP 8',
            '',
            'typedef struct { int keys[CAP]; int vals[CAP]; } Table;',
            '',
            'void ht_put(Table *t, int k, int v) {',
            '    int idx = k & (CAP - 1);',
            '    while (t->keys[idx] != 0 && t->keys[idx] != k) idx = (idx + 1) & (CAP - 1);',
            '    t->keys[idx] = k;',
            '    t->vals[idx] = v;',
            '}',
            'int ht_get(Table *t, int k) {',
            '    int idx = k & (CAP - 1);',
            '    while (t->keys[idx] != 0) {',
            '        if (t->keys[idx] == k) return t->vals[idx];',
            '        idx = (idx + 1) & (CAP - 1);',
            '    }',
            '    return -1;',
            '}',
            '',
            'int main(void) {',
            '    Table t = {0};',
            '    ht_put(&t, 5, 500);',
            '    ht_put(&t, 13, 1300);',
            '    printf("%d %d\\n", ht_get(&t, 5), ht_get(&t, 13));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '500 1300', '"500 1300"'),
    },

    // ── PHASE 4: UNDEFINED BEHAVIOR & DEFENSIVE C (Parts 29–34) ──────────────
    {
        partNumber: 29,
        title:      'Part 29 — UB: Signed Overflow vs Unsigned Wrap-Around',
        lines: [
            '// part 29/45: signed int overflow (INT_MAX + 1) is UNDEFINED BEHAVIOR in C!',
            '// 1) Check safely before adding: safe_add(INT_MAX, 1) detects overflow -> returns 0',
            '// 2) Unsigned uint32_t wraps cleanly modulo 2^32: (uint32_t)0xFFFFFFFFu + 1u == 0',
            '// print "overflow 0"',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdint.h>',
            '#include <limits.h>',
            '',
            'int will_overflow_add(int a, int b) {',
            '    return (b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b);',
            '}',
            '',
            'int main(void) {',
            '    int ov = will_overflow_add(INT_MAX, 1);',
            '    uint32_t u = 0xFFFFFFFFu;',
            '    u += 1u;',
            '    printf("%s %u\\n", ov ? "overflow" : "ok", u);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'overflow 0', '"overflow 0"'),
    },
    {
        partNumber: 30,
        title:      'Part 30 — UB: Strict Aliasing & Safe Type Punning via memcpy',
        lines: [
            '// part 30/45: casting *(uint32_t*)&f violates C strict aliasing (UB)!',
            '// The standard, zero-overhead way is memcpy(&bits, &f, sizeof(bits)).',
            '// Inspect IEEE-754 bits of float f = 1.0f; print "0x3f800000"',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdint.h>',
            '#include <string.h>',
            '',
            'int main(void) {',
            '    float f = 1.0f;',
            '    uint32_t bits = 0;',
            '    memcpy(&bits, &f, sizeof(bits));',
            '    printf("0x%08x\\n", bits);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '0x3f800000', '"0x3f800000"'),
    },
    {
        partNumber: 31,
        title:      'Part 31 — UB: Shift Width Bounds & Safe Unsigned Bit Rotation',
        lines: [
            '// part 31/45: shifting by >= 32 or shifting negative ints is UB in C!',
            '// Implement safe rotl32(uint32_t x, unsigned int r) masking r &= 31u and avoiding shift by 32.',
            '// Print rotl32(0x80000001u, 1) as hex ("00000003")',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdint.h>',
            '',
            'uint32_t rotl32(uint32_t x, unsigned int r) {',
            '    r &= 31u;',
            '    if (r == 0u) return x;',
            '    return (x << r) | (x >> (32u - r));',
            '}',
            '',
            'int main(void) {',
            '    printf("%08x\\n", rotl32(0x80000001u, 1));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '00000003', '"00000003"'),
    },
    {
        partNumber: 32,
        title:      'Part 32 — UB: Buffer Overflows & Safe Bounded Formatting (snprintf)',
        lines: [
            '// part 32/45: writing past a stack array is UB (stack smashing)!',
            '// Use snprintf(buf, sizeof(buf), "%s-%d", "adventure", 42) into char buf[8]',
            '// so output safely truncates with null terminator; print buf ("adventu")',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    char buf[8];',
            '    snprintf(buf, sizeof(buf), "%s-%d", "adventure", 42);',
            '    printf("%s\\n", buf);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'adventu', '"adventu"'),
    },
    {
        partNumber: 33,
        title:      'Part 33 — UB: Dangling Pointers, Use-After-Free & NULL Hygiene',
        lines: [
            '// part 33/45: dereferencing a freed pointer is Use-After-Free UB (caught by ASan!).',
            '// Allocate int *p = malloc(sizeof(int)), set *p = 77, save val = *p, free(p),',
            '// immediately set p = NULL, then verify (p == NULL) and print "77 safe"',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdlib.h>',
            '',
            'int main(void) {',
            '    int *p = (int *)malloc(sizeof(int));',
            '    if (!p) return 1;',
            '    *p = 77;',
            '    int val = *p;',
            '    free(p);',
            '    p = NULL;',
            '    printf("%d %s\\n", val, p == NULL ? "safe" : "dangling");',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '77 safe', '"77 safe"'),
    },
    {
        partNumber: 34,
        title:      'Part 34 — UB: Sequence Points & Deterministic Evaluation Order',
        lines: [
            '// part 34/45: expressions like `i = i++ + ++i` modify `i` twice unsequenced -> UB!',
            '// Rewrite cleanly with explicit statements: start i = 5, int a = i; i++; int b = ++i;',
            '// print a + b and final i ("12 7")',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int i = 5;',
            '    int a = i;',
            '    i++;',
            '    int b = ++i;',
            '    printf("%d %d\\n", a + b, i);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '12 7', '"12 7"'),
    },

    // ── PHASE 5: INLINE ASSEMBLY WRITTEN INSIDE C (Parts 35–40) ──────────────
    {
        partNumber: 35,
        title:      'Part 35 — Inline ASM in C: Basic __asm__ Addition & Constraints',
        lines: [
            '// part 35/45: write GCC/Clang extended inline assembly inside C!',
            '// Given int a = 19, b = 23, sum = 0; use __asm__ volatile with "=r"(sum) and "r"(a), "r"(b)',
            '// to compute sum = a + b in %%eax and print 42',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int a = 19, b = 23, sum = 0;',
            '    __asm__ volatile (',
            '        "movl %1, %%eax\\n\\t"',
            '        "addl %2, %%eax\\n\\t"',
            '        "movl %%eax, %0"',
            '        : "=r"(sum)',
            '        : "r"(a), "r"(b)',
            '        : "eax"',
            '    );',
            '    printf("%d\\n", sum);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '42', '42'),
    },
    {
        partNumber: 36,
        title:      'Part 36 — Inline ASM in C: Read-Write "+r" & Hardware xchg Swap',
        lines: [
            '// part 36/45: use inline assembly xchgl %0, %1 with read-write constraints "+r"(x), "+r"(y)',
            '// to swap int x = 111, y = 222 directly in CPU registers, then print "222 111"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int x = 111, y = 222;',
            '    __asm__ volatile (',
            '        "xchgl %0, %1"',
            '        : "+r"(x), "+r"(y)',
            '    );',
            '    printf("%d %d\\n", x, y);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '222 111', '"222 111"'),
    },
    {
        partNumber: 37,
        title:      'Part 37 — Inline ASM in C: Named Operands (%[out], %[val]) & Shifts',
        lines: [
            '// part 37/45: use named inline asm operands [out] "=r"(res) and [val] "r"(n)',
            '// compute (n * 8) + n == n * 9 using shll $3 and addl for n = 7, then print 63',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    int n = 7, res = 0;',
            '    __asm__ volatile (',
            '        "movl %[val], %%eax\\n\\t"',
            '        "shll $3, %%eax\\n\\t"',
            '        "addl %[val], %%eax\\n\\t"',
            '        "movl %%eax, %[out]"',
            '        : [out] "=r"(res)',
            '        : [val] "r"(n)',
            '        : "eax"',
            '    );',
            '    printf("%d\\n", res);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '63', '63'),
    },
    {
        partNumber: 38,
        title:      'Part 38 — Inline ASM in C: Hardware bswap & popcnt Instructions',
        lines: [
            '// part 38/45: use inline asm bswapl to reverse byte order of uint32_t v = 0x12345678u -> 78563412',
            '// and popcntl to count set bits of 0x00FF0F0Fu (16); print "78563412 16"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdint.h>',
            '',
            'int main(void) {',
            '    uint32_t v = 0x12345678u;',
            '    __asm__ volatile ("bswapl %0" : "+r"(v));',
            '    uint32_t mask = 0x00FF0F0Fu, bits = 0;',
            '    __asm__ volatile ("popcntl %1, %0" : "=r"(bits) : "r"(mask));',
            '    printf("%08x %u\\n", v, bits);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '78563412 16', '"78563412 16"'),
    },
    {
        partNumber: 39,
        title:      'Part 39 — Inline ASM in C: Branchless Max via cmpl + cmovgl',
        lines: [
            '// part 39/45: avoid branch mispredictions! Use cmpl + cmovgl in inline asm',
            '// to compute branchless_max(int a, int b) and print branchless_max(14, 55) & (-3, -9) ("55 -3")',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int branchless_max(int a, int b) {',
            '    int res = a;',
            '    __asm__ volatile (',
            '        "cmpl %1, %2\\n\\t"',
            '        "cmovgl %2, %0"',
            '        : "+r"(res)',
            '        : "r"(a), "r"(b)',
            '        : "cc"',
            '    );',
            '    return res;',
            '}',
            '',
            'int main(void) {',
            '    printf("%d %d\\n", branchless_max(14, 55), branchless_max(-3, -9));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '55 -3', '"55 -3"'),
    },
    {
        partNumber: 40,
        title:      'Part 40 — Inline ASM in C: volatile & Compiler Memory Barriers',
        lines: [
            '// part 40/45: `__asm__ volatile("" ::: "memory");` prevents the compiler from',
            '// reordering loads/stores across the barrier (used in Linux kernel & lock-free code).',
            '// Update payload = 9001, emit the memory barrier, set ready = 1, and print "9001 1"',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'int main(void) {',
            '    volatile int payload = 0;',
            '    volatile int ready = 0;',
            '    payload = 9001;',
            '    __asm__ volatile ("" ::: "memory");',
            '    ready = 1;',
            '    printf("%d %d\\n", payload, ready);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '9001 1', '"9001 1"'),
    },

    // ── PHASE 6: COMPLEX C PROJECTS & MINI-SYSTEMS (Parts 41–45) ─────────────
    {
        partNumber: 41,
        title:      'Part 41 — Complex Project: Dynamic String Builder (StrBuf)',
        lines: [
            '// part 41/45: build StrBuf { char *data; size_t len; size_t cap; } with realloc growth',
            '// append "C", "+", "ASM", "=Systems", print the string & length ("C+ASM=Systems 13"), and free',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <stdlib.h>',
            '#include <string.h>',
            '',
            'typedef struct { char *data; size_t len; size_t cap; } StrBuf;',
            '',
            'void sb_init(StrBuf *sb) {',
            '    sb->cap = 8; sb->len = 0;',
            '    sb->data = (char *)malloc(sb->cap);',
            '    sb->data[0] = \'\\0\';',
            '}',
            'void sb_append(StrBuf *sb, const char *s) {',
            '    size_t n = strlen(s);',
            '    while (sb->len + n + 1 > sb->cap) {',
            '        sb->cap *= 2;',
            '        sb->data = (char *)realloc(sb->data, sb->cap);',
            '    }',
            '    memcpy(sb->data + sb->len, s, n + 1);',
            '    sb->len += n;',
            '}',
            '',
            'int main(void) {',
            '    StrBuf sb; sb_init(&sb);',
            '    sb_append(&sb, "C"); sb_append(&sb, "+");',
            '    sb_append(&sb, "ASM"); sb_append(&sb, "=Systems");',
            '    printf("%s %zu\\n", sb.data, sb.len);',
            '    free(sb.data);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === 'C+ASM=Systems 13', '"C+ASM=Systems 13"'),
    },
    {
        partNumber: 42,
        title:      'Part 42 — Complex Project: Reverse Polish Notation (RPN) Calculator',
        lines: [
            '// part 42/45: parse & evaluate an RPN string "3 4 + 2 * 7 -" using a stack',
            '// (3 + 4) * 2 - 7 = 7; print 7',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#include <ctype.h>',
            '',
            'int eval_rpn(const char *expr) {',
            '    int stack[32]; int sp = 0;',
            '    for (int i = 0; expr[i] != \'\\0\'; i++) {',
            '        char c = expr[i];',
            '        if (c == \' \') continue;',
            '        if (isdigit(c)) { stack[sp++] = c - \'0\'; }',
            '        else {',
            '            int b = stack[--sp]; int a = stack[--sp];',
            '            if (c == \'+\') stack[sp++] = a + b;',
            '            else if (c == \'-\') stack[sp++] = a - b;',
            '            else if (c == \'*\') stack[sp++] = a * b;',
            '            else if (c == \'/\') stack[sp++] = a / b;',
            '        }',
            '    }',
            '    return stack[0];',
            '}',
            '',
            'int main(void) {',
            '    printf("%d\\n", eval_rpn("3 4 + 2 * 7 -"));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '7', '7'),
    },
    {
        partNumber: 43,
        title:      'Part 43 — Complex Project: Mini Stack-Based Bytecode VM',
        lines: [
            '// part 43/45: build a bytecode VM with opcodes OP_PUSH, OP_ADD, OP_MUL, OP_HALT',
            '// run program [OP_PUSH, 6, OP_PUSH, 7, OP_MUL, OP_PUSH, 8, OP_ADD, OP_HALT] and print 50',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef enum { OP_PUSH = 1, OP_ADD, OP_MUL, OP_HALT } Op;',
            '',
            'int run_vm(const int *code) {',
            '    int stack[32]; int sp = 0; int ip = 0;',
            '    while (1) {',
            '        switch (code[ip++]) {',
            '            case OP_PUSH: stack[sp++] = code[ip++]; break;',
            '            case OP_ADD:  { int b = stack[--sp]; stack[sp - 1] += b; break; }',
            '            case OP_MUL:  { int b = stack[--sp]; stack[sp - 1] *= b; break; }',
            '            case OP_HALT: return stack[sp - 1];',
            '        }',
            '    }',
            '}',
            '',
            'int main(void) {',
            '    int prog[] = { OP_PUSH, 6, OP_PUSH, 7, OP_MUL, OP_PUSH, 8, OP_ADD, OP_HALT };',
            '    printf("%d\\n", run_vm(prog));',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '50', '50'),
    },
    {
        partNumber: 44,
        title:      'Part 44 — Complex Project: O(1) Free-List Block Pool Allocator',
        lines: [
            '// part 44/45: build a fixed-size pool of 4 slots backed by an intrusive free-list index array',
            '// alloc 3 slots (0,1,2), free slot 1, then next alloc MUST recycle slot 1! Print "0 1 2 -> 1"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '#define POOL_N 4',
            '',
            'typedef struct { int next_free[POOL_N]; int free_head; } Pool;',
            '',
            'void pool_init(Pool *p) {',
            '    for (int i = 0; i < POOL_N - 1; i++) p->next_free[i] = i + 1;',
            '    p->next_free[POOL_N - 1] = -1;',
            '    p->free_head = 0;',
            '}',
            'int pool_alloc(Pool *p) {',
            '    if (p->free_head == -1) return -1;',
            '    int idx = p->free_head;',
            '    p->free_head = p->next_free[idx];',
            '    return idx;',
            '}',
            'void pool_free(Pool *p, int idx) {',
            '    p->next_free[idx] = p->free_head;',
            '    p->free_head = idx;',
            '}',
            '',
            'int main(void) {',
            '    Pool pool; pool_init(&pool);',
            '    int a = pool_alloc(&pool), b = pool_alloc(&pool), c = pool_alloc(&pool);',
            '    pool_free(&pool, b);',
            '    int d = pool_alloc(&pool);',
            '    printf("%d %d %d -> %d\\n", a, b, c, d);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '0 1 2 -> 1', '"0 1 2 -> 1"'),
    },
    {
        partNumber: 45,
        title:      'Part 45 — Complex Project: Data-Oriented SoA Physics + Inline ASM Step',
        lines: [
            '// part 45/45: Structure-of-Arrays (SoA) World { int x[3]; int vx[3]; } with inline asm tick!',
            '// Start x={0, 10, 20}, vx={5, -2, 3}; step 4 ticks using __asm__ addl; print "20 2 32"',
            '// hit ctrl + e at the end of your function to evaluate',
            '',
        ],
        hint: [
            '#include <stdio.h>',
            '',
            'typedef struct {',
            '    int x[3];',
            '    int vx[3];',
            '} World;',
            '',
            'void tick_world(World *w) {',
            '    for (int i = 0; i < 3; i++) {',
            '        int pos = w->x[i];',
            '        int vel = w->vx[i];',
            '        __asm__ volatile ("addl %1, %0" : "+r"(pos) : "r"(vel));',
            '        w->x[i] = pos;',
            '    }',
            '}',
            '',
            'int main(void) {',
            '    World w = { .x = {0, 10, 20}, .vx = {5, -2, 3} };',
            '    for (int t = 0; t < 4; t++) tick_world(&w);',
            '    printf("%d %d %d\\n", w.x[0], w.x[1], w.x[2]);',
            '    return 0;',
            '}',
        ].join('\n'),
        validate: expectOutput((out) => out === '20 2 32', '"20 2 32"'),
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

// Returns the initial buffer lines when the C course opens for the first time.
function getInitialLines() {
    currentStepIndex = 0;
    courseStarted    = true;
    return [...C_COURSE_STEPS[0].lines];
}

// Returns whether the course session has already been initialized in this page load.
function isStarted() {
    return courseStarted;
}

// Returns the total number of numbered lesson parts (45).
function getTotalParts() {
    return C_COURSE_STEPS.length - 1;
}

// Advances to the next lesson step when the learner runs `:next` in PseudoVimim.
function nextStep() {
    if (currentStepIndex < C_COURSE_STEPS.length - 1) {
        currentStepIndex++;
        getPartStat(currentStepIndex);
        return {
            advanced: true,
            lines:    [...C_COURSE_STEPS[currentStepIndex].lines],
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
            lines:    [...C_COURSE_STEPS[currentStepIndex].lines],
        };
    }
    return {
        advanced: false,
        lines:    null,
    };
}

// Jumps directly to a specific lesson part number (`:part 1` .. `:part 45`).
function goToPart(partNum) {
    const idx = parseInt(partNum, 10);
    if (!Number.isNaN(idx) && idx >= 0 && idx < C_COURSE_STEPS.length) {
        currentStepIndex = idx;
        getPartStat(currentStepIndex);
        return {
            advanced: true,
            lines:    [...C_COURSE_STEPS[currentStepIndex].lines],
        };
    }
    return {
        advanced: false,
        lines:    null,
    };
}

// Restarts the entire C course from Part 0 and resets all progress, hints, and error counters.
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
        lines:    [...C_COURSE_STEPS[0].lines],
    };
}

// Formats or validates a Ctrl+E evaluation result and updates error/completion counters for `:score`.
function formatEvalResult(evalResult) {
    if (!evalResult) {
        return evalResult;
    }
    const step   = C_COURSE_STEPS[currentStepIndex];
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
    const step     = C_COURSE_STEPS[currentStepIndex];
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

// Builds `{ title, lines, highlight }` for the right vertical split buffer displaying mastery progress across all 45 parts.
function getScoreSplitData() {
    const totalParts = C_COURSE_STEPS.length - 1;
    let completedCount = 0;
    let perfectCount   = 0;

    // Build a compact 9-row grid of the 45 parts (5 parts per row)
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

    const activeStep = C_COURSE_STEPS[currentStepIndex];
    const activeStat = getPartStat(currentStepIndex);
    const isPerfect  = totalHintsUsed === 0 && totalErrors === 0;

    const summaryLines = [
        '═════ C & Systems Mastery Score ═════',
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
        title:     `score — c (${totalParts} parts)`,
        lines:     summaryLines,
        highlight: false,
    };
}

// Configures the terminal for C course mode (`?course=c`) and opens PseudoVimim.
function setupTerminal(termContext) {
    const { commands, virtualFiles, termShell, printLine, scrollBottom } = termContext;

    // Keep only the C course file (`main.c`) in the virtual directory so `ls` shows only it
    for (const key of Object.keys(virtualFiles)) {
        delete virtualFiles[key];
    }
    virtualFiles[C_COURSE_FILENAME] = C_COURSE_STEPS[currentStepIndex].lines.join('\n');

    // Launches or resumes the PseudoVimim editor on the C course buffer.
    function openCourseEditor() {
        termShell.classList.add('hidden');
        window.PseudoVimim.open(
            C_COURSE_FILENAME,
            virtualFiles,
            (exitMsg) => {
                termShell.classList.remove('hidden');
                if (exitMsg) {
                    printLine(exitMsg);
                }
                scrollBottom();
            },
            { course: window.CCourse }
        );
    }

    // In the C course terminal, `help` lists `learn c` and resize shortcuts
    commands.help = function () {
        return [
            'Available commands:',
            '  learn c           Return to the PseudoVimim C course',
            '  + / -             Increase or reduce terminal & font size (or Ctrl++ / Ctrl+-)',
            '  :font <8-36>      Set font size in px (e.g. :font 14) or :font show / :font reset',
            '',
        ];
    };

    // Typing `learn c` returns the learner to the PseudoVimim C course
    commands.learn = function (args) {
        if (!args[0] || args[0].toLowerCase() !== 'c') {
            return ['Usage: learn c'];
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

window.CCourse = {
    filename:          C_COURSE_FILENAME,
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
