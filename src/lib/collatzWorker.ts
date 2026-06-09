/**
 * Web Worker for heavy Collatz calculations.
 */

import { OEIS_GENERATORS } from './oeisGenerators';

interface CollatzNode {
  x: number;
  y: number;
  angle: number;
  depth: number;
  totalRotation: number;
  stability: number;
  lastIsEven: boolean;
  history: number;
  magnitude: number;
}

let wasBigIntUsed = false;

// Trace fast-path thresholds. Collatz arithmetic is exact in double-precision for
// integers up to 2^53; above that we fall back to BigInt. FAST_ODD_LIMIT is the
// largest value for which an odd step (3n+1) stays exactly representable.
const MAX_SAFE_NUM = Number.MAX_SAFE_INTEGER;
const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER);
const FAST_ODD_LIMIT = Math.floor((Number.MAX_SAFE_INTEGER - 1) / 3);

/**
 * Generates the Collatz sequence for a given number.
 * Uses bitwise operations and BigInt for maximum accuracy and efficiency.
 * @param n Starting number
 * @returns Array representing the sequence from target to 1
 */
export function getSequence(n: number | bigint): (number | bigint)[] {
  let current = BigInt(n);
  const sequence: (number | bigint)[] = [current];

  if (current > BigInt(Number.MAX_SAFE_INTEGER)) {
    wasBigIntUsed = true;
  }

  // Trace the full path until it reaches 1, as per conjecture
  while (current > 1n) {
    if ((current & 1n) === 0n) {
      current >>= 1n; // Bitwise division by 2
    } else {
      current = current * 3n + 1n;
      if (current > BigInt(Number.MAX_SAFE_INTEGER)) wasBigIntUsed = true;
    }
    sequence.push(current);
  }
  return sequence.reverse();
}

function isPrime(n: number): boolean {
  if (n <= 1) return false;
  if (n <= 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

let currentTaskId: number | null = null;

self.onmessage = (e) => {
  const startTime = performance.now();
  const { 
    pointsCount, 
    maxStartValue, 
    evenAngle, 
    oddAngle, 
    colorMethod = 'value', 
    seedMethod = 'random', 
    lineWidthMethod = 'frequency', 
    lineWidthExponent = 0.7,
    manualSeeds = '',
    oeisKey = '',
    stretchColors = true,
    stretchWidth = true,
    whiteBalancing = true,
    colorsCount = 16,
    taskId,
    shapeData
  } = e.data;
  
  currentTaskId = taskId;
  wasBigIntUsed = false;

  // Throttle high-frequency in-loop progress updates to ~30fps. Each postMessage
  // serializes a payload across the worker boundary, so posting on every iteration
  // is pure overhead. Milestone updates are posted directly (unthrottled).
  let lastProgressPost = 0;
  const postProgress = (payload: Record<string, unknown>) => {
    const now = performance.now();
    if (now - lastProgressPost >= 33) {
      lastProgressPost = now;
      self.postMessage(payload);
    }
  };

  // Nodes are interned to dense integer indices (see trace loop). All per-node state
  // lives in arrays indexed by that integer id instead of string-keyed Maps, which
  // removes millions of decimal-string allocations and string hashes from the hot
  // paths. Index 0 is always the root node "1". `tree` is typed as a dense array but,
  // like the previous Record, may contain holes for indices not (yet) placed.
  let tree: CollatzNode[] = [];
  let maxFreq = 0;
  let seedsCount = 0;
  let minX = 0, minY = 0, maxX = 0, maxY = 0;
  let maxDepth = 0, minMag = 7, maxMag = 0, minRot = 0, maxRot = 0, maxStab = 0;
  // Child indices per node (parent index -> array of child indices). Undefined for
  // leaves. Built in trace order so DFS traversal order stays byte-identical.
  let children: (number[] | undefined)[] = [];
  let nodeCount = 0;
  let edgeCount = 0;
  // Each node's integer value (number when <= 2^53, bigint above). Used for parity,
  // magnitude, and value-coloring. Index-aligned with the tree/children arrays.
  let nodeValue: (number | bigint)[] = [];
  // Frequency of the edge into each node, indexed by the child node id (every node
  // has exactly one parent toward 1, so this is unambiguous). The render pass reads
  // it directly; the root entry (index 0) is unused.
  let childFreq: Float64Array = new Float64Array(0);

  if (shapeData) {
    tree = shapeData.tree;
    maxFreq = shapeData.maxFreq;
    seedsCount = shapeData.seedsCount;
    wasBigIntUsed = shapeData.wasBigIntUsed;
    minX = shapeData.bounds.minX;
    minY = shapeData.bounds.minY;
    maxX = shapeData.bounds.maxX;
    maxY = shapeData.bounds.maxY;
    maxDepth = shapeData.maxDepth;
    minMag = shapeData.minMag;
    maxMag = shapeData.maxMag;
    minRot = shapeData.minRot;
    maxRot = shapeData.maxRot;
    maxStab = shapeData.maxStab;
    children = shapeData.children;
    childFreq = shapeData.childFreq;
    nodeValue = shapeData.nodeValue;
    nodeCount = shapeData.nodeCount;
    edgeCount = shapeData.edgeCount;
  } else {
    const seeds: (number | bigint)[] = [];
    
    if (seedMethod === 'manual') {
      const parts = manualSeeds.split(/[,\s]+/).filter((s: string) => s.trim().length > 0);
      for (const part of parts) {
        if (currentTaskId !== taskId) return;
        try {
          const val = BigInt(part);
          if (val > 1n) {
            seeds.push(val);
          }
        } catch (err) {
          // Ignore invalid numeric strings
        }
      }
    } else if (seedMethod === 'oeis') {
      // Formula-generated OEIS sequence: synthesise as many terms as requested.
      const generate = OEIS_GENERATORS[oeisKey];
      if (generate) {
        const generated = generate(pointsCount);
        for (let i = 0; i < generated.length; i++) {
          if (currentTaskId !== taskId) return;
          seeds.push(generated[i]);
        }
      }
    } else if (seedMethod === 'random') {
      let rngSeed = pointsCount ^ Number(BigInt(maxStartValue) % 1000000n);
      const prng = () => {
        rngSeed = (rngSeed * 1664525 + 1013904223) % 4294967296;
        return rngSeed / 4294967296;
      };
      const bMax = BigInt(maxStartValue);
      for (let i = 0; i < pointsCount; i++) {
        if (currentTaskId !== taskId) return;
        if (bMax > BigInt(Number.MAX_SAFE_INTEGER)) {
          const randFactor = BigInt(Math.floor(prng() * 1000000000));
          seeds.push(2n + ((bMax - 2n) * randFactor) / 1000000000n);
        } else {
          seeds.push(Math.floor(prng() * (Number(maxStartValue) - 1)) + 2);
        }
      }
    } else if (seedMethod === 'primes') {
      let current = 2;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        if (isPrime(current)) {
          seeds.push(current);
        }
        current++;
        if (current % 10000 === 0) {
          postProgress({
            type: 'progress',
            value: Math.min(20, (seeds.length / pointsCount) * 20),
            statusText: 'Generating Prime Seeds',
            detailText: `${seeds.length} / ${pointsCount} primes found (tested up to ${current})`,
            taskId: currentTaskId
          });
        }
      }
    } else if (seedMethod === 'consecutive') {
      for (let i = 0; i < pointsCount; i++) {
        if (currentTaskId !== taskId) return;
        seeds.push(i + 2);
      }
    } else if (seedMethod === 'selective_odds') {
      const range = Number(maxStartValue) - 3;
      for (let i = 0; i < pointsCount; i++) {
        if (currentTaskId !== taskId) return;
        let val = 3 + Math.floor((i * range) / pointsCount);
        if (val % 2 === 0) val++;
        seeds.push(val);
      }
    } else if (seedMethod === 'odd_multiples_3') {
      // Odd multiples of 3: 3, 9, 15, 21, ... = 6k + 3 (A016945).
      for (let i = 0; i < pointsCount; i++) {
        if (currentTaskId !== taskId) return;
        seeds.push(6 * i + 3);
      }
    } else if (seedMethod === 'fibonacci') {
      let a = 2n, b = 3n;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        seeds.push(a);
        const next = a + b;
        a = b;
        b = next;
      }
    } else if (seedMethod === 'fibonacci_offsets') {
      let a = 2n, b = 3n;
      const baseFields = [];
      while (baseFields.length < 80) {
        if (currentTaskId !== taskId) return;
        baseFields.push(a);
        const next = a + b;
        a = b;
        b = next;
      }
      for (let i = 0; i < pointsCount; i++) {
        if (currentTaskId !== taskId) return;
        const base = baseFields[i % baseFields.length];
        const offset = BigInt(Math.floor(i / baseFields.length));
        seeds.push(base + offset);
      }
    } else if (seedMethod === 'triangular') {
      for (let n = 2; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        const val = (bn * (bn + 1n)) / 2n;
        seeds.push(val);
      }
    } else if (seedMethod === 'powers_of_three') {
      let val = 3n;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        seeds.push(val);
        val *= 3n;
      }
    } else if (seedMethod === 'large_odds') {
      let start = BigInt(maxStartValue);
      if (start % 2n === 0n) start--;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        if (start > 1n) {
          seeds.push(start);
        } else {
          const upwardsOffset = BigInt(seeds.length) * 2n;
          seeds.push(BigInt(maxStartValue) + upwardsOffset);
        }
        start -= 2n;
      }
    } else if (seedMethod === 'lucas') {
      let a = 2n, b = 1n;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        seeds.push(a);
        const next = a + b;
        a = b;
        b = next;
      }
    } else if (seedMethod === 'mersenne') {
      for (let n = 2; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        seeds.push((1n << BigInt(n)) - 1n);
      }
    } else if (seedMethod === 'catalan') {
      let currentC = 1n;
      seeds.push(currentC); 
      for (let n = 0; seeds.length < pointsCount - 1; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        currentC = (currentC * (4n * bn + 2n)) / (bn + 2n);
        seeds.push(currentC);
      }
    } else if (seedMethod === 'squares') {
      for (let n = 2; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        seeds.push(bn * bn);
      }
    } else if (seedMethod === 'recaman') {
      let current = 0n;
      const seen = new Set([0n]);
      seeds.push(current);
      for (let n = 1; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        const backward = current - bn;
        if (backward > 0n && !seen.has(backward)) {
          current = backward;
        } else {
          current = current + bn;
        }
        seen.add(current);
        seeds.push(current);
      }
    } else if (seedMethod === 'lazy_caterer') {
      for (let n = 0; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        seeds.push((bn * bn + bn + 2n) / 2n);
      }
    } else if (seedMethod === 'factorials') {
      let current = 1n;
      for (let n = 1; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        current *= BigInt(n);
        seeds.push(current);
      }
    } else if (seedMethod === 'cubes') {
      for (let n = 1; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        seeds.push(bn * bn * bn);
      }
    } else if (seedMethod === 'woodall') {
      for (let n = 1; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        seeds.push(bn * (1n << bn) - 1n);
      }
    } else if (seedMethod === 'cullen') {
      for (let n = 1; seeds.length < pointsCount; n++) {
        if (currentTaskId !== taskId) return;
        const bn = BigInt(n);
        seeds.push(bn * (1n << bn) + 1n);
      }
    } else if (seedMethod === 'primorials') {
      let current = 1n;
      let n = 2;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        if (isPrime(n)) {
          current *= BigInt(n);
          seeds.push(current);
        }
        n++;
      }
    } else if (seedMethod === 'highly_composite') {
      const countDivisors = (n: number | bigint): number => {
        let count = 0;
        const num = Number(n);
        for (let i = 1; i * i <= num; i++) {
          if (num % i === 0) {
            count++;
            if (i * i !== num) count++;
          }
        }
        return count;
      };
      let maxDivisors = 0;
      let n = 1;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        const d = countDivisors(n);
        if (d > maxDivisors) {
          maxDivisors = d;
          seeds.push(BigInt(n));
        }
        n++;
        if (n % 1000 === 0) {
          postProgress({
            type: 'progress',
            value: Math.min(20, (seeds.length / pointsCount) * 20),
            statusText: 'Generating Highly Composite Seeds',
            detailText: `${seeds.length} composite integers identified (checked up to ${n})`,
            taskId: currentTaskId
          });
        }
        if (n > 10000000) break;
      }
    } else if (seedMethod === 'perfect') {
      const pValues = [2, 3, 5, 7, 13, 17, 19, 31];
      for (const p of pValues) {
        if (currentTaskId !== taskId) return;
        if (seeds.length >= pointsCount) break;
        const bp = BigInt(p);
        const val = (1n << (bp - 1n)) * ((1n << bp) - 1n);
        seeds.push(val);
      }
    } else if (seedMethod === 'collatz_maxima') {
      const records = [1, 3, 7, 9, 15, 25, 27, 31, 41, 47, 54, 55, 62, 63, 73, 97, 129, 171, 231, 313, 327, 649, 703, 871, 1161, 2223, 2463, 2919, 3711, 6171, 10971, 13255, 17647, 23529, 26623, 34239, 35655, 52527, 77031, 106239, 142587, 156159, 216367, 232099, 246351, 313255, 332559, 393215, 417215, 521235, 532321, 626331, 665119, 704623, 831215, 837799, 1062399, 1126015, 1215623, 1323321];
      for (const r of records) {
        if (currentTaskId !== taskId) return;
        if (seeds.length >= pointsCount) break;
        seeds.push(BigInt(r));
      }
    } else if (seedMethod === 'harshad') {
      let n = 1;
      while (seeds.length < pointsCount) {
        if (currentTaskId !== taskId) return;
        const s = n.toString();
        let sum = 0;
        for (let i = 0; i < s.length; i++) sum += parseInt(s[i]);
        if (n % sum === 0) seeds.push(BigInt(n));
        n++;
        if (n % 10000 === 0) {
          postProgress({
            type: 'progress',
            value: Math.min(20, (seeds.length / pointsCount) * 20),
            statusText: 'Generating Harshad Seeds',
            detailText: `${seeds.length} / ${pointsCount} numbers found (checked up to ${n})`,
            taskId: currentTaskId
          });
        }
        if (n > 500000 && seeds.length < 10) break;
      }
    }

    if (currentTaskId !== taskId) return;
    seedsCount = seeds.length;

    self.postMessage({
      type: 'progress',
      value: 25,
      statusText: 'Initializing Trajectory Simulation',
      detailText: `Synthesized ${seeds.length} seed vertices`,
      taskId: currentTaskId
    });

    // Trace each seed downward toward 1, but stop descending as soon as we reach a
    // number whose downward chain is already known. Collatz successors are unique,
    // so the structure toward 1 is a tree and an edge's traversal frequency equals
    // the number of seeds in the child's subtree. We accumulate per-node seed counts
    // here and resolve exact edge frequencies with a single post-order pass below,
    // which avoids re-walking the (often very long) shared tails for every seed.
    // Intern each distinct node value to a dense integer index on first sight, and
    // keep all per-node state in arrays indexed by that id. Values <= 2^53 are keyed
    // by their numeric value, larger ones by their decimal string; this canonicalizes
    // a value to a single index regardless of whether it was reached via the number
    // fast-path or the BigInt path (a trajectory can rise above 2^53 and descend back
    // below it), matching the old decimal-string-keyed dedup exactly.
    const numIndex = new Map<number, number>();
    const bigIndex = new Map<string, number>();
    const seedCount: number[] = [];
    const seen: boolean[] = [];
    let nodeN = 0;

    const getNumIdx = (v: number): number => {
      let idx = numIndex.get(v);
      if (idx === undefined) {
        idx = nodeN++;
        numIndex.set(v, idx);
        nodeValue.push(v);
        children.push(undefined);
        seedCount.push(0);
        seen.push(false);
      }
      return idx;
    };
    const getBigIdx = (v: bigint): number => {
      const key = v.toString();
      let idx = bigIndex.get(key);
      if (idx === undefined) {
        idx = nodeN++;
        bigIndex.set(key, idx);
        nodeValue.push(v);
        children.push(undefined);
        seedCount.push(0);
        seen.push(false);
      }
      return idx;
    };

    // Root "1" is always index 0 and is pre-marked seen so trajectories stop there.
    getNumIdx(1);
    seen[0] = true;

    for (let i = 0; i < seeds.length; i++) {
      if (currentTaskId !== taskId) return;
      const start = seeds[i];

      // Fast path: trace with double-precision `number` arithmetic (exact for
      // integers <= 2^53) and only escalate to BigInt when a value would overflow
      // that range. Indices are canonical per value, so every downstream structure
      // (tree, frequencies, cache) is byte-identical to the string-keyed version.
      let big: boolean;
      let curNum = 0;
      let curBig = 0n;
      if (typeof start === 'bigint') {
        curBig = start;
        big = start > MAX_SAFE_BIG;
        if (!big) curNum = Number(start);
      } else if (start > MAX_SAFE_NUM) {
        big = true;
        curBig = BigInt(start);
      } else {
        big = false;
        curNum = start;
      }
      if (big) wasBigIntUsed = true;

      let curIdx = big
        ? (curBig <= MAX_SAFE_BIG ? getNumIdx(Number(curBig)) : getBigIdx(curBig))
        : getNumIdx(curNum);
      seedCount[curIdx]++;

      while (big ? curBig > 1n : curNum > 1) {
        if (seen[curIdx]) break;
        seen[curIdx] = true;

        if (!big) {
          if (curNum % 2 === 0) {
            curNum = curNum / 2;
          } else if (curNum <= FAST_ODD_LIMIT) {
            curNum = 3 * curNum + 1;
          } else {
            // Odd step would exceed 2^53 — escalate this trajectory to BigInt.
            curBig = BigInt(curNum) * 3n + 1n;
            big = true;
            wasBigIntUsed = true;
          }
        } else {
          curBig = (curBig & 1n) === 0n ? curBig >> 1n : curBig * 3n + 1n;
          if (curBig > MAX_SAFE_BIG) wasBigIntUsed = true;
        }

        // Parent (closer to 1) index, canonicalized by value magnitude.
        const parentIdx = big
          ? (curBig <= MAX_SAFE_BIG ? getNumIdx(Number(curBig)) : getBigIdx(curBig))
          : getNumIdx(curNum);

        // Parent -> child edge: record curIdx as a child of parentIdx.
        let kids = children[parentIdx];
        if (!kids) { kids = []; children[parentIdx] = kids; }
        kids.push(curIdx);

        curIdx = parentIdx;
      }

      if (i % 100 === 0 || i === seeds.length - 1) {
        const displayVal = start.toString();
        const truncatedVal = displayVal.length > 15 ? displayVal.substring(0, 12) + '...' : displayVal;
        postProgress({
          type: 'progress',
          value: 25 + (i / seeds.length) * 35,
          statusText: 'Tracing Collatz Trails',
          detailText: `Tracing orbit ${i + 1} / ${seeds.length} (seed: ${truncatedVal})`,
          taskId: currentTaskId
        });
      }
    }

    if (currentTaskId !== taskId) return;

    // Resolve exact edge frequencies via a post-order pass over the tree rooted at
    // "1". A reverse pre-order DFS visits every child before its parent, so each
    // node's subtree seed-count is available when its parent is processed.
    // freq(parent -> child) == number of seeds in the child's subtree.
    const preOrder: number[] = [];
    const sumStack: number[] = [0];
    while (sumStack.length > 0) {
      if (currentTaskId !== taskId) return;
      const node = sumStack.pop()!;
      preOrder.push(node);
      const kids = children[node];
      if (kids) for (const k of kids) sumStack.push(k);
    }

    childFreq = new Float64Array(nodeN);
    const subtreeSum = new Float64Array(nodeN);
    let edgeTotal = 0;
    for (let idx = preOrder.length - 1; idx >= 0; idx--) {
      if ((idx & 8191) === 0 && currentTaskId !== taskId) return;
      const node = preOrder[idx];
      let sum = seedCount[node] || 0;
      const kids = children[node];
      if (kids) {
        for (const k of kids) {
          const f = subtreeSum[k];
          sum += f;
          childFreq[k] = f;
          edgeTotal++;
          if (f > maxFreq) maxFreq = f;
        }
      }
      subtreeSum[node] = sum;
    }
    edgeCount = edgeTotal;

    self.postMessage({
      type: 'progress',
      value: 60,
      statusText: 'Resolving Edge Matrices',
      detailText: `Mapped ${edgeCount.toLocaleString()} unique branch connectors`,
      taskId: currentTaskId
    });

    tree = new Array(nodeN);
    tree[0] = { 
      x: 0, 
      y: 0, 
      angle: -Math.PI / 4, 
      depth: 0, 
      totalRotation: 0, 
      stability: 0, 
      lastIsEven: false, 
      history: 0,
      magnitude: 0
    };

    const visited = new Uint8Array(nodeN);
    visited[0] = 1;
    let visitedCount = 1;
    const evenRad = (evenAngle * Math.PI / 180);
    const oddRad = (oddAngle * Math.PI / 180);
    let processedNodes = 0;
    const totalEdges = edgeCount;

    const stack: { id: number, parentId: number }[] = (children[0] || []).map(id => ({ id, parentId: 0 }));

    while (stack.length > 0) {
      if (currentTaskId !== taskId) return;
      const { id: targetId, parentId: currentId } = stack.pop()!;
      if (visited[targetId]) continue;
      visited[targetId] = 1;
      visitedCount++;
      processedNodes++;

      const parent = tree[currentId];
      if (!parent) continue;

      if (processedNodes % 2000 === 0 || processedNodes === totalEdges) {
        postProgress({
          type: 'progress',
          value: 60 + (processedNodes / Math.max(1, totalEdges)) * 25,
          statusText: 'Plotting Graph Topology',
          detailText: `Mapped ${processedNodes.toLocaleString()} / ${totalEdges.toLocaleString()} nodes`,
          taskId: currentTaskId
        });
      }

      const val = nodeValue[targetId];
      const valIsNumber = typeof val === 'number';
      const isEven = valIsNumber ? (val % 2 === 0) : ((val & 1n) === 0n);
      const angleDelta = isEven ? -evenRad : oddRad;
      const newAngle = parent.angle + angleDelta;
      const totalRotation = parent.totalRotation + angleDelta;
      
      let stability = 1;
      if (currentId !== 0 && isEven === parent.lastIsEven) {
        stability = parent.stability + 1;
      }

      const history = ((parent.history || 0) << 1) | (isEven ? 0 : 1);
      const maskedHistory = history & ((1 << 15) - 1);
      
      let magnitude = 0;
      const s = valIsNumber ? String(val) : val.toString();
      if (s.length < 15) {
        magnitude = Math.log10(valIsNumber ? val : Number(val));
      } else {
        magnitude = s.length - 1 + Math.log10(parseInt(s.substring(0, 5)) / 10000);
      }
      
      const lengthFactor = 15 / (Math.max(1, magnitude) + 1);
      const segmentLength = lengthFactor * 10;
      
      const nextX = parent.x + Math.cos(newAngle) * segmentLength;
      const nextY = parent.y + Math.sin(newAngle) * segmentLength;
      const nextDepth = parent.depth + 1;
      
      maxDepth = Math.max(maxDepth, nextDepth);
      minMag = Math.min(minMag, magnitude);
      maxMag = Math.max(maxMag, magnitude);
      minRot = Math.min(minRot, totalRotation);
      maxRot = Math.max(maxRot, totalRotation);
      maxStab = Math.max(maxStab, stability);

      tree[targetId] = { 
        x: nextX, 
        y: nextY, 
        angle: newAngle, 
        depth: nextDepth, 
        totalRotation, 
        stability, 
        lastIsEven: isEven,
        history: maskedHistory,
        magnitude
      };
      
      minX = Math.min(minX, nextX);
      minY = Math.min(minY, nextY);
      maxX = Math.max(maxX, nextX);
      maxY = Math.max(maxY, nextY);

      const kids = children[targetId];
      if (kids) for (const childId of kids) {
        stack.push({ id: childId, parentId: targetId });
      }
    }

    if (currentTaskId !== taskId) return;
    nodeCount = visitedCount;
  }

  if (currentTaskId !== taskId) return;

  self.postMessage({
    type: 'progress',
    value: 85,
    statusText: 'Assembling Coordinate Bundles',
    detailText: `Preparing fast path-group arrays`,
    taskId: currentTaskId
  });

  const pathParts: Record<string, string[]> = {};
  const lastPosInGroup: Record<string, { x: number, y: number }> = {};
  const renderStack: { id: number, parentId: number }[] = [{ id: 0, parentId: -1 }];
  let compiledLines = 0;
  const totalEdgesVal = edgeCount;
  const logMaxFreq = Math.log1p(maxFreq);
  const logMinFreq = Math.log1p(1);
  const widthExpRatio = lineWidthExponent / 0.7;

  while (renderStack.length > 0) {
    if (currentTaskId !== taskId) return;
    const { id: targetId, parentId: currentId } = renderStack.pop()!;
    const node = tree[targetId];

    if (node) {
      compiledLines++;
      if (compiledLines % 5000 === 0) {
        postProgress({
          type: 'progress',
          value: 85 + (compiledLines / Math.max(1, totalEdgesVal)) * 14,
          statusText: 'Optimizing SVG Bezier Lines',
          detailText: `Vectorized ${compiledLines.toLocaleString()} / ${totalEdgesVal.toLocaleString()} branches`,
          taskId: currentTaskId
        });
      }
    }

    if (currentId !== -1) {
      const parent = tree[currentId];
      const freq = childFreq[targetId];
      
      const logFreq = Math.log1p(freq);

      let widthFreq = logMaxFreq > 0 ? logFreq / logMaxFreq : 0;
      if (stretchWidth && logMaxFreq > logMinFreq) {
        widthFreq = (logFreq - logMinFreq) / (logMaxFreq - logMinFreq);
      }
      const biasedWidthFreq = Math.pow(Math.max(0, widthFreq), lineWidthExponent);

      let colorFreq = logMaxFreq > 0 ? logFreq / logMaxFreq : 0;
      if (stretchColors && logMaxFreq > logMinFreq) {
        colorFreq = (logFreq - logMinFreq) / (logMaxFreq - logMinFreq);
      }
      if (whiteBalancing && colorFreq > 0) {
        colorFreq = Math.pow(colorFreq, 0.5);
      }
      
      const dNorm = maxDepth > 0 ? node.depth / maxDepth : 0;
      const mNorm = (maxMag - minMag) > 0.01 ? (node.magnitude - minMag) / (maxMag - minMag) : 0;
      const sNorm = maxStab > 0 ? node.stability / maxStab : 0;
      const rNorm = (maxRot - minRot) > 0.01 ? (node.totalRotation - minRot) / (maxRot - minRot) : 0;

      let colorIdx = 0;
      if (colorMethod === 'value') {
        colorIdx = Math.abs(idHash(String(nodeValue[targetId]))) % colorsCount;
      } else if (colorMethod === 'frequency') {
        colorIdx = Math.floor(colorFreq * (colorsCount - 1));
      } else if (colorMethod === 'parity') {
        colorIdx = node.lastIsEven ? 1 : 0;
      } else if (colorMethod === 'depth') {
        colorIdx = stretchColors ? Math.floor(dNorm * (colorsCount - 1)) : Math.min(colorsCount - 1, Math.floor(node.depth / 8));
      } else if (colorMethod === 'magnitude') {
        colorIdx = stretchColors ? Math.floor(mNorm * (colorsCount - 1)) : Math.floor((node.magnitude / 8) * (colorsCount - 1)) % colorsCount;
      } else if (colorMethod === 'direction') {
        const normalizedAngle = ((node.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        colorIdx = Math.floor((normalizedAngle / (Math.PI * 2)) * colorsCount);
      } else if (colorMethod === 'rotation') {
        if (stretchColors) {
          colorIdx = Math.floor(rNorm * (colorsCount - 1));
        } else {
          const windingNumber = Math.floor(Math.abs(node.totalRotation) / (Math.PI * 2));
          colorIdx = windingNumber % colorsCount;
        }
      } else if (colorMethod === 'stability') {
        colorIdx = stretchColors ? Math.floor(sNorm * (colorsCount - 1)) : Math.min(colorsCount - 1, Math.floor(node.stability / 10));
      } else if (colorMethod === 'pattern' || colorMethod === 'pattern_flow') {
        const h12 = node.history & 0xFFF;
        const p2 = h12 & 0x3, isP2 = ((h12>>2)&0x3)==p2 && ((h12>>4)&0x3)==p2 && ((h12>>6)&0x3)==p2;
        const p3 = h12 & 0x7, isP3 = ((h12>>3)&0x7)==p3 && ((h12>>6)&0x7)==p3 && ((h12>>9)&0x7)==p3;
        
        let patternIdx = isP2 ? (p2 + 1) : (isP3 ? (p3 + 5) : 0);
        
        if (colorMethod === 'pattern_flow') {
          const isHighFlow = colorFreq > 0.04;
          const halfCount = Math.floor(colorsCount / 2);
          if (isHighFlow) {
            colorIdx = patternIdx > 0 ? halfCount + (patternIdx % (colorsCount - halfCount)) : colorsCount - 1;
          } else {
            colorIdx = patternIdx > 0 ? 1 + (patternIdx % (halfCount - 1)) : 0;
          }
        } else {
          colorIdx = patternIdx > 0 ? (patternIdx % colorsCount) : 0;
        }
      }

      let thicknessBucket = 0;
      const bucketsCount = 8;
      if (lineWidthMethod === 'frequency') {
        thicknessBucket = Math.floor(biasedWidthFreq * (bucketsCount - 1));
      } else if (lineWidthMethod === 'depth') {
        const val = stretchWidth ? dNorm : (node.depth / 40);
        thicknessBucket = Math.max(0, Math.min(bucketsCount - 1, (bucketsCount - 1) - Math.floor(Math.pow(val, widthExpRatio) * (bucketsCount - 1))));
      } else if (lineWidthMethod === 'magnitude') {
        const val = stretchWidth ? mNorm : (node.magnitude / 15);
        thicknessBucket = Math.max(0, Math.min(bucketsCount - 1, (bucketsCount - 1) - Math.floor(Math.pow(val, widthExpRatio) * (bucketsCount - 1))));
      }

      const groupKey = `c${colorIdx}_t${thicknessBucket}`;
      let parts = pathParts[groupKey];
      if (!parts) { parts = []; pathParts[groupKey] = parts; }

      const tX = node.x.toFixed(1), tY = node.y.toFixed(1);
      const prev = lastPosInGroup[groupKey];

      if (prev && Math.abs(prev.x - parent.x) < 0.1 && Math.abs(prev.y - parent.y) < 0.1) {
        parts.push(`L${tX} ${tY}`);
        prev.x = node.x; prev.y = node.y;
      } else {
        const pX = parent.x.toFixed(1), pY = parent.y.toFixed(1);
        parts.push(`M${pX} ${pY}L${tX} ${tY}`);
        if (prev) { prev.x = node.x; prev.y = node.y; }
        else lastPosInGroup[groupKey] = { x: node.x, y: node.y };
      }
    }

    const kids = children[targetId];
    if (kids) for (const childId of kids) {
      renderStack.push({ id: childId, parentId: targetId });
    }
  }

  function idHash(s: string) {
    let hash = 0;
    for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
    return hash;
  }

  const pathGroups: Record<string, string> = {};
  for (const key in pathParts) pathGroups[key] = pathParts[key].join("");

  const endTime = performance.now();
  const estimatedMemoryMB = ((nodeCount * 64 + edgeCount * 64) / (1024 * 1024)).toFixed(1);

  self.postMessage({ 
    pathGroups, 
    bounds: { minX, minY, maxX, maxY },
    maxFrequency: maxFreq,
    seedsCount,
    isHighPrecision: wasBigIntUsed,
    taskId,
    stats: {
      computeTime: (endTime - startTime).toFixed(2) + 'ms',
      memory: estimatedMemoryMB + ' MB',
      nodes: nodeCount,
      edges: edgeCount
    },
    generatedShapeData: shapeData ? null : {
      tree,
      children,
      childFreq,
      nodeValue,
      maxFreq,
      seedsCount,
      wasBigIntUsed,
      bounds: { minX, minY, maxX, maxY },
      maxDepth,
      minMag,
      maxMag,
      minRot,
      maxRot,
      maxStab,
      nodeCount,
      edgeCount
    }
  });
};
