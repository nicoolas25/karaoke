// Navigateurs des télés : ils ont souvent quelques années de retard.
const add = (name: string, value: (this: any[], ...args: any[]) => unknown) => {
  if (!(name in Array.prototype))
    Object.defineProperty(Array.prototype, name, { value, writable: true, configurable: true });
};
add("at", function (i: number) {
  return this[i < 0 ? this.length + i : i];
});
add("toSorted", function (compare) {
  return [...this].sort(compare);
});
add("findLastIndex", function (test) {
  for (let i = this.length - 1; i >= 0; i--) if (test(this[i], i, this)) return i;
  return -1;
});
add("findLast", function (test) {
  for (let i = this.length - 1; i >= 0; i--) if (test(this[i], i, this)) return this[i];
});

export {};
