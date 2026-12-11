import { useState } from 'react';
import { Check, Circle, Copy, Eye, EyeOff } from 'lucide-react';
import { evaluatePasswordPolicy } from '../shared/passwordPolicy';

interface PasswordStrengthBoxProps {
  id: string;
  label?: string;
  value: string;
  email?: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  autoComplete?: string;
  showPolicyChecklist?: boolean;
}

export function PasswordStrengthBox({
  id,
  label = 'Password',
  value,
  email,
  onChange,
  placeholder = 'Create a strong combination password',
  autoComplete = 'new-password',
  showPolicyChecklist = true,
}: PasswordStrengthBoxProps) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const policy = evaluatePasswordPolicy(value, email);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const barColor =
    policy.strengthLabel === 'Very Strong' || policy.strengthLabel === 'Strong'
      ? 'bg-emerald-500'
      : policy.strengthLabel === 'Fair'
        ? 'bg-[#E5C27D]'
        : 'bg-rose-500';

  const labelTone =
    policy.strengthLabel === 'Very Strong' || policy.strengthLabel === 'Strong'
      ? 'text-emerald-400'
      : policy.strengthLabel === 'Fair'
        ? 'text-[#E5C27D]'
        : policy.strengthLabel === 'Empty'
          ? 'text-neutral-500'
          : 'text-rose-400';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-neutral-300">
          {label}
        </label>
      </div>

      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] py-2 pr-20 pl-3.5 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
        />
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {showPolicyChecklist && value.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={copied ? 'Password copied' : 'Copy password'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-neutral-400 hover:bg-white/10 hover:text-white"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-neutral-400 hover:bg-white/10 hover:text-white"
          >
            {visible ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {showPolicyChecklist && (
        <div className="rounded-[2px] border border-white/10 bg-[#0D0D0D] p-3">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-medium text-neutral-400">
              Password Combination Strength
            </span>
            <span className={`font-semibold ${labelTone}`}>
              {policy.strengthLabel}
            </span>
          </div>
          <div
            className="mb-2.5 h-1.5 w-full overflow-hidden bg-white/10"
            role="progressbar"
            aria-label="Password strength"
            aria-valuenow={policy.score}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full transition-all duration-200 ${barColor}`}
              style={{ width: `${policy.score}%` }}
            />
          </div>

          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label="Password requirements">
            {policy.checks.map((item) => (
              <li
                key={item.id}
                className={`flex items-center gap-1.5 text-[11px] ${
                  item.passed ? 'font-medium text-emerald-400' : 'text-neutral-500'
                }`}
              >
                {item.passed ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Circle className="h-3 w-3 shrink-0 text-neutral-700" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          {!policy.valid && value.length > 0 && (
            <p className="mt-2 border-t border-white/10 pt-2 text-[11px] font-medium text-rose-400">
              All 6 criteria must pass before this password can be created.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
