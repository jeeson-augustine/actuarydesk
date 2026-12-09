import { EXAMPLES } from '../config/examples';

describe('exam-prep worked examples', () => {
  it.each(EXAMPLES.map((e) => [e.id, e] as const))('%s answer matches the engine', (_id, e) => {
    const v = e.check();
    if (Math.abs(v - e.expected) > e.tolerance) throw new Error(`${e.id}: engine gives ${v}, example says ${e.expected}`);
  });
  it('ids are unique', () => {
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
  });
});
