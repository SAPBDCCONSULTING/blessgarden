import { describe, expect, it } from 'vitest';
import { toItems } from './types';

describe('toItems', () => {
  it('keeps array responses intact', () => {
    expect(toItems([{ id: 'one' }])).toEqual([{ id: 'one' }]);
  });

  it('unwraps paginated and item envelopes', () => {
    expect(toItems({ items: [{ id: 'one' }], nextCursor: 'next' })).toEqual([{ id: 'one' }]);
    expect(toItems({ data: { items: [{ id: 'two' }] } })).toEqual([]);
  });

  it('returns an empty list for unsupported response shapes', () => {
    expect(toItems(null)).toEqual([]);
    expect(toItems({})).toEqual([]);
  });
});
