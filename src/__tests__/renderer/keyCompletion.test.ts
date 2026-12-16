import {
  completeKey,
  longestCommonPrefix,
  matchingKeys,
} from '../../renderer/utils/keyCompletion';

describe('matchingKeys', () => {
  it('returns sorted keys that start with the prefix', () => {
    expect(matchingKeys(['foo-b', 'bar', 'foo-a', 'xfoo'], 'foo')).toEqual([
      'foo-a',
      'foo-b',
    ]);
  });

  it('matches every key for an empty prefix', () => {
    expect(matchingKeys(['b', 'a'], '')).toEqual(['a', 'b']);
  });
});

describe('longestCommonPrefix', () => {
  it.each([
    { values: [], expected: '' },
    { values: ['only'], expected: 'only' },
    { values: ['foo-a', 'foo-b'], expected: 'foo-' },
    { values: ['abc', 'xyz'], expected: '' },
    { values: ['abc', 'abcd'], expected: 'abc' },
  ])('returns "$expected" for $values', ({ values, expected }) => {
    expect(longestCommonPrefix(values)).toBe(expected);
  });
});

describe('completeKey', () => {
  const keys = ['git-log', 'git-status', 'docker-ps'];

  it('completes a unique match to the full key', () => {
    expect(completeKey(keys, 'dock')).toBe('docker-ps');
  });

  it('completes multiple matches to their common prefix', () => {
    expect(completeKey(keys, 'g')).toBe('git-');
  });

  it('leaves the input unchanged when matches cannot be narrowed', () => {
    expect(completeKey(keys, 'git-')).toBe('git-');
  });

  it('leaves the input unchanged when nothing matches', () => {
    expect(completeKey(keys, 'npm')).toBe('npm');
  });
});
