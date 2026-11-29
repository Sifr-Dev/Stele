/**
 * Heading slug rules, matching the subset of GitHub behaviour that a static
 * docs site actually needs: lowercase, punctuation dropped, whitespace turned
 * into single hyphens, Unicode letters and digits preserved.
 */
export function slugify(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export const EXPLICIT_ID_PATTERN = /\s*\{#([A-Za-z0-9][A-Za-z0-9._:-]*)\}\s*$/;

export interface HeadingText {
  /** Heading text with any explicit id marker removed. */
  text: string;
  /** Explicit id from `{#id}`, if present. */
  id?: string;
}

export function splitExplicitId(raw: string): HeadingText {
  const match = EXPLICIT_ID_PATTERN.exec(raw);
  if (!match) return { text: raw.trim() };
  return { text: raw.slice(0, match.index).trim(), id: match[1] };
}

/** Allocates unique ids the way a human would expect: `install`, `install-1`, `install-2`. */
export class IdAllocator {
  private readonly seen = new Set<string>();

  constructor(initial: Iterable<string> = []) {
    for (const id of initial) this.seen.add(id);
  }

  has(id: string): boolean {
    return this.seen.has(id);
  }

  reserve(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  /** Returns the requested id if free, otherwise the next free `-N` suffix. */
  allocate(base: string): string {
    if (!this.seen.has(base)) {
      this.seen.add(base);
      return base;
    }
    let suffix = 1;
    while (this.seen.has(`${base}-${suffix}`)) suffix += 1;
    const id = `${base}-${suffix}`;
    this.seen.add(id);
    return id;
  }
}
