// Turns graded quiz answers into a suggestion for what to read next.
// Pure function: no DOM, no storage, so it is easy to test or replace.
//
//   results:  [{ correct, concept, ifMissed: { revisit, see } }]
//   context:  { readingId, deeper, coreOrder, completed, readings }
//
// Returns { score, total, verdict, revisit: [{concept, where}],
//           next: [{ readingId, reason }] }

const MAX_NEXT = 3;

export function recommend(results, context) {
  const { readingId, deeper = [], coreOrder = [], completed = [], readings = {} } = context;
  const total = results.length;
  const missed = results.filter((r) => !r.correct);
  const score = total - missed.length;

  const next = [];
  const add = (id, reason) => {
    if (!id || id === readingId || !readings[id]) return;
    if (next.some((n) => n.readingId === id)) return;
    if (next.length < MAX_NEXT) next.push({ readingId: id, reason });
  };

  const revisit = missed
    .filter((r) => r.ifMissed && r.ifMissed.revisit)
    .map((r) => ({ concept: r.concept, where: r.ifMissed.revisit }));

  // Readings tied to the specific ideas that were missed come first.
  for (const r of missed) {
    for (const id of (r.ifMissed && r.ifMissed.see) || []) {
      add(id, `Related to what you missed: ${r.concept}`);
    }
  }

  // Then the next core reading the person has not finished a quiz for.
  const nextCore = coreOrder.find((id) => id !== readingId && !completed.includes(id));
  if (missed.length <= total / 2) add(nextCore, 'Next core reading in the unit');

  // Then something to go deeper on, if there is room.
  if (missed.length === 0) {
    for (const id of deeper) add(id, 'Goes further on this topic');
  }

  let verdict;
  if (missed.length === 0) {
    verdict = 'You have the main ideas. Move on, or go deeper.';
  } else if (missed.length <= total / 2) {
    verdict = 'Mostly there. Look again at the parts below, then carry on.';
  } else {
    verdict = 'Worth another pass at this reading before moving on.';
  }

  return { score, total, verdict, revisit, next };
}
