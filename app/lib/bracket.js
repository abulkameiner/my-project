'use strict';

function createBracket(participantCount) {
  let seeds = [1, 2];
  while (seeds.length < participantCount) {
    const newSize = seeds.length * 2;
    seeds = seeds.flatMap((seed) => [seed, newSize + 1 - seed]);
  }

  const matches = [];
  for (let round = 1, matchCount = seeds.length / 2; matchCount >= 1; round += 1, matchCount /= 2) {
    const previousRoundStart = matches.length - matchCount * 2;
    for (let position = 1; position <= matchCount; position += 1) {
      const match = {
        id: matches.length + 1,
        round,
        position,
        a: null,
        b: null,
        scoreA: null,
        scoreB: null,
        winner: null,
        status: 'waiting',
        court: '',
        time: '',
      };
      if (round === 1) {
        const [seedA, seedB] = seeds.slice(2 * (position - 1), 2 * position);
        match.a = seedA <= participantCount ? seedA : null;
        match.b = seedB <= participantCount ? seedB : null;
        match.status = match.a && match.b ? 'ready' : 'bye';
        if (match.status === 'bye') match.winner = match.a ?? match.b;
      } else {
        const firstFeeder = previousRoundStart + 2 * (position - 1);
        match.a = matches[firstFeeder].winner;
        match.b = matches[firstFeeder + 1].winner;
        if (match.a && match.b) match.status = 'ready';
      }
      matches.push(match);
    }
  }
  return matches;
}

function advanceWinner(matches, source) {
  const updated = [];
  const affected = [];
  let current = source;

  while (current.id !== matches.length) {
    const side = current.position % 2 === 1 ? 'a' : 'b';
    const nextPosition = Math.ceil(current.position / 2);
    const next = matches.find(({ round, position }) => round === current.round + 1 && position === nextPosition);
    if (next[side] === current.winner) break;

    if (next.status === 'live' || next.status === 'finished') affected.push(next.id);
    next[side] = current.winner;
    next.scoreA = null;
    next.scoreB = null;
    next.winner = null;
    next.status = next.a && next.b ? 'ready' : 'waiting';
    updated.push(next);
    current = next;
  }

  return { updated, affected };
}

module.exports = { createBracket, advanceWinner };
