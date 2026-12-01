import { useState } from 'react';
import { Check, Circle, Copy, Eye, EyeOff, Sparkles } from 'lucide-react';
import {
  evaluatePasswordPolicy,
  generateSuggestedPassword,
} from '../shared/passwordPolicy';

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

  const handleSuggest = () => {
    const generated = generateSuggestedPassword(14);
    onChange(generated);
    setVisible(true);
    setCopied(false);
  };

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
      ? 'bg-emerald-600'
      : policy.strengthLabel === 'Fair'
        ? 'bg-amber-500'
        : 'bg-rose-500';

  const labelTone =
    policy.strengthLabel === 'Very Strong' || policy.strengthLabel === 'Strong'
      ? 'text-emerald-700'
      : policy.strengthLabel === 'Fair'
        ? 'text-amber-700'
        : policy.strengthLabel === 'Empty'
          ? 'text-slate-500'
          : 'text-rose-700';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-[#0B1F4B]">
          {label}
        </label>

        {showPolicyChecklist && (
          <button
            type="button"
            onClick={handleSuggest}
            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100 transition-colors"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Suggest Strong Password</span>
          </button>
        )}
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
          className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-20 pl-3.5 text-sm text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 focus:outline-none"
        />
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {showPolicyChecklist && value.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={copied ? 'Password copied' : 'Copy password'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#0B1F4B]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#0B1F4B]"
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
        <div className="rounded-lg border border-amber-200/90 bg-[#FFFDF5] p-3">
          {/* Strength Meter */}
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-600">
              Password Combination Strength
            </span>
            <span className={`font-semibold ${labelTone}`}>
              {policy.strengthLabel}
            </span>
          </div>
          <div
            className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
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

          {/* 6 Mandatory Criteria Checklist */}
          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label="Password requirements">
            {policy.checks.map((item) => (
              <li
                key={item.id}
                className={`flex items-center gap-1.5 text-[11px] ${
                  item.passed ? 'font-medium text-emerald-700' : 'text-slate-600'
                }`}
              >
                {item.passed ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Circle className="h-3 w-3 shrink-0 text-slate-300" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          {!policy.valid && value.length > 0 && (
            <p className="mt-2 border-t border-amber-200/70 pt-2 text-[11px] font-medium text-rose-700">
              All 6 criteria must pass before this password can be created.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
