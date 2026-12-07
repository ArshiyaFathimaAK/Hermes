import { liveSharingService, sharedTripFromJson } from '../live';

// UC-12, live: links are kept in Supabase, so they open on any phone or browser.

const mockCalls: string[] = [];
let mockExisting: { token: string } | null = null;
let mockShared: unknown = null;

// Just enough of the Supabase client for the mockCalls the sharing service makes.
function mockQuery(table: string) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    insert: (row: object) => {
      mockCalls.push(`insert ${table} ${JSON.stringify(row)}`);
      return { select: () => ({ single: async () => ({ data: { token: 'new' }, error: null }) }) };
    },
    maybeSingle: async () => ({ data: mockExisting, error: null }),
  };
  return chain;
}
jest.mock('@/services/supabase', () => ({
  ...jest.requireActual('@/services/supabase'),
  getSupabase: () => ({
    from: mockQuery,
    rpc: async () => ({ data: mockShared, error: null }),
  }),
}));

const trip = { id: 't1', name: 'Kyoto', placeIds: ['kyoto'], items: [], stayIds: {} };

beforeEach(() => {
  mockCalls.length = 0;
  mockExisting = null;
  mockShared = null;
});

it('makes a link the first time, and gives the same one after', async () => {
  expect((await liveSharingService.createLink(trip)).token).toBe('new');
  expect(mockCalls).toEqual(['insert share_links {"trip_id":"t1"}']);

  mockExisting = { token: 'old' };
  mockCalls.length = 0;
  const again = await liveSharingService.createLink(trip);
  expect(again.token).toBe('old');
  expect(again.url).toMatch(/shared\/old$/);
  expect(mockCalls).toEqual([]);
});

it('opens a mockShared trip, and says when a link is not valid', async () => {
  mockShared = { name: 'Kyoto', placeIds: ['kyoto'], dates: null, items: [], stayIds: {} };
  expect(await liveSharingService.view('t')).toEqual({
    name: 'Kyoto',
    placeIds: ['kyoto'],
    dates: undefined,
    items: [],
    stayIds: {},
  });
  mockShared = null;
  await expect(liveSharingService.view('nope')).rejects.toThrow('not valid');
});

it('rejects an answer that is not a trip', () => {
  expect(() => sharedTripFromJson([])).toThrow('not valid');
  expect(() => sharedTripFromJson({ name: 'x' })).toThrow('not valid');
});
