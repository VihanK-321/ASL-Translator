import React from 'react';
import { SensorReading } from '../types.ts';
import { zoneName } from '../utils/aslRules.ts';

interface HandVisualizerProps {
  sensors: SensorReading;
  detectedLetter: string | null;
}

export const HandVisualizer: React.FC<HandVisualizerProps> = ({ sensors, detectedLetter }) => {
  // Determine flexion levels (percentage between 0 and 1023)
  const getFlexPct = (val: number) => Math.min(100, Math.max(0, Math.round((val / 1023) * 100)));

  // In the Arduino code:
  // a = Thumb (A0)
  // c = Index (A1)
  // d = Middle (A2)
  // b = Ring (A3)
  // e = Little (A4)
  const fingers = [
    {
      id: 'thumb',
      name: 'Thumb',
      pin: 'A0',
      variable: 'a',
      value: sensors.a,
      pct: getFlexPct(sensors.a),
      color: '#0284c7', // sky-600
    },
    {
      id: 'index',
      name: 'Index',
      pin: 'A1',
      variable: 'c',
      value: sensors.c,
      pct: getFlexPct(sensors.c),
      color: '#0d9488', // teal-600
    },
    {
      id: 'middle',
      name: 'Middle',
      pin: 'A2',
      variable: 'd',
      value: sensors.d,
      pct: getFlexPct(sensors.d),
      color: '#16a34a', // green-600
    },
    {
      id: 'ring',
      name: 'Ring',
      pin: 'A3',
      variable: 'b',
      value: sensors.b,
      pct: getFlexPct(sensors.b),
      color: '#d97706', // amber-600
    },
    {
      id: 'pinky',
      name: 'Little (Pinky)',
      pin: 'A4',
      variable: 'e',
      value: sensors.e,
      pct: getFlexPct(sensors.e),
      color: '#9333ea', // purple-600
    },
  ];

  return (
    <div className="bg-slate-900 text-slate-100 rounded-2xl p-5 border border-slate-800 shadow-sm flex flex-col justify-between">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-4">
        <div>
          <h3 className="text-sm font-semibold tracking-wide uppercase text-slate-400">
            5-Channel Flex Glove Diagram
          </h3>
          <p className="text-xs text-slate-400">Pinout mapped to user Arduino sketch</p>
        </div>
        {detectedLetter ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-full text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Detected: {detectedLetter.toUpperCase()}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 text-slate-400 rounded-full text-xs font-medium">
            No match
          </span>
        )}
      </div>

      {/* Visual SVG Glove Anatomy */}
      <div className="relative flex items-center justify-center py-2">
        <svg viewBox="0 0 320 280" className="w-full max-w-[340px] h-auto drop-shadow-md">
          {/* Palm Base */}
          <path
            d="M 90 240 C 80 180, 85 140, 110 130 C 130 120, 220 120, 240 140 C 255 160, 250 210, 230 240 Z"
            fill="#1e293b"
            stroke="#334155"
            strokeWidth="3"
          />

          {/* Wrist band */}
          <rect x="95" y="240" width="130" height="30" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="2" />
          <text x="160" y="258" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">
            ARDUINO GLOVE
          </text>

          {/* Thumb (A0, variable 'a') */}
          <g>
            <path
              d="M 105 170 C 70 160, 45 140, 40 115 C 38 105, 52 95, 65 105 C 75 115, 95 140, 115 155 Z"
              fill={sensors.a > 900 ? '#0284c7' : '#1e293b'}
              stroke={sensors.a > 900 ? '#38bdf8' : '#334155'}
              strokeWidth="2.5"
              className="transition-colors duration-200"
            />
            {/* Flex sensor ribbon */}
            <path
              d="M 50 110 Q 75 135 100 160"
              stroke="#38bdf8"
              strokeWidth="3"
              strokeDasharray={sensors.a > 900 ? 'none' : '4 2'}
            />
            <circle cx="45" cy="110" r="4" fill="#38bdf8" />
            <text x="35" y="90" fill="#38bdf8" fontSize="11" fontWeight="bold">
              A0 (a)
            </text>
            <text x="35" y="102" fill="#94a3b8" fontSize="10">
              {sensors.a}
            </text>
          </g>

          {/* Index Finger (A1, variable 'c') */}
          <g>
            <path
              d="M 115 130 C 115 80, 116 45, 128 35 C 138 35, 142 55, 142 125 Z"
              fill={sensors.c > 900 ? '#0d9488' : '#1e293b'}
              stroke={sensors.c > 900 ? '#2dd4bf' : '#334155'}
              strokeWidth="2.5"
              className="transition-colors duration-200"
            />
            <line x1="128" y1="40" x2="128" y2="125" stroke="#2dd4bf" strokeWidth="3" />
            <circle cx="128" cy="35" r="4" fill="#2dd4bf" />
            <text x="128" y="16" textAnchor="middle" fill="#2dd4bf" fontSize="11" fontWeight="bold">
              A1 (c)
            </text>
            <text x="128" y="27" textAnchor="middle" fill="#94a3b8" fontSize="10">
              {sensors.c}
            </text>
          </g>

          {/* Middle Finger (A2, variable 'd') */}
          <g>
            <path
              d="M 148 123 C 148 70, 150 30, 163 20 C 174 20, 178 45, 178 123 Z"
              fill={sensors.d > 900 ? '#16a34a' : '#1e293b'}
              stroke={sensors.d > 900 ? '#4ade80' : '#334155'}
              strokeWidth="2.5"
              className="transition-colors duration-200"
            />
            <line x1="163" y1="25" x2="163" y2="120" stroke="#4ade80" strokeWidth="3" />
            <circle cx="163" cy="20" r="4" fill="#4ade80" />
            <text x="163" y="8" textAnchor="middle" fill="#4ade80" fontSize="11" fontWeight="bold">
              A2 (d)
            </text>
            <text x="163" y="19" textAnchor="middle" fill="#94a3b8" fontSize="10">
              {sensors.d}
            </text>
          </g>

          {/* Ring Finger (A3, variable 'b') */}
          <g>
            <path
              d="M 184 125 C 184 75, 186 45, 198 35 C 209 35, 212 55, 212 127 Z"
              fill={sensors.b > 900 ? '#d97706' : '#1e293b'}
              stroke={sensors.b > 900 ? '#fbbf24' : '#334155'}
              strokeWidth="2.5"
              className="transition-colors duration-200"
            />
            <line x1="198" y1="40" x2="198" y2="125" stroke="#fbbf24" strokeWidth="3" />
            <circle cx="198" cy="35" r="4" fill="#fbbf24" />
            <text x="198" y="16" textAnchor="middle" fill="#fbbf24" fontSize="11" fontWeight="bold">
              A3 (b)
            </text>
            <text x="198" y="27" textAnchor="middle" fill="#94a3b8" fontSize="10">
              {sensors.b}
            </text>
          </g>

          {/* Little / Pinky Finger (A4, variable 'e') */}
          <g>
            <path
              d="M 218 135 C 225 90, 230 65, 240 60 C 250 60, 252 80, 246 142 Z"
              fill={sensors.e > 900 ? '#9333ea' : '#1e293b'}
              stroke={sensors.e > 900 ? '#c084fc' : '#334155'}
              strokeWidth="2.5"
              className="transition-colors duration-200"
            />
            <line x1="240" y1="65" x2="236" y2="140" stroke="#c084fc" strokeWidth="3" />
            <circle cx="240" cy="60" r="4" fill="#c084fc" />
            <text x="268" y="55" fill="#c084fc" fontSize="11" fontWeight="bold">
              A4 (e)
            </text>
            <text x="268" y="67" fill="#94a3b8" fontSize="10">
              {sensors.e}
            </text>
          </g>
        </svg>
      </div>

      {/* Sensor Bars Grid */}
      <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-800">
        {fingers.map((f) => {
          const zone = zoneName(f.value);
          const isHigh = zone !== 'Straight';
          return (
            <div key={f.id} className="text-center bg-slate-800/60 rounded-xl p-2 border border-slate-700/60">
              <div className="text-[11px] font-bold text-slate-300 truncate">{f.name}</div>
              <div className="text-[10px] text-slate-400">
                {f.pin} / <code className="text-sky-300 font-mono">{f.variable}</code>
              </div>
              <div className="my-1.5 h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${f.pct}%`,
                    backgroundColor: isHigh ? '#22c55e' : '#38bdf8',
                  }}
                />
              </div>
              <div className="font-mono text-xs font-semibold text-slate-100">{f.value}</div>
              <div className={`text-[9px] font-medium ${isHigh ? 'text-amber-400' : 'text-slate-400'}`}>
                {zone}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
