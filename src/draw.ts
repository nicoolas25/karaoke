const KEY = "tirages";

/** Tire un élément au hasard, en évitant les derniers tirés. */
export function draw<T>(pool: T[], keyOf: (item: T) => string, random = Math.random): T {
  const recent: string[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  // Sur une petite liste, on n'écarte que la moitié des chansons.
  const avoid = recent.slice(0, Math.min(100, Math.floor(pool.length / 2)));
  const fresh = pool.filter((item) => !avoid.includes(keyOf(item)));
  const from = fresh.length ? fresh : pool;
  const item = from[Math.floor(random() * from.length)];
  localStorage.setItem(KEY, JSON.stringify([keyOf(item), ...recent.filter((k) => k !== keyOf(item))].slice(0, 100)));
  return item;
}
