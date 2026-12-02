// Small form-parsing helpers shared by dashboard actions and the public lead API.

export class InputError extends Error {}

export function text(fd: FormData, key: string, max = 500): string | null {
  const raw = fd.get(key);
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  if (v.length > max) throw new InputError(`${key.replace(/_/g, " ")} is too long (max ${max} characters).`);
  return v;
}

export function required(fd: FormData, key: string, label: string, max = 500): string {
  const v = text(fd, key, max);
  if (!v) throw new InputError(`${label} is required.`);
  return v;
}

export function oneOf<T extends string>(value: string | null, allowed: readonly T[], label: string): T | null {
  if (value === null) return null;
  if (!(allowed as readonly string[]).includes(value)) throw new InputError(`Pick a valid ${label}.`);
  return value as T;
}

export function url(value: string | null, label: string): string | null {
  if (!value) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes(".")) throw new Error();
    return u.toString();
  } catch {
    throw new InputError(`${label} is not a valid link.`);
  }
}

export function email(value: string | null): string | null {
  if (!value) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new InputError("Email is not valid.");
  return value.toLowerCase();
}

export function date(value: string | null, label: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new InputError(`${label} is not a valid date.`);
  }
  return value;
}

export function money(value: string | null, label: string): number | null {
  if (!value) return null;
  const n = Number(value.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new InputError(`${label} must be a positive number.`);
  return Math.round(n * 100) / 100;
}

export function uuid(value: string | null): string | null {
  if (!value) return null;
  return /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

/** Form values as strings, returned on error so the form can show what was typed. */
export function formValues(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  fd.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  });
  return out;
}
