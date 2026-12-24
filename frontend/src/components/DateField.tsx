import { useRef, useState } from 'react';

interface DateFieldProps {
  value: string;
  onChange: (value: string) => void;
  ariaInvalid?: boolean;
  autoFocus?: boolean;
}

function isoToDisplay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function digitsToIso(digits: string): string {
  if (digits.length !== 8) return '';
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return '';
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDigits(digits: string): string {
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter((part) => part.length > 0);
  return parts.join('/');
}

export function DateField({ value, onChange, ariaInvalid, autoFocus }: DateFieldProps) {
  const [text, setText] = useState(() => isoToDisplay(value));
  const nativeRef = useRef<HTMLInputElement>(null);

  const handleTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    setText(formatDigits(digits));
    onChange(digits.length === 8 ? digitsToIso(digits) : '');
  };

  const handleNativeChange = (iso: string) => {
    setText(isoToDisplay(iso));
    onChange(iso);
  };

  const openPicker = () => {
    const input = nativeRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // Некоторые встроенные браузеры блокируют showPicker без доверенного жеста; продолжаем дальше.
      }
    }
    input.focus();
    input.click();
  };

  return (
    <div className="date-field">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder="дд/мм/гггг"
        autoFocus={autoFocus}
        aria-invalid={ariaInvalid}
        value={text}
        onChange={(event) => handleTextChange(event.target.value)}
      />
      <button type="button" className="date-picker-button" aria-label="Выбрать дату из календаря" onClick={openPicker}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <rect x="2" y="3" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M5 1.75v2.5M11 1.75v2.5M2 6.25h12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <input
        ref={nativeRef}
        type="date"
        className="date-native"
        tabIndex={-1}
        aria-hidden="true"
        value={isoToDisplay(value) ? value : ''}
        onChange={(event) => handleNativeChange(event.target.value)}
      />
    </div>
  );
}
