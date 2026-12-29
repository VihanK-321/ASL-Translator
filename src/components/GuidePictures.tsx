import React from 'react';
import pinData from '../assets/guide/pins.json';

/**
 * Pictures for the guides, each with numbered markers explained in a list under it.
 * The screenshots and their marker places come from scripts/guide-pictures.mjs; the glove and the
 * wiring are drawn here.
 */
const FILES = import.meta.glob<string>('../assets/guide/*.webp', { eager: true, import: 'default', query: '?url' });
const file = (name: string) => FILES[`../assets/guide/${name}.webp`];
const PLACES = pinData as unknown as Record<string, { w: number; h: number; at: Record<string, number[]> }>;

const PIN = '#1d4ed8';

const Badge: React.FC<{ n: number }> = ({ n }) => (
  <span
    className="w-6 h-6 shrink-0 rounded-full text-white text-[13px] font-bold inline-flex items-center justify-center"
    style={{ background: PIN }}
  >
    {n}
  </span>
);

/** What each number in the picture is. */
const Key: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ol className="sm:columns-2 gap-x-6 text-[14px] leading-snug list-none">
    {items.map((it, i) => (
      <li key={i} className="flex gap-2.5 pb-2.5 break-inside-avoid">
        <Badge n={i + 1} />
        <span className="pt-0.5 min-w-0">{it}</span>
      </li>
    ))}
  </ol>
);

type ScreenName = 'top' | 'glove' | 'speech' | 'connect' | 'tune' | 'practice';

/** A real screenshot of a page: the phone one on phones, the computer one on wider screens. */
export const ScreenPicture: React.FC<{
  name: ScreenName;
  alt: string;
  /** Marker name in pins.json, and what it is. Numbered in this order. */
  items: [string, React.ReactNode][];
}> = ({ name, alt, items }) => (
  <figure className="space-y-3 py-1">
    {[name, `${name}-phone`].map((key) => {
      const { w, h, at } = PLACES[key];
      const phone = key !== name;
      return (
        <div
          key={key}
          className={`relative rounded-xl border border-[#d9dde3] ${phone ? 'sm:hidden max-w-[330px] mx-auto' : 'hidden sm:block'}`}
          style={phone ? undefined : { maxWidth: Math.min(w, 860) }}
        >
          <img src={file(key)} alt={alt} width={w} height={h} loading="lazy" decoding="async" className="block w-full h-auto rounded-xl" />
          {items.map(([pin], i) =>
            at[pin] ? (
              <span
                key={pin}
                aria-hidden="true"
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow-md flex"
                style={{ left: `${at[pin][0]}%`, top: `${at[pin][1]}%` }}
              >
                <Badge n={i + 1} />
              </span>
            ) : null,
          )}
        </div>
      );
    })}
    <figcaption>
      <Key items={items.map(([, text]) => text)} />
    </figcaption>
  </figure>
);

const SvgPin: React.FC<{ n: number; x: number; y: number }> = ({ n, x, y }) => (
  <g>
    <circle cx={x} cy={y} r="14" fill={PIN} stroke="#fff" strokeWidth="2.5" />
    <text x={x} y={y + 5} textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">
      {n}
    </text>
  </g>
);

/** Finger lines of a right hand seen from the back, thumb to little: base, tip. */
const FINGER_LINES = [
  [142, 352, 74, 262],
  [156, 262, 138, 122],
  [196, 254, 192, 88],
  [236, 260, 248, 110],
  [272, 280, 300, 168],
];

/** The glove from the back of the right hand, without markers. `label` writes Arduino on the board (not on small or mirrored ones). */
const GloveDrawing: React.FC<{ label?: boolean }> = ({ label }) => (
  <g strokeLinecap="round" strokeLinejoin="round">
    {/* Sleeve and glove */}
    <path d="M150 400 L142 540 L282 540 L274 400 Z" fill="#c9d0db" />
    <path d="M134 268 Q134 236 170 238 L262 244 Q294 250 292 288 L284 392 Q280 424 250 424 L176 424 Q148 424 142 392 Z" fill="#3a4559" />
    {FINGER_LINES.map(([x1, y1, x2, y2], i) => (
      <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#3a4559" strokeWidth={i === 0 ? 46 : 42} />
    ))}
    <line x1="142" y1="352" x2="176" y2="380" stroke="#3a4559" strokeWidth="46" />
    {/* Wires from each sensor to the Arduino */}
    {FINGER_LINES.map(([x1, y1], i) => (
      <path
        key={i}
        d={`M${x1} ${y1} C${x1} ${y1 + 70} ${188 + i * 12} 380 ${188 + i * 12} 446`}
        fill="none"
        stroke="#aab4c4"
        strokeWidth="2.5"
      />
    ))}
    {/* Flex sensors */}
    {FINGER_LINES.map(([x1, y1, x2, y2], i) => (
      <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ff7a52" strokeWidth="12" />
    ))}
    {/* Motion sensor, its arrow towards the fingers */}
    <rect x="182" y="296" width="62" height="54" rx="6" fill="#2563a8" stroke="#fff" strokeWidth="2" />
    <path d="M213 338 V310 M204 319 L213 309 L222 319" fill="none" stroke="#fff" strokeWidth="4" />
    {/* Arduino and its cable */}
    <path d="M212 520 V600" stroke="#0d1321" strokeWidth="9" />
    <rect x="164" y="444" width="96" height="76" rx="8" fill="#0e7c86" stroke="#fff" strokeWidth="2" />
    <rect x="198" y="502" width="28" height="24" rx="3" fill="#c3cad5" />
    {label && (
      <text x="212" y="480" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">
        Arduino
      </text>
    )}
  </g>
);

const Drawing: React.FC<{ box: string; label: string; max: number; children: React.ReactNode }> = ({ box, label, max, children }) => (
  <svg
    viewBox={box}
    role="img"
    aria-label={label}
    className="block w-full h-auto mx-auto rounded-xl bg-[#f3f5f8] border border-[#e3e6eb]"
    style={{ maxWidth: max, fontFamily: 'inherit' }}
  >
    {children}
  </svg>
);

/** Where each part goes on the glove. */
export const GlovePicture: React.FC<{ /** Name the Arduino pins too */ pins?: boolean }> = ({ pins }) => {
  const pin = (p: string) => (pins ? <> (pin {p})</> : null);
  return (
    <figure className="flex flex-col sm:flex-row gap-4 sm:items-center py-1">
      <div className="w-full sm:w-[300px] shrink-0">
        <Drawing
          box="20 50 340 560"
          max={300}
          label="The back of a right-hand glove, fingers up: a bend sensor along each finger, a motion sensor on the back of the hand, the Arduino at the wrist and a USB cable below it"
        >
          <GloveDrawing label />
          {FINGER_LINES.map(([, , x, y], i) => (
            <SvgPin key={i} n={i + 1} x={x} y={y - 6} />
          ))}
          <SvgPin n={6} x={250} y={298} />
          <SvgPin n={7} x={264} y={446} />
          <SvgPin n={8} x={234} y={574} />
        </Drawing>
      </div>
      <figcaption className="min-w-0 space-y-2">
        <p className="text-[14px] font-semibold">The right glove, from the back of your hand</p>
        <ol className="space-y-2 text-[14px] leading-snug list-none">
          {[
            <><strong>Thumb</strong> bend sensor{pin('A0')}</>,
            <><strong>Index</strong> finger bend sensor{pin('A1')}</>,
            <><strong>Middle</strong> finger bend sensor{pin('A2')}</>,
            <><strong>Ring</strong> finger bend sensor{pin('A3')}</>,
            <><strong>Little</strong> finger bend sensor{pin('A4')}</>,
            <><strong>Motion sensor</strong> (optional): flat on the back of the hand, its X arrow towards your fingers</>,
            <><strong>Arduino</strong>: near your wrist, where it doesn't stop your hand bending</>,
            <><strong>USB cable</strong>: to your computer or Android phone</>,
          ].map((it, i) => (
            <li key={i} className="flex gap-2.5">
              <Badge n={i + 1} />
              <span className="pt-0.5 min-w-0">{it}</span>
            </li>
          ))}
        </ol>
        <p className="text-[13px] text-[#5b6372]">
          Each sensor lies along the back of its finger, over the knuckles. A left glove is the mirror image, with the
          thumb still first.
        </p>
      </figcaption>
    </figure>
  );
};

/** Two gloves on one computer. */
export const TwoGlovesPicture: React.FC = () => (
  <figure className="py-1">
    <Drawing box="0 0 420 330" max={420} label="Left glove and right glove, thumbs towards each other, each with its own USB cable to the same computer">
      {/* Backs of both hands facing you: the thumbs are on the inside */}
      <g transform="translate(166 0) scale(-0.42 0.42)">
        <GloveDrawing />
      </g>
      <g transform="translate(254 0) scale(0.42)">
        <GloveDrawing />
      </g>
      <g fill="none" stroke="#0d1321" strokeWidth="4">
        <path d="M77 250 V288 H150" />
        <path d="M343 250 V288 H270" />
      </g>
      <rect x="158" y="236" width="104" height="66" rx="6" fill="#0d1321" />
      <rect x="165" y="243" width="90" height="52" rx="3" fill="#fff" />
      <text x="210" y="274" textAnchor="middle" fontSize="13" fontWeight="700" fill="#c2361a">Easy ASL</text>
      <path d="M144 302 H276 L282 312 H138 Z" fill="#5b6372" />
      <g fontSize="15" fontWeight="700" fill="#0d1321" textAnchor="middle">
        <text x="77" y="22">Left glove</text>
        <text x="343" y="22">Right glove</text>
      </g>
    </Drawing>
  </figure>
);

/** How an iPhone shows a glove that is plugged in somewhere else. */
export const OtherDevicePicture: React.FC = () => (
  <figure className="py-1">
    <Drawing box="0 0 420 190" max={480} label="The glove goes by USB to a computer or Android phone, which sends your letters to an iPhone or iPad signed in to the same account">
      <g transform="translate(6 2) scale(0.25)">
        <GloveDrawing />
      </g>
      <path d="M59 150 V166 H128 V112 H146" fill="none" stroke="#0d1321" strokeWidth="3.5" />
      <text x="98" y="184" textAnchor="middle" fontSize="13" fill="#3a4150">USB cable</text>
      <rect x="148" y="64" width="98" height="62" rx="6" fill="#0d1321" />
      <rect x="154" y="70" width="86" height="50" rx="3" fill="#fff" />
      <text x="197" y="101" textAnchor="middle" fontSize="14" fontWeight="700" fill="#c2361a">HELLO</text>
      <path d="M136 126 H258 L264 135 H130 Z" fill="#5b6372" />
      <path d="M262 96 H318 M308 87 L319 96 L308 105" fill="none" stroke={PIN} strokeWidth="3.5" />
      <rect x="330" y="46" width="60" height="104" rx="11" fill="#0d1321" />
      <rect x="335" y="53" width="50" height="90" rx="6" fill="#fff" />
      <text x="360" y="102" textAnchor="middle" fontSize="13" fontWeight="700" fill="#c2361a">HELLO</text>
      <g fontSize="13" fontWeight="600" fill="#0d1321" textAnchor="middle">
        <text x="197" y="36">Computer or</text>
        <text x="197" y="52">Android phone</text>
        <text x="360" y="34">iPhone or iPad</text>
      </g>
      <text x="290" y="170" textAnchor="middle" fontSize="13" fill="#3a4150">Same account on both</text>
    </Drawing>
  </figure>
);

const FINGER_PINS = [
  ['Thumb', 'A0'],
  ['Index', 'A1'],
  ['Middle', 'A2'],
  ['Ring', 'A3'],
  ['Little', 'A4'],
];

/** The five bend sensors: 5V, resistor, pin, sensor, GND. */
export const SensorWiringPicture: React.FC = () => (
  <Drawing
    box="0 0 420 424"
    max={520}
    label="Five rows, one per finger. Each goes from 5 volts through a 10 to 47 kilo-ohm resistor to its Arduino pin, A0 thumb, A1 index, A2 middle, A3 ring, A4 little, and from that same point through the flex sensor to ground"
  >
    <g strokeLinecap="round">
      <line x1="34" y1="44" x2="34" y2="380" stroke="#d92d20" strokeWidth="5" />
      <line x1="386" y1="44" x2="386" y2="380" stroke="#0d1321" strokeWidth="5" />
    </g>
    {[['5V', 34, '#d92d20'], ['GND', 386, '#0d1321']].map(([t, x, c]) => (
      <g key={t}>
        <rect x={Number(x) - 26} y="14" width="52" height="28" rx="7" fill={String(c)} />
        <text x={x} y="34" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">{t}</text>
      </g>
    ))}
    {FINGER_PINS.map(([finger, pin], i) => {
      const y = 92 + i * 66;
      return (
        <g key={pin}>
          <line x1="34" y1={y} x2="386" y2={y} stroke="#5b6372" strokeWidth="3" />
          <circle cx="34" cy={y} r="5.5" fill="#d92d20" />
          <circle cx="386" cy={y} r="5.5" fill="#0d1321" />
          <rect x="66" y={y - 10} width="64" height="20" rx="8" fill="#e8cf9f" stroke="#a37b34" strokeWidth="1.5" />
          {[80, 92, 104].map((x, k) => (
            <rect key={x} x={x} y={y - 10} width="5" height="20" fill={['#7a4a1d', '#0d1321', '#d9822b'][k]} />
          ))}
          <rect x="160" y={y - 16} width="50" height="32" rx="8" fill="#0e7c86" stroke="#fff" strokeWidth="2" />
          <text x="185" y={y + 6} textAnchor="middle" fontSize="17" fontWeight="700" fill="#fff">{pin}</text>
          <rect x="240" y={y - 9} width="116" height="18" rx="4" fill="#ff7a52" stroke="#c2361a" strokeWidth="1.5" />
          <text x="298" y={y - 17} textAnchor="middle" fontSize="15" fontWeight="700" fill="#0d1321">{finger}</text>
        </g>
      );
    })}
    <g fontSize="14" fill="#3a4150" textAnchor="middle">
      <text x="98" y="390">Resistor</text>
      <text x="98" y="408">10k–47k</text>
      <text x="185" y="390">Arduino</text>
      <text x="185" y="408">pin</text>
      <text x="298" y="390">Flex sensor</text>
    </g>
  </Drawing>
);

/** The motion sensor's four wires to an Arduino Uno. */
export const MotionWiringPicture: React.FC = () => {
  // Header places on the Uno, left to right with its USB socket on the left
  const top = ['', '', '', 'GND', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'];
  const bottom = ['', '', '', '3.3V', '5V', 'GND', 'GND', 'VIN', '', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  const topX = (i: number) => 82 + i * 18;
  const botX = (i: number) => 112 + i * 18.8;
  const board = ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'];
  const boardX = (i: number) => 145 + i * 26;
  const wires = [
    { d: `M${boardX(0)} 118 V146 H24 V452 H${botX(4)} V404`, c: '#d92d20' },
    { d: `M${boardX(1)} 118 V162 H40 V436 H${botX(5)} V404`, c: '#0d1321' },
    { d: `M${boardX(2)} 118 V178 H${topX(14)} V232`, c: '#d98a00' },
    { d: `M${boardX(3)} 118 V146 H${topX(15)} V232`, c: '#1d4ed8' },
  ];
  return (
    <Drawing
      box="0 0 420 500"
      max={520}
      label="Motion sensor to Arduino Uno: VCC to 5V, GND to GND, SCL to digital pin 3, SDA to digital pin 2. XDA, XCL, AD0 and INT stay empty"
    >
      <text x="236" y="28" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0d1321">Motion sensor (GY-521)</text>
      <rect x="126" y="40" width="220" height="86" rx="8" fill="#2563a8" />
      <rect x="216" y="50" width="26" height="24" rx="2" fill="#0d1321" />
      {board.map((t, i) => (
        <g key={t}>
          <text x={boardX(i)} y="100" textAnchor="middle" fontSize="11" fontWeight="700" fill={i < 4 ? '#fff' : '#a9c4e4'}>{t}</text>
          <circle cx={boardX(i)} cy="114" r="5" fill={i < 4 ? '#ffd166' : '#7fa3cc'} />
        </g>
      ))}
      {/* Arduino Uno */}
      <rect x="60" y="220" width="346" height="196" rx="12" fill="#0e7c86" />
      <rect x="48" y="252" width="52" height="46" rx="3" fill="#c3cad5" stroke="#8a93a3" />
      <text x="74" y="280" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0d1321">USB</text>
      <text x="240" y="326" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff">Arduino Uno</text>
      <rect x={topX(0) - 9} y="225" width="324" height="16" rx="2" fill="#0d1321" />
      <rect x={botX(0) - 9} y="396" width="281" height="16" rx="2" fill="#0d1321" />
      {top.map((t, i) => {
        const on = t === '3' || t === '2';
        return (
          <g key={i}>
            <rect x={topX(i) - 4} y="229" width="8" height="8" fill={on ? '#ffd166' : '#5b6372'} />
            <text x={topX(i)} y={on ? 262 : 256} textAnchor="middle" fontSize={on ? 19 : 10} fontWeight={on ? 700 : 400} fill={on ? '#ffd166' : '#d3eef0'}>{t}</text>
          </g>
        );
      })}
      {bottom.map((t, i) => {
        const on = i === 4 || i === 5;
        return (
          <g key={i}>
            <rect x={botX(i) - 4} y="400" width="8" height="8" fill={on ? '#ffd166' : '#5b6372'} />
            {on ? (
              <text x={i === 4 ? botX(4) + 6 : botX(5) - 6} y="386" textAnchor={i === 4 ? 'end' : 'start'} fontSize="16" fontWeight="700" fill="#ffd166">{t}</text>
            ) : (
              i > 7 && <text x={botX(i)} y="390" textAnchor="middle" fontSize="10" fill="#d3eef0">{t}</text>
            )}
          </g>
        );
      })}
      {wires.map((w) => (
        <g key={w.c} fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={w.d} stroke="#fff" strokeWidth="8" />
          <path d={w.d} stroke={w.c} strokeWidth="4.5" />
        </g>
      ))}
      <g fontSize="13" fontWeight="600">
        {[['VCC → 5V', '#b42318', 14], ['GND → GND', '#0d1321', 104], ['SCL → 3', '#8a5a00', 212], ['SDA → 2', '#1d4ed8', 312]].map(([t, c, x]) => (
          <text key={t} x={Number(x) + 6} y="486" fill={String(c)}>{t}</text>
        ))}
      </g>
    </Drawing>
  );
};
