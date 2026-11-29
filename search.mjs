// My own two-phase search driver, written for this entry.
//
// It reuses the kit's move/pruning tables (twophase.mjs: Herbert Kociemba's
// two-phase algorithm as cubejs 1.3.2 implements it, MIT, see NOTICE) but the
// search itself is mine: phase-1 depth ascending, phase 2 attempted at every
// exact-depth leaf that lands inside the subgroup, with an incumbent best
// solution and a deterministic node budget shared across all depths, so the
// search only spends nodes on strictly shorter solutions. A phase-2 attempt
// from a subgroup state depends only on that state plus the last phase-1
// face, so a state already tried with at least as many moves left is
// skipped. The search counts nodes, never the clock, so two runs of the same
// input produce the same bytes.
//
// Move numbering: face * 3 + power, power 0 = quarter turn, 1 = half turn,
// 2 = counter-quarter turn; faces U R F D L B.

import { getTables, initialCoords } from './twophase.mjs';

const N_SLICE1 = 495;
const N_SLICE2 = 24;

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

/** Moves allowed after a move of face f: no face twice running, opposite faces only in the order U D, R L, F B. */
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

/** Corner parity after a move: quarter turns flip it, half turns keep it. */
const parityAfter = (parity, m) => parity ^ (m % 3 === 1 ? 0 : 1);

/**
 * Search for a short solution of `cube`. `initBest` seeds the incumbent
 * (e.g. a quick first solution), so the search only spends nodes on strictly
 * shorter ones; `nodeBudget` caps the search nodes over all phase-1 depths.
 * Returns { moves, nodes, exhausted }: moves is the best move-number array
 * found (the incumbent when nothing shorter was found inside the budget).
 */
export function solveShort(cube, { nodeBudget = 50_000_000, initBest = null } = {}) {
  const T = getTables();
  const c = initialCoords(cube);
  const slice0 = (c.frtobr / N_SLICE2) | 0;

  // Local aliases: these tables are read millions of times in the hot loops.
  const flipT = T.flip;
  const twistT = T.twist;
  const frtobrT = T.FRtoBR;
  const urftodlfT = T.URFtoDLF;
  const urtoulT = T.URtoUL;
  const ubtodfT = T.UBtoDF;
  const urtodfT = T.URtoDF;
  const mergeT = T.merge;
  const sliceFlipT = T.sliceFlip;
  const sliceTwistT = T.sliceTwist;
  const sliceURtoDFT = T.sliceURtoDFParity;
  const sliceURFtoDLFT = T.sliceURFtoDLFParity;

  const dist1 = (flip, twist, slice) =>
    Math.max(sliceFlipT[N_SLICE1 * flip + slice], sliceTwistT[N_SLICE1 * twist + slice]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(
      sliceURtoDFT[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
      sliceURFtoDLFT[(N_SLICE2 * urftodlf + frtobr) * 2 + parity],
    );

  const path = new Int8Array(64);
  let spent = 0;
  let stop = false;
  let best = initBest ? Array.from(initBest) : null;
  let bestLen = initBest ? initBest.length : 21;
  // state key -> most phase-2 moves ever tried from it
  const tried = new Map();

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodeBudget) {
      stop = true;
      return false;
    }
    const d2 = dist2(urtodf, urftodlf, frtobr, parity);
    if (togo === 0) return d2 === 0;
    if (d2 > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          urtodfT[urtodf * 18 + m],
          urftodlfT[urftodlf * 18 + m],
          frtobrT[frtobr * 18 + m],
          parityAfter(parity, m),
          (m / 3) | 0,
        )
      ) {
        return true;
      }
      if (stop) return false;
    }
    return false;
  }

  function tryPhase2(d1, urftodlf, frtobr, urtoul, ubtodf, parity, last) {
    const urtodf = mergeT[urtoul * 336 + ubtodf];
    if (urtodf < 0) return;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    const maxD2 = bestLen - d1 - 1;
    if (d2min > maxD2) return;
    const key = `${urftodlf}|${frtobr}|${urtoul}|${ubtodf}|${parity}|${last}`;
    const prev = tried.get(key);
    if (prev !== undefined && prev >= maxD2) return;
    tried.set(key, maxD2);
    for (let d2 = d2min; d2 <= maxD2; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, frtobr, urftodlf, urtoul, ubtodf, parity, last, d1) {
    if (++spent > nodeBudget) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
        tryPhase2(d1, urftodlf, frtobr, urtoul, ubtodf, parity, last);
      }
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      const nf = frtobrT[frtobr * 18 + m];
      phase1(
        depth + 1,
        togo - 1,
        flipT[flip * 18 + m],
        twistT[twist * 18 + m],
        (nf / N_SLICE2) | 0,
        nf,
        urftodlfT[urftodlf * 18 + m],
        urtoulT[urtoul * 18 + m],
        ubtodfT[ubtodf * 18 + m],
        parityAfter(parity, m),
        (m / 3) | 0,
        d1,
      );
      if (stop) return;
    }
  }

  // A phase-1 prefix shorter than the phase-1 distance cannot reach the subgroup.
  const d1min = dist1(c.flip, c.twist, slice0);
  for (let d1 = d1min; d1 < bestLen && !stop; d1++) {
    phase1(0, d1, c.flip, c.twist, slice0, c.frtobr, c.urftodlf, c.urtoul, c.ubtodf, c.parity, 6, d1);
  }
  return { moves: best, nodes: spent, exhausted: stop };
}
