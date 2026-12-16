/**
 * Returns the keys that start with `prefix`, sorted alphabetically.
 * An empty prefix matches every key.
 */
export function matchingKeys(keys: Iterable<string>, prefix: string): string[] {
  return [...keys].filter((key) => key.startsWith(prefix)).sort();
}

/**
 * Returns the longest prefix shared by every string in `values`, or an empty
 * string when `values` is empty.
 */
export function longestCommonPrefix(values: string[]): string {
  if (values.length === 0) return '';

  let prefix = values[0] ?? '';
  for (const value of values.slice(1)) {
    let i = 0;
    while (i < prefix.length && prefix[i] === value[i]) i++;
    prefix = prefix.slice(0, i);
    if (!prefix) break;
  }
  return prefix;
}

/**
 * Shell-style completion: extends `input` to the longest prefix shared by all
 * keys that start with it. Returns `input` unchanged when no key matches or
 * the matches cannot be narrowed any further.
 */
export function completeKey(keys: Iterable<string>, input: string): string {
  const prefix = longestCommonPrefix(matchingKeys(keys, input));
  return prefix.length > input.length ? prefix : input;
}
