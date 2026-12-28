/** A token number on its paper slip. */
export default function Token({ n, size = 'sm' }: { n: number; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={`token ${size === 'lg' ? 'h-20 min-w-24 rounded-[10px] px-5 text-[40px] leading-none' : 'h-8 min-w-11 rounded-[6px] px-2.5 text-[15px]'}`}
      style={{ '--bite': size === 'lg' ? '7px' : '4px' } as React.CSSProperties}
      aria-label={`Token ${n}`}
    >
      {n}
    </span>
  );
}
