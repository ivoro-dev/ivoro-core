const TITLES = new Set(["dr", "mr", "mrs", "ms", "miss", "prof", "engr", "sir"]);

/** The name to call someone by: titles skipped, and no trailing dot. An initial keeps the whole name. */
export function firstName(name: string): string {
  const words = name.trim().split(/\s+/);
  while (words.length > 1 && TITLES.has(words[0].replace(/\.$/, "").toLowerCase())) words.shift();
  const initial = /^\p{L}\.?$/u.test(words[0]);
  return (initial ? words.join(" ") : words[0]).replace(/\.+$/, "");
}
