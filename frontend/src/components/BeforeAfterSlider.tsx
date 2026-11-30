import { useState } from 'react';

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  alt?: string;
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  alt = 'Confronto Prima e Dopo',
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState(50);

  return (
    <div className="relative w-full aspect-[16/10] overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900 select-none">
      <img
        src={afterUrl}
        alt={`${alt} - Dopo`}
        className="absolute inset-0 h-full w-full object-cover"
        loading="lazy"
      />
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={beforeUrl}
          alt={`${alt} - Prima`}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>

      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900/90 text-xs font-bold text-white shadow-lg">
          ↔
        </div>
      </div>

      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-300">
        Prima
      </span>
      <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
        Dopo
      </span>

      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Confronta immagine Prima e Dopo"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
