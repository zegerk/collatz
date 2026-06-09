/**
 * OEIS formula generators.
 *
 * For sequences with a closed form or simple recurrence we can synthesise as
 * many terms as the path slider asks for, instead of being limited to the short
 * bundled term lists in `oeisData.ts`. Each generator returns up to `count` seed
 * values that are all > 1 (the trajectory engine ignores 0 and 1).
 *
 * This module is imported by BOTH the UI (to know which ids are formula-backed
 * and their safe maximums) and the compute worker (to actually generate seeds),
 * so it intentionally has no dependency on the larger `oeisData.ts` term tables.
 */

// Indexed closed-form generator: term(i) for i = startI, startI+1, ...
function indexed(count: number, term: (i: bigint) => bigint, startI = 0): bigint[] {
  const out: bigint[] = [];
  for (let i = startI; out.length < count; i++) {
    const v = term(BigInt(i));
    if (v > 1n) out.push(v);
  }
  return out;
}

// Linear-recurrence generator from initial values, summing the given lookback
// coefficients (most-recent first). Initial values are emitted too (when > 1).
function recurrence(count: number, init: bigint[], coeffs: bigint[]): bigint[] {
  const hist = [...init];
  const out: bigint[] = [];
  for (const v of init) {
    if (out.length >= count) return out;
    if (v > 1n) out.push(v);
  }
  while (out.length < count) {
    let next = 0n;
    for (let k = 0; k < coeffs.length; k++) {
      next += coeffs[k] * hist[hist.length - 1 - k];
    }
    hist.push(next);
    if (next > 1n) out.push(next);
  }
  return out;
}

function primes(count: number): bigint[] {
  const out: bigint[] = [];
  let n = 2;
  while (out.length < count) {
    let isPrime = true;
    for (let d = 2; d * d <= n; d++) {
      if (n % d === 0) { isPrime = false; break; }
    }
    if (isPrime) out.push(BigInt(n));
    n++;
  }
  return out;
}

export const OEIS_GENERATORS: Record<string, (count: number) => bigint[]> = {
  // --- Linear / polynomial (cheap, can produce many paths) ---
  A000027: (c) => indexed(c, (i) => i),                              // naturals
  A005408: (c) => indexed(c, (i) => 2n * i + 1n),                    // odd numbers
  A005843: (c) => indexed(c, (i) => 2n * i),                         // even numbers
  A008585: (c) => indexed(c, (i) => 3n * i),                         // multiples of 3
  A016945: (c) => indexed(c, (i) => 6n * i + 3n),                    // odd multiples of 3
  A000217: (c) => indexed(c, (i) => (i * (i + 1n)) / 2n),            // triangular
  A000290: (c) => indexed(c, (i) => i * i),                          // squares
  A000578: (c) => indexed(c, (i) => i * i * i),                      // cubes
  A000583: (c) => indexed(c, (i) => i * i * i * i),                  // fourth powers
  A000292: (c) => indexed(c, (i) => (i * (i + 1n) * (i + 2n)) / 6n), // tetrahedral
  A000326: (c) => indexed(c, (i) => (i * (3n * i - 1n)) / 2n),       // pentagonal
  A000330: (c) => indexed(c, (i) => (i * (i + 1n) * (2n * i + 1n)) / 6n), // square pyramidal
  A002378: (c) => indexed(c, (i) => i * (i + 1n)),                   // pronic
  A003215: (c) => indexed(c, (i) => 3n * i * (i + 1n) + 1n),         // centered hexagonal
  A001844: (c) => indexed(c, (i) => 2n * i * (i + 1n) + 1n),         // centered square
  A000124: (c) => indexed(c, (i) => (i * (i + 1n)) / 2n + 1n),       // lazy caterer
  A000384: (c) => indexed(c, (i) => i * (2n * i - 1n)),              // hexagonal
  A000566: (c) => indexed(c, (i) => (i * (5n * i - 3n)) / 2n),       // heptagonal
  A000567: (c) => indexed(c, (i) => i * (3n * i - 2n)),              // octagonal
  A001106: (c) => indexed(c, (i) => (i * (7n * i - 5n)) / 2n),       // nonagonal
  A001107: (c) => indexed(c, (i) => i * (4n * i - 3n)),              // decagonal
  A005448: (c) => indexed(c, (i) => (3n * i * (i + 1n)) / 2n + 1n),  // centered triangular
  A016754: (c) => indexed(c, (i) => (2n * i + 1n) ** 2n),            // odd squares
  A000537: (c) => indexed(c, (i) => ((i * (i + 1n)) / 2n) ** 2n),    // sum of cubes
  A002411: (c) => indexed(c, (i) => (i * i * (i + 1n)) / 2n),        // pentagonal pyramidal
  A002412: (c) => indexed(c, (i) => (i * (i + 1n) * (4n * i - 1n)) / 6n), // hexagonal pyramidal
  A000332: (c) => indexed(c, (i) => (i * (i - 1n) * (i - 2n) * (i - 3n)) / 24n), // C(n,4)
  A000389: (c) => indexed(c, (i) => (i * (i - 1n) * (i - 2n) * (i - 3n) * (i - 4n)) / 120n), // C(n,5)
  A005891: (c) => indexed(c, (i) => (5n * i * i + 5n * i + 2n) / 2n),// centered pentagonal
  A003154: (c) => indexed(c, (i) => 6n * i * (i - 1n) + 1n),         // star numbers
  A002620: (c) => indexed(c, (i) => (i * i) / 4n),                   // quarter-squares
  A000125: (c) => indexed(c, (i) => (i * i * i + 5n * i + 6n) / 6n), // cake numbers
  A000127: (c) => indexed(c, (i) =>                                  // regions of a circle
    (i * i * i * i - 6n * i * i * i + 23n * i * i - 18n * i + 24n) / 24n),

  // --- Powers / exponential (bounded by OEIS_GEN_MAX) ---
  A000079: (c) => indexed(c, (i) => 2n ** i),                        // powers of 2
  A000244: (c) => indexed(c, (i) => 3n ** i),                        // powers of 3
  A000302: (c) => indexed(c, (i) => 4n ** i),                        // powers of 4
  A000351: (c) => indexed(c, (i) => 5n ** i),                        // powers of 5
  A000400: (c) => indexed(c, (i) => 6n ** i),                       // powers of 6
  A000420: (c) => indexed(c, (i) => 7n ** i),                       // powers of 7
  A011557: (c) => indexed(c, (i) => 10n ** i),                      // powers of 10
  A002275: (c) => indexed(c, (i) => (10n ** i - 1n) / 9n),          // repunits
  A000225: (c) => indexed(c, (i) => 2n ** i - 1n),                  // Mersenne (2^n - 1)
  A003261: (c) => indexed(c, (i) => i * 2n ** i - 1n),              // Woodall
  A002064: (c) => indexed(c, (i) => i * 2n ** i + 1n),              // Cullen
  A001787: (c) => indexed(c, (i) => (i === 0n ? 0n : i * 2n ** (i - 1n))), // n*2^(n-1)
  A036289: (c) => indexed(c, (i) => i * 2n ** i),                   // n*2^n
  A000337: (c) => indexed(c, (i) => (i - 1n) * 2n ** i + 1n),       // (n-1)*2^n + 1

  // --- Recurrences ---
  A000045: (c) => recurrence(c, [0n, 1n], [1n, 1n]),                 // Fibonacci
  A000032: (c) => recurrence(c, [2n, 1n], [1n, 1n]),                 // Lucas
  A001045: (c) => recurrence(c, [0n, 1n], [1n, 2n]),                 // Jacobsthal
  A000129: (c) => recurrence(c, [0n, 1n], [2n, 1n]),                 // Pell
  A000073: (c) => recurrence(c, [0n, 0n, 1n], [1n, 1n, 1n]),         // tribonacci
  A000078: (c) => recurrence(c, [0n, 0n, 0n, 1n], [1n, 1n, 1n, 1n]), // tetranacci
  A001608: (c) => recurrence(c, [3n, 0n, 2n], [0n, 1n, 1n]),         // Perrin
  A134816: (c) => recurrence(c, [1n, 1n, 1n], [0n, 1n, 1n]),         // Padovan spiral
  A001333: (c) => recurrence(c, [1n, 1n], [2n, 1n]),                 // NSW / sqrt(2) numerators
  A002203: (c) => recurrence(c, [2n, 2n], [2n, 1n]),                 // companion Pell
  A006190: (c) => recurrence(c, [0n, 1n], [3n, 1n]),                 // bronze Fibonacci

  // --- Primes (trial division) ---
  A000040: (c) => primes(c),
};

// Path-count limits per generated sequence. `OEIS_GEN_SAFE` is the default cap
// that keeps the single-threaded worker responsive; `OEIS_GEN_MAX` is the higher
// ceiling the user can opt into via the unlock-consent prompt. Every formula
// sequence is unlockable past its safe default so nothing is a hard wall — the
// exponential set has the tightest gap because its BigInts blow up fastest.
const POLY_SAFE = 20000;  // linear / polynomial: cheap values
const POLY_MAX = 50000;   // polynomial unlock ceiling
const EXP_SAFE = 1200;    // exponential growth: matches the powers-of-three benchmark
const EXP_MAX = 2500;     // exponential unlock ceiling (opt-in; may stress slow devices)
const PRIME_SAFE = 5000;  // trial-division cost
const PRIME_MAX = 20000;  // prime unlock ceiling

const EXP_KEYS = [
  'A000079', 'A000244', 'A000302', 'A000351', 'A000400', 'A000420', 'A011557',
  'A002275', 'A000225', 'A003261', 'A002064', 'A001787', 'A036289', 'A000337',
  'A000045', 'A000032', 'A001045', 'A000129', 'A000073', 'A000078', 'A001608',
  'A134816', 'A001333', 'A002203', 'A006190',
];
const POLY_KEYS = [
  'A000027', 'A005408', 'A005843', 'A008585', 'A016945', 'A000217', 'A000290',
  'A000578', 'A000583', 'A000292', 'A000326', 'A000330', 'A002378', 'A003215',
  'A001844', 'A000124', 'A000384', 'A000566', 'A000567', 'A005891', 'A003154',
  'A002620', 'A000125', 'A000127', 'A001106', 'A001107', 'A005448', 'A016754',
  'A000537', 'A002411', 'A002412', 'A000332', 'A000389',
];

export const OEIS_GEN_SAFE: Record<string, number> = Object.fromEntries([
  ...POLY_KEYS.map((k) => [k, POLY_SAFE]),
  ...EXP_KEYS.map((k) => [k, EXP_SAFE]),
  ['A000040', PRIME_SAFE],
]);

export const OEIS_GEN_MAX: Record<string, number> = Object.fromEntries([
  ...POLY_KEYS.map((k) => [k, POLY_MAX]),
  ...EXP_KEYS.map((k) => [k, EXP_MAX]),
  ['A000040', PRIME_MAX],
]);
