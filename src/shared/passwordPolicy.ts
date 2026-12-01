export interface PasswordCheckItem {
  id: 'minLength' | 'hasUpper' | 'hasLower' | 'hasNumber' | 'hasSymbol' | 'notWeak';
  label: string;
  passed: boolean;
}

export interface PasswordPolicyResult {
  valid: boolean;
  score: number; // 0 to 100
  strengthLabel: 'Empty' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  checks: PasswordCheckItem[];
}

const COMMON_WEAK_PATTERNS = [
  'password',
  '123456',
  '12345678',
  'qwerty',
  'letmein',
  'admin123',
  'welcome',
  'hydquant',
];

const UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const NUMBER_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%^&*_-+=?';

/**
 * Evaluates strong combination password criteria shared between frontend & backend.
 * A password MUST satisfy all criteria (no single-class passwords allowed).
 */
export function evaluatePasswordPolicy(password: string, email?: string): PasswordPolicyResult {
  const pw = password ?? '';
  const lowerPw = pw.toLowerCase();
  const emailPrefix = (email || '').trim().toLowerCase().split('@')[0] || '';

  const minLength = pw.length >= 10;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(pw);

  const containsCommon = COMMON_WEAK_PATTERNS.some((w) => lowerPw.includes(w));
  const containsEmail = emailPrefix.length >= 4 && lowerPw.includes(emailPrefix);
  const notWeak = pw.length > 0 && !containsCommon && !containsEmail;

  const checks: PasswordCheckItem[] = [
    { id: 'minLength', label: 'At least 10 characters', passed: minLength },
    { id: 'hasUpper', label: 'Uppercase letter (A–Z)', passed: hasUpper },
    { id: 'hasLower', label: 'Lowercase letter (a–z)', passed: hasLower },
    { id: 'hasNumber', label: 'Number (0–9)', passed: hasNumber },
    { id: 'hasSymbol', label: 'Special symbol (!@#$%^&*)', passed: hasSymbol },
    { id: 'notWeak', label: 'No common words or email', passed: notWeak },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const valid = passedCount === checks.length;

  let score = 0;
  if (pw.length > 0) {
    score = Math.round((passedCount / checks.length) * 85);
    if (pw.length >= 14 && valid) score = 100;
    else if (pw.length >= 12 && valid) score = 94;
  }

  let strengthLabel: PasswordPolicyResult['strengthLabel'] = 'Empty';
  if (pw.length === 0) strengthLabel = 'Empty';
  else if (valid && score >= 94) strengthLabel = 'Very Strong';
  else if (valid) strengthLabel = 'Strong';
  else if (passedCount >= 4) strengthLabel = 'Fair';
  else strengthLabel = 'Weak';

  return {
    valid,
    score,
    strengthLabel,
    checks,
  };
}

function randomIndex(max: number): number {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return arr[0] % max;
}

/**
 * Generates a cryptographically random 14-character password combining
 * uppercase, lowercase, digits, and special symbols.
 */
export function generateSuggestedPassword(length = 14): string {
  const targetLen = Math.max(12, Math.min(24, length));
  const required = [
    UPPER_CHARS[randomIndex(UPPER_CHARS.length)],
    UPPER_CHARS[randomIndex(UPPER_CHARS.length)],
    LOWER_CHARS[randomIndex(LOWER_CHARS.length)],
    LOWER_CHARS[randomIndex(LOWER_CHARS.length)],
    NUMBER_CHARS[randomIndex(NUMBER_CHARS.length)],
    NUMBER_CHARS[randomIndex(NUMBER_CHARS.length)],
    SYMBOL_CHARS[randomIndex(SYMBOL_CHARS.length)],
    SYMBOL_CHARS[randomIndex(SYMBOL_CHARS.length)],
  ];

  const allPool = UPPER_CHARS + LOWER_CHARS + NUMBER_CHARS + SYMBOL_CHARS;
  while (required.length < targetLen) {
    required.push(allPool[randomIndex(allPool.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = required.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = required[i];
    required[i] = required[j];
    required[j] = tmp;
  }

  return required.join('');
}
