import test from 'node:test';
import assert from 'node:assert/strict';
import { pickFieldNotes } from '../src/utils/pickFieldNotes.js';

const now = new Date('2026-12-28');
const note = (id, date, categorySlug, extra = {}) => ({
  id, data: { published: new Date(date), categorySlug, readingMinutes: 4, featured: false, draft: false, ...extra },
});

test('a new post leads as soon as it is published; drafts and scheduled posts wait', () => {
  const picks = pickFieldNotes([
    note('old', '2026-10-01', 'a'),
    note('new', '2026-12-27', 'b'),
    note('future', '2027-01-05', 'c'),
    note('draft', '2026-12-28', 'c', { draft: true }),
  ], now);
  assert.deepEqual(picks.map((p) => p.id), ['new', 'old']);
});

test('the other places favour deep, featured notes and keep topics varied', () => {
  const picks = pickFieldNotes([
    note('lead', '2026-12-01', 'a'),
    note('same-topic', '2026-11-30', 'a'),
    note('deep', '2026-10-01', 'b', { readingMinutes: 8, featured: true }),
    note('thin', '2026-10-01', 'c', { readingMinutes: 2 }),
    note('solid', '2026-10-01', 'c'),
  ], now);
  assert.deepEqual(picks.map((p) => p.id), ['lead', 'deep', 'solid']);
});
