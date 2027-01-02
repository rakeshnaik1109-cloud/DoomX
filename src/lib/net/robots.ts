import { safeFetch, type SafeFetchOptions } from "./safe-fetch";

const AGENT_TOKEN = "doomx-academia-monitor";

interface Rule {
  allow: boolean;
  path: string;
}

/** Parses robots.txt (RFC 9309): a group naming us wins over the "*" group. */
export function parseRobots(text: string, agent = AGENT_TOKEN): Rule[] {
  const groups = new Map<string, Rule[]>();
  let agents: string[] = [];
  let lastWasAgent = false;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const line = raw.split("#")[0].trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) agents = [];
      const name = value.toLowerCase().split("/")[0].trim();
      agents.push(name);
      if (!groups.has(name)) groups.set(name, []);
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if ((key === "allow" || key === "disallow") && value) {
        for (const a of agents) groups.get(a)!.push({ allow: key === "allow", path: value });
      }
    }
  }
  return groups.get(agent) ?? groups.get("*") ?? [];
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  // Plain scanning instead of a RegExp: patterns come from third parties.
  if (!path.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    if (anchored && i === parts.length - 1) {
      return path.length - parts[i].length >= pos && path.endsWith(parts[i]);
    }
    const at = path.indexOf(parts[i], pos);
    if (at < 0) return false;
    pos = at + parts[i].length;
  }
  return !anchored || pos === path.length;
}

/** The longest matching rule wins; on a tie, allow wins. */
export function isPathAllowed(rules: Rule[], path: string): boolean {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!matches(rule.path, path)) continue;
    if (
      !best ||
      rule.path.length > best.path.length ||
      (rule.path.length === best.path.length && rule.allow)
    ) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}

export type RobotsVerdict = "allowed" | "disallowed" | "unreachable";

/** One checker per crawl run, so robots.txt is re-read on the next run. */
export function createRobotsChecker(fetchOptions: SafeFetchOptions = {}) {
  const cache = new Map<string, Promise<Rule[] | null>>();

  async function load(origin: string): Promise<Rule[] | null> {
    const res = await safeFetch(`${origin}/robots.txt`, {
      timeoutMs: 8000,
      maxBytes: 500_000,
      ...fetchOptions,
      headers: { Accept: "text/plain,*/*;q=0.5" },
    });
    if (res.status >= 200 && res.status < 300) {
      // Some sites answer every unknown path with an HTML page.
      return /^\s*</.test(res.body) ? [] : parseRobots(res.body);
    }
    // No robots.txt (4xx): no restrictions. Server errors or no answer: stay out.
    return res.status >= 400 && res.status < 500 ? [] : null;
  }

  return async function check(rawUrl: string): Promise<RobotsVerdict> {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return "disallowed";
    }
    let rules = cache.get(url.origin);
    if (!rules) {
      rules = load(url.origin);
      cache.set(url.origin, rules);
    }
    const known = await rules;
    if (!known) return "unreachable";
    return isPathAllowed(known, `${url.pathname}${url.search}`) ? "allowed" : "disallowed";
  };
}
