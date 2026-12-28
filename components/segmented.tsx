'use client';

/** Two to four exclusive choices. */
export default function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  large,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  /** Full width with 48px targets, for the patient site. */
  large?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`rounded-[10px] bg-ink/[0.07] p-1 ${large ? 'flex w-full' : 'inline-flex'}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={o.disabled}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`${large ? 'h-10 flex-1 text-[15px]' : 'h-8 text-sm'} cursor-pointer whitespace-nowrap rounded-[6px] px-3 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
            value === o.value ? 'bg-card font-medium text-ink shadow-[0_1px_3px_rgb(0_0_0/0.16)]' : 'text-soft hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
