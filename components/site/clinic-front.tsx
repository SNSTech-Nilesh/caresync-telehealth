/** Drawings for the clinic front. Flat, front-on, in the same paint colours as the page. */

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
