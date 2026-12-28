/** Drawings for the clinic front. Flat, front-on, in the same paint colours as the page. */

export function Garland({ className = '' }: { className?: string }) {
  // Marigolds and mango leaves strung across the board, as over a shop door.
  const swags = [0, 1, 2, 3];
  const w = 140;
  return (
    <svg viewBox="0 0 560 84" className={`overflow-visible ${className}`} aria-hidden="true">
      {swags.map((s) =>
        Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          const x = s * w + t * w;
          const y = 12 + Math.sin(t * Math.PI) * 26;
          return <circle key={`${s}-${i}`} cx={x} cy={y} r={7.5} fill={i % 2 ? '#e2801f' : '#f0a830'} />;
        })
      )}
      {[0, 1, 2, 3, 4].map((s) => (
        <g key={s} transform={`translate(${s * w} 12)`}>
          <path d="M0 4C-9 20-8 38 0 54 8 38 9 20 0 4Z" fill="#2f7a52" />
          <path d="M0 8V50" stroke="#1d5c3b" strokeWidth="1.2" />
          <circle r="10" fill="#d96a17" />
          <circle r="5" fill="#f0a830" />
          <circle cy="58" r="6" fill="#f0a830" />
        </g>
      ))}
    </svg>
  );
}

export function SnakePlant({ className = '' }: { className?: string }) {
  const blades: [number, number, number][] = [
    [-34, 118, -16],
    [30, 126, 14],
    [-14, 164, -5],
    [16, 150, 6],
    [0, 184, 1],
  ];
  return (
    <svg viewBox="0 0 160 280" className={className} aria-hidden="true">
      <g transform="translate(80 196)">
        {blades.map(([x, h, r], i) => (
          <g key={i} transform={`translate(${x * 0.6} 0) rotate(${r})`}>
            <path d={`M-10 6C-15 ${-h * 0.45} -9 ${-h * 0.8} 0 ${-h}C9 ${-h * 0.8} 15 ${-h * 0.45} 10 6Z`} fill={i % 2 ? '#2f7a52' : '#1f6243'} />
            <path d={`M-3 2C-5 ${-h * 0.45} -3 ${-h * 0.75} 0 ${-h * 0.92}C3 ${-h * 0.75} 5 ${-h * 0.45} 3 2Z`} fill="#6fae83" opacity=".55" />
          </g>
        ))}
      </g>
      <path d="M34 200h92l-9 72a8 8 0 0 1-8 7H51a8 8 0 0 1-8-7Z" fill="#c4683f" />
      <path d="M28 190h104v18H28z" fill="#d67c50" />
      <path d="M28 206h104v4H28z" fill="#a4523b" opacity=".5" />
    </svg>
  );
}

export function Bench({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 170" className={className} aria-hidden="true">
      <g fill="#7a4a2b">
        <path d="M34 8h12v156H34zM394 8h12v156h-12z" />
      </g>
      <rect x="22" y="14" width="396" height="20" rx="4" fill="#b87a48" />
      <rect x="22" y="44" width="396" height="20" rx="4" fill="#b87a48" />
      <path d="M22 30h396v4H22zM22 60h396v4H22z" fill="#8f5a33" opacity=".5" />
      <rect x="8" y="92" width="424" height="18" rx="4" fill="#cc8f5b" />
      <rect x="8" y="106" width="424" height="7" rx="3" fill="#8f5a33" />
      {/* Folded newspaper left on the seat */}
      <path d="M276 80l66-4 8 16h-80z" fill="#fbfaf6" />
      <path d="M286 84l50-3M284 88l34-2" stroke="#9aa39e" strokeWidth="2" />
    </svg>
  );
}

/** Stethoscope laid on the desk. */
export function Stethoscope({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 420" className={className} fill="none" strokeLinecap="round" aria-hidden="true">
      <g stroke="#17201c" strokeWidth="13">
        <path d="M92 118C84 196 150 214 150 262 150 214 216 196 208 118" />
        <path d="M150 256C150 352 244 382 252 292" />
      </g>
      <g stroke="#46524c" strokeWidth="3">
        <path d="M89 122C82 194 146 212 147 258 148 344 236 372 248 294" />
      </g>
      <g stroke="#c9d1cd" strokeWidth="8">
        <path d="M92 118C90 78 96 50 120 30M208 118C210 78 204 50 180 30" />
      </g>
      <g fill="#17201c">
        <circle cx="122" cy="27" r="9" />
        <circle cx="178" cy="27" r="9" />
      </g>
      <circle cx="252" cy="262" r="36" fill="#8f9994" />
      <circle cx="252" cy="262" r="30" fill="#dfe4e1" />
      <circle cx="252" cy="262" r="20" fill="#f4f6f5" stroke="#b9c2bd" strokeWidth="2" />
    </svg>
  );
}
