/** Wordmark with a small token-slip mark, the same shape used for token numbers. */
export default function Logo({ suffix }: { suffix?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-[17px] font-semibold leading-none">
      <span className="token h-6 w-5 rounded-[4px]" style={{ '--bite': '3px' } as React.CSSProperties} aria-hidden="true">
        <span className="h-2.5 w-[2px] bg-white" />
      </span>
      <span>
        CareSync{suffix ? <span className="font-normal text-muted"> {suffix}</span> : null}
      </span>
    </span>
  );
}
