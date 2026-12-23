/** Finds text that looks like a credential, so that it never reaches a memory file that every later session reads. */

const PATTERNS: [string, RegExp][] = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['an AWS access key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['a GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['a Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['an API key', /\b(?:sk|rk|pk)-(?:[a-z]+-)?[A-Za-z0-9_-]{20,}/],
  ['a JSON web token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['a password in a URL', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]{3,}@/i],
  // `KEY=value` and `password: value`, the shape of `.env` files and config. Placeholders such as `<token>` or `$TOKEN` pass.
  ['a secret value', /\b[A-Za-z0-9_]*(?:api[_-]?key|secret|token|passw(?:or)?d|passwd|credential|private[_-]?key)[A-Za-z0-9_]*\s*[:=]\s*["']?(?![<$%{])[^\s"'<>]{8,}/i],
]

/** What kind of secret the text seems to hold, or undefined when it holds none. */
export function findSecret(text: string): string | undefined {
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0]
}
