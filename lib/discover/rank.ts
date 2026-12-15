export function relevanceRank<T>(items: T[], term: string, label: (item: T) => string): T[] {
  const needle = term.trim().toLowerCase();
  function score(value: string) {
    const text = value.toLowerCase();
    if (!needle) return 2;
    if (text === needle) return 0;
    if (text.startsWith(needle)) return 1;
    if (text.includes(needle)) return 2;
    return 3;
  }
  return [...items].sort((left, right) => score(label(left)) - score(label(right)) || label(left).localeCompare(label(right)));
}
