/**
 * Keeps the last answer of a pure function and gives it again while the arguments are the very same
 * objects. For what many components work out from the whole collection: it is done once per change
 * and not once per component.
 */
export function once<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let last: { args: A; out: R } | null = null;
  return (...args: A) => {
    if (last && last.args.length === args.length && last.args.every((a, i) => Object.is(a, args[i]))) return last.out;
    last = { args, out: fn(...args) };
    return last.out;
  };
}
