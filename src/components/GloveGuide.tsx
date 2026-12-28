import React, { useMemo, useState } from 'react';
import {
  Hand,
  Cpu,
  Usb,
  Smartphone,
  Laptop,
  Radio,
  Play,
  Timer,
  Cable,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Wrench,
  BookOpen,
  MessageSquareHeart,
} from 'lucide-react';
import { STANDARD_ASL_RULES, WORD_SIGN_RULES, STRAIGHT_MAX, BENT_MIN, bendLevel, BendLevel } from '../utils/aslRules.ts';
import { SensorReading } from '../types.ts';
import { GloveCode } from './GloveCode.tsx';
import { SubTabs } from './PageNav.tsx';

export const GUIDE_PARTS = [
  { id: 'basics', label: 'The basics' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'letters', label: 'Letters' },
  { id: 'words', label: 'Word signs' },
  { id: 'connect', label: 'Connecting' },
  { id: 'wiring', label: 'Wiring' },
  { id: 'code', label: 'Arduino code' },
] as const;
export type GuidePart = (typeof GUIDE_PARTS)[number]['id'];

/**
 * The Guide page: how the glove turns finger bends into English letters.
 * Letter lists and thresholds come straight from the rule table, so this page stays
 * correct if the rules change.
 */

const FINGERS: { name: string; pin: string; variable: keyof SensorReading }[] = [
  { name: 'Thumb', pin: 'A0', variable: 'a' },
  { name: 'Index', pin: 'A1', variable: 'c' },
  { name: 'Middle', pin: 'A2', variable: 'd' },
  { name: 'Ring', pin: 'A3', variable: 'b' },
  { name: 'Little', pin: 'A4', variable: 'e' },
];

const ZONE: Record<BendLevel, { label: string; color: string; soft: string; text: string }> = {
  S: { label: 'Straight', color: '#3ddc97', soft: '#e6f9f0', text: '#0f7a4f' },
  C: { label: 'Curved', color: '#ffc24b', soft: '#fff6e0', text: '#8a5a00' },
  B: { label: 'Bent', color: '#ff5b2e', soft: '#fff3ee', text: '#c2361a' },
};

const FLOW = [
  { icon: Hand, title: 'Bend', text: 'You make a letter shape. Each finger bends its flex sensor.' },
  { icon: Cpu, title: 'Read', text: 'The Arduino reads all five sensors as numbers from 0 to 1023.' },
  { icon: BookOpen, title: 'Match', text: 'Each finger is sorted into straight, curved or bent, and the five together are matched to a letter.' },
  { icon: Timer, title: 'Hold', text: 'Hold the sign steady and the letter counts.' },
  { icon: ArrowRight, title: 'English', text: 'Letters build words on screen, and can be spoken aloud.' },
];

interface Props {
  holdMs: number;
  repeatMs: number;
  /** Show a letter's shape in the app: sets the simulated sensors and opens Translate. */
  onTryLetter: (sensors: SensorReading) => void;
}

const Section: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  sub: string;
  children: React.ReactNode;
}> = ({ icon: Icon, title, sub, children }) => (
  <section className="panel panel-pad space-y-3 sm:space-y-5">
    <div className="panel-head">
      <div className="flex items-center gap-3">
        <div className="panel-icon" aria-hidden="true">
          <Icon />
        </div>
        <div>
          <h2 className="panel-title">{title}</h2>
          <p className="panel-sub">{sub}</p>
        </div>
      </div>
    </div>
    {children}
  </section>
);

const PatternPills: React.FC<{ pattern: string }> = ({ pattern }) => (
  <span className="flex gap-1" aria-label={pattern.split('').map((l, i) => `${FINGERS[i].name} ${ZONE[l as BendLevel].label}`).join(', ')}>
    {pattern.split('').map((l, i) => (
      <span
        key={i}
        className="w-5 h-7 rounded-md text-[11px] font-bold flex items-center justify-center"
        style={{ background: ZONE[l as BendLevel].soft, color: ZONE[l as BendLevel].text }}
        title={`${FINGERS[i].name}: ${ZONE[l as BendLevel].label}`}
        aria-hidden="true"
      >
        {l}
      </span>
    ))}
  </span>
);

export const GloveGuide: React.FC<Props & { part: GuidePart; onPart: (p: GuidePart) => void }> = ({
  holdMs,
  repeatMs,
  onTryLetter,
  part,
  onPart,
}) => {
  const [demoValue, setDemoValue] = useState(900);
  const demoZone = ZONE[bendLevel(demoValue)];

  const detectable = useMemo(() => STANDARD_ASL_RULES.filter((r) => !r.appOnly), []);
  const notDetectable = useMemo(() => STANDARD_ASL_RULES.filter((r) => r.appOnly), []);
  const [picked, setPicked] = useState(detectable[0]?.letter ?? 'a');
  const pickedRule = detectable.find((r) => r.letter === picked) ?? detectable[0];

  // Position (0..100%) of a reading on the 800–1000 scale used by the meter.
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - 800) / 200) * 100));

  return (
    <div className="space-y-3 sm:space-y-6">
      <SubTabs label="How it works" tabs={GUIDE_PARTS} value={part} onChange={onPart} />

      {/* Overview */}
      {part === 'basics' && (
      <section className="stage-band text-white rounded-3xl p-4 sm:p-8 overflow-hidden" aria-labelledby="guide-overview">
        <h2 id="guide-overview" className="font-display text-2xl sm:text-4xl font-bold leading-tight max-w-2xl">
          How the glove reads your hand
        </h2>
        <p className="hidden sm:block text-white/70 mt-2 max-w-2xl text-[15px]">
          Five flex sensors, one on each finger, measure how far each finger bends. The app turns those
          five bends into an ASL fingerspelled letter, and the letters into English.
        </p>
        <ol className="mt-4 sm:mt-6 grid gap-2 sm:gap-3 sm:grid-cols-5">
          {FLOW.map((step, i) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="relative rounded-2xl bg-white/6 border border-white/8 px-3 py-2 sm:p-4">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-[#ff5b2e] text-white text-[13px] font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <Icon className="w-4 h-4 text-[#ff9e7d]" aria-hidden="true" />
                  <span className="font-display font-bold">{step.title}</span>
                </div>
                <p className="text-[13px] text-white/70 mt-0.5 sm:mt-2 leading-snug">{step.text}</p>
              </li>
            );
          })}
        </ol>
      </section>
      )}

      {part === 'sensors' && (
      <div className="grid gap-3 sm:gap-6 lg:grid-cols-2">
        {/* The five sensors */}
        <Section icon={Hand} title="The five sensors" sub="Which finger is wired to which Arduino pin">
          <ul className="space-y-2">
            {FINGERS.map((f) => (
              <li
                key={f.pin}
                className="flex items-center justify-between gap-3 px-3 py-1.5 sm:p-3 rounded-2xl bg-[#f6f7f9] border border-[#eef0f3]"
              >
                <span className="font-semibold">{f.name}</span>
                <span className="flex items-center gap-2 text-[13px] text-[#5b6372]">
                  pin
                  <code className="px-2 py-0.5 rounded-lg bg-[#0d1321] text-white font-mono text-[13px]">{f.pin}</code>
                  variable
                  <code className="px-2 py-0.5 rounded-lg bg-white border border-[#d9dde3] font-mono text-[13px]">{f.variable}</code>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-[#5b6372]">
            A flex sensor's resistance rises as it bends, so a straight finger reads about 850 and a fully bent one
            about 950.
          </p>
        </Section>

        {/* Straight, curved, bent */}
        <Section icon={Radio} title="Straight, curved or bent" sub="How a reading becomes one of three bend zones">
          <div>
            <div className="relative h-4 rounded-full overflow-hidden flex" aria-hidden="true">
              <div style={{ width: `${pos(STRAIGHT_MAX)}%`, background: ZONE.S.color }} />
              <div style={{ width: `${pos(BENT_MIN) - pos(STRAIGHT_MAX)}%`, background: ZONE.C.color }} />
              <div className="flex-1" style={{ background: ZONE.B.color }} />
            </div>
            <div className="relative h-5 text-[12px] text-[#5b6372] mt-1" aria-hidden="true">
              <span className="absolute left-0">800</span>
              <span className="absolute -translate-x-1/2" style={{ left: `${pos(STRAIGHT_MAX)}%` }}>
                {STRAIGHT_MAX}
              </span>
              <span className="absolute -translate-x-1/2" style={{ left: `${pos(BENT_MIN)}%` }}>
                {BENT_MIN}
              </span>
              <span className="absolute right-0">1000</span>
            </div>
          </div>
          <ul className="grid grid-cols-3 gap-2 text-center">
            {(['S', 'C', 'B'] as BendLevel[]).map((l) => (
              <li key={l} className="rounded-2xl p-3" style={{ background: ZONE[l].soft, color: ZONE[l].text }}>
                <div className="font-display font-bold">{ZONE[l].label}</div>
                <div className="text-[12px] mt-0.5">
                  {l === 'S' ? `under ${STRAIGHT_MAX}` : l === 'C' ? `${STRAIGHT_MAX}–${BENT_MIN}` : `over ${BENT_MIN}`}
                </div>
              </li>
            ))}
          </ul>
          <div className="rounded-2xl border border-[#eef0f3] p-4">
            <label htmlFor="zone-demo" className="flex items-center justify-between text-[14px] font-semibold">
              <span>Try it: move a reading</span>
              <span className="flex items-center gap-2">
                <span className="font-mono tabular-nums">{demoValue}</span>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[12px] font-bold"
                  style={{ background: demoZone.soft, color: demoZone.text }}
                >
                  {demoZone.label}
                </span>
              </span>
            </label>
            <input
              id="zone-demo"
              type="range"
              min={800}
              max={1000}
              value={demoValue}
              onChange={(e) => setDemoValue(Number(e.target.value))}
              className="volume-range w-full mt-2"
              aria-valuetext={`${demoValue}, ${demoZone.label}`}
            />
            <p className="text-[13px] text-[#5b6372] mt-1">
              You can move these lines for your own glove in <strong>Setup → Tune &amp; my signs</strong>.
            </p>
          </div>
        </Section>
      </div>
      )}

      {/* Bends to letters */}
      {part === 'letters' && (
      <Section
        icon={BookOpen}
        title="From five bends to a letter"
        sub="Each detectable letter has its own pattern, read thumb → little finger"
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <h4 className="font-semibold text-[15px] mb-2">
              {detectable.length} letters the glove can detect
            </h4>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Pick a letter to see its pattern">
              {detectable.map((r) => (
                <button
                  key={r.letter}
                  onClick={() => setPicked(r.letter)}
                  aria-pressed={picked === r.letter}
                  className={`w-11 h-11 max-sm:w-10 max-sm:h-10 rounded-xl font-display text-lg font-bold cursor-pointer transition-colors ${
                    picked === r.letter
                      ? 'bg-[#ff5b2e] text-white'
                      : 'bg-[#f6f7f9] border border-[#e3e6eb] text-[#0d1321] hover:border-[#ff9e7d]'
                  }`}
                >
                  {r.letter.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="text-[13px] text-[#5b6372] mt-3">
              S = straight, C = curved, B = bent. Two letters never share a pattern, so a hand shape can only ever
              mean one letter.
            </p>
            <p className="text-[13px] text-[#5b6372] mt-2">
              Bending one finger pulls the finger next to it along a little. If your hand matches no letter as it is,
              fingers that were only pulled along count as straight.
            </p>
          </div>

          {pickedRule && (
            <div className="rounded-2xl bg-[#0d1321] text-white p-4 sm:p-5" aria-live="polite">
              <div className="flex items-start justify-between gap-4">
                <span className="font-display text-4xl sm:text-6xl font-bold leading-none">{pickedRule.letter.toUpperCase()}</span>
                <button
                  onClick={() => onTryLetter(pickedRule.sampleSensors)}
                  className="h-10 px-3 rounded-xl bg-[#ff5b2e] hover:bg-[#ec4a1d] text-white text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Show on the avatar
                </button>
              </div>
              <p className="text-[14px] text-white/75 mt-3">{pickedRule.description}</p>
              <ul className="grid grid-cols-5 gap-2 mt-4">
                {pickedRule.pattern.split('').map((l, i) => (
                  <li key={i} className="text-center">
                    <div
                      className="h-9 sm:h-14 rounded-xl flex items-center justify-center font-bold"
                      style={{ background: ZONE[l as BendLevel].color, color: '#0d1321' }}
                    >
                      {l}
                    </div>
                    <div className="text-[12px] text-white/70 mt-1">{FINGERS[i].name}</div>
                    <div className="text-[11px] text-white/45">{ZONE[l as BendLevel].label}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {notDetectable.length > 0 && (
          <details className="rounded-2xl bg-[#fff6e0] border border-[#ffe1a1] p-4">
            <summary className="font-semibold text-[15px] text-[#5c3d00] cursor-pointer">
              <AlertTriangle className="w-4 h-4 inline -mt-0.5 mx-1.5" aria-hidden="true" />
              {notDetectable.length} letters the glove can't tell apart
            </summary>
            <p className="text-[13px] text-[#5c3d00] mt-1">
              These have the same finger bends as another letter. They differ in things flex sensors can't feel: which
              way the hand points (G, Q vs L; H vs U; P vs K), fingers crossing or spreading (R, V), where the thumb
              tucks (M, N, T vs S), or movement (J vs I). You can still learn them in <strong>Practice</strong>.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {notDetectable.map((r) => (
                <span
                  key={r.letter}
                  className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl bg-white border border-[#ffe1a1]"
                >
                  <span className="font-display font-bold">{r.letter.toUpperCase()}</span>
                  <PatternPills pattern={r.pattern} />
                </span>
              ))}
            </div>
          </details>
        )}
      </Section>
      )}

      {/* Word signs */}
      {part === 'words' && (
      <Section
        icon={MessageSquareHeart}
        title="Word signs"
        sub="Whole words the glove can read from hand shape alone"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {WORD_SIGN_RULES.map((r) => (
            <div key={r.letter} className="rounded-2xl bg-[#f6f7f9] border border-[#e3e6eb] p-3 sm:p-4 flex flex-col gap-2 sm:gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-display text-2xl font-bold capitalize">{r.letter}</div>
                  <p className="text-[13px] text-[#5b6372] mt-1">{r.description}</p>
                </div>
                <button
                  onClick={() => onTryLetter(r.sampleSensors)}
                  className="h-9 px-3 rounded-xl bg-[#ff5b2e] hover:bg-[#ec4a1d] text-white text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Try it
                </button>
              </div>
              <PatternPills pattern={r.pattern} />
            </div>
          ))}
        </div>
        <p className="text-[13px] sm:text-[14px] text-[#3a4150]">
          Most everyday ASL words also use movement, where the hand is, or a second hand, which flex sensors can't feel.
          The glove only knows the words whose finger bends are different from every letter. A word sign adds the whole
          word to your sentence, with spaces around it.
        </p>
        <div className="rounded-2xl bg-[#fff6f2] border border-[#ffd9cc] p-3 sm:p-4 text-[13px] sm:text-[14px] text-[#3a4150]">
          <strong>Add your own words</strong> in <strong>Setup → Tune &amp; my signs</strong>: pick a word such as hello, thank you or
          water, make its hand shape, and capture it. If that hand shape is already a letter, the app warns you, because
          saving it would replace the letter.
        </div>
      </Section>
      )}

        {/* Hold to count */}
        {part === 'basics' && (
        <Section icon={Timer} title="Hold to count" sub="Why letters don't appear the instant your hand moves">
          <div className="flex items-center gap-5">
            <svg viewBox="0 0 100 100" className="hidden sm:block w-24 h-24 -rotate-90 shrink-0" aria-hidden="true">
              <circle cx="50" cy="50" r="44" fill="none" stroke="#eef0f3" strokeWidth="8" />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="#ff5b2e"
                strokeWidth="8"
                strokeLinecap="round"
                pathLength={100}
                className="demo-ring"
              />
            </svg>
            <ul className="space-y-2 text-[14px]">
              <li>
                <strong>Hold a sign for {(holdMs / 1000).toFixed(1)} s</strong> and the ring around the letter closes,
                then the letter counts.
              </li>
              <li>Moving between signs passes through other shapes; the hold stops those from becoming stray letters.</li>
              <li>Keep holding and the same letter repeats every {(repeatMs / 1000).toFixed(1)} s, for double letters.
                After two, your hand counts as resting until your fingers move.</li>
            </ul>
          </div>
        </Section>
        )}

        {/* Wiring */}
        {part === 'wiring' && (
        <Section icon={Cable} title="Wiring each sensor" sub="A voltage divider per finger, so bending raises the reading">
          <div
            className="rounded-2xl bg-[#0d1321] text-white p-4 font-mono text-[13px] leading-relaxed overflow-x-auto"
            role="img"
            aria-label="5 volts to a 10 to 47 kilo-ohm resistor, to the analog pin, then through the flex sensor to ground"
          >
            <div>
              <span className="text-[#ffc24b]">5V</span> ── resistor (10k–47k) ──┬── <span className="text-[#ff9e7d]">A0…A4</span>
            </div>
            <div>{'                                  '}└── flex sensor ── <span className="text-[#3ddc97]">GND</span></div>
          </div>
          <ul className="space-y-2 text-[14px]">
            <li className="flex gap-2">
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#1fb57a] shrink-0" aria-hidden="true" />
              <span>The flex sensor goes on the <strong>ground</strong> side, so its reading goes up as you bend.</span>
            </li>
            <li className="flex gap-2">
              <Wrench className="w-4 h-4 mt-0.5 text-[#c2361a] shrink-0" aria-hidden="true" />
              <span>A reading that goes <strong>down</strong> when you bend means the sensor and resistor are swapped.</span>
            </li>
            <li className="flex gap-2">
              <Wrench className="w-4 h-4 mt-0.5 text-[#c2361a] shrink-0" aria-hidden="true" />
              <span>Stuck near 0 or 1023 means a loose wire or a missing resistor.</span>
            </li>
          </ul>
          <p className="text-[13px] text-[#5b6372]">
            To check, upload the <strong>Sensor test</strong> code (under Arduino code) and bend one finger
            at a time: only that finger's bar should move.
          </p>
        </Section>
        )}
        {part === 'wiring' && (
        <Section icon={Cable} title="Motion sensor (optional)" sub="Lets the glove feel your whole hand move, for signs like J and Z">
          <p className="text-[14px]">
            Use an <strong>MPU-6050</strong> on a GY-521 board, one for each glove. Unplug the glove from USB, then
            connect four wires to the Arduino Uno:
          </p>
          <table className="w-full max-w-[420px] text-[14px] text-left">
            <thead>
              <tr className="border-b border-[#e3e6eb]">
                <th scope="col" className="py-1.5">Sensor</th>
                <th scope="col" className="py-1.5">Arduino Uno</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['VCC', '5V'],
                ['GND', 'GND'],
                ['SDA', 'Digital pin 2'],
                ['SCL', 'Digital pin 3'],
              ].map(([from, to]) => (
                <tr key={from} className="border-b border-[#eef0f3]">
                  <th scope="row" className="py-1.5 font-mono">{from}</th>
                  <td className="py-1.5">{to}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="space-y-2 text-[14px]">
            <li className="flex gap-2">
              <Wrench className="w-4 h-4 mt-0.5 text-[#c2361a] shrink-0" aria-hidden="true" />
              <span>
                <strong>Not A4 and A5</strong>, which most guides show: A4 is your little finger. Leave XDA, XCL, AD0 and
                INT empty.
              </span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#1fb57a] shrink-0" aria-hidden="true" />
              <span>
                Fix it flat on the back of the hand so it can't wobble. If you move or turn it later, record your moving
                signs again.
              </span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#1fb57a] shrink-0" aria-hidden="true" />
              <span>
                Upload the <strong>Moving signs</strong> code and connect the glove. Setup → Connect then shows
                the motion sensor live. For the hand picture to tilt the right way, point the sensor's X arrow towards your
                fingers.
              </span>
            </li>
          </ul>
        </Section>
        )}

      {/* Connecting */}
      {part === 'connect' && (
      <Section icon={Usb} title="Connecting the glove" sub="Plug in by USB, then press Connect glove in Setup or on Sign to Speech">
        <div className="grid gap-2 sm:gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              icon: Laptop,
              title: 'Computer',
              ok: true,
              text: 'Chrome or Edge. Plug the glove in by USB, press Connect glove and pick it from the list. Runs at 9600 baud.',
            },
            {
              icon: Smartphone,
              title: 'Android phone',
              ok: true,
              text: 'Chrome with a USB OTG adapter. Works with boards that have native USB serial ("USB Serial Device"); CH340 or FTDI clone boards don\u2019t.',
            },
            {
              icon: Smartphone,
              title: 'iPhone and iPad',
              ok: false,
              text: 'Not possible: iPhone and iPad browsers don\u2019t let websites open USB devices.',
            },
            {
              icon: Play,
              title: 'No glove?',
              ok: true,
              text: 'Use the No glove option on Sign to Speech to try letters without the glove.',
            },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="rounded-2xl bg-[#f6f7f9] border border-[#eef0f3] p-3 sm:p-4">
                <div className="flex items-center gap-2">
                  <Icon className="w-5 h-5 text-[#0d1321]" aria-hidden="true" />
                  <h4 className="font-display font-bold">{c.title}</h4>
                  <span
                    className="ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full"
                    style={c.ok ? { background: '#e6f9f0', color: '#0f7a4f' } : { background: '#fff3ee', color: '#c2361a' }}
                  >
                    {c.ok ? 'Works' : 'Not supported'}
                  </span>
                </div>
                <p className="text-[13px] text-[#3a4150] mt-1 sm:mt-2 leading-snug">{c.text}</p>
              </div>
            );
          })}
        </div>
        <div className="rounded-2xl border border-[#eef0f3] p-4 text-[14px] space-y-1.5">
          <details className="space-y-1.5">
          <summary className="font-semibold cursor-pointer">Glove sketches: which one to use</summary>
          <p>
            <strong>asl_glove_standard</strong>: the glove matches the letter itself and sends it once you've held the
            sign. Use this one normally.
          </p>
          <p>
            <strong>asl_glove_left</strong>: only for a second glove on your left hand. It is the same, but reports its
            hand shape sooner and more often, so it's ready when your right hand signs.
          </p>
          <p>
            <strong>asl_glove_moving</strong>: sends the five readings 20 times a second and the app does the matching.
            Use it to record and read moving signs; it works on either glove, with or without a motion sensor.
          </p>
          <p>
            <strong>asl_glove_sensor_test</strong>: sends the five raw readings ten times a second, so the bars and the avatar move live and the app does the matching. Use it to check wiring.
          </p>
          <p className="text-[13px] text-[#5b6372]">
            Close the Arduino IDE's Serial Monitor before connecting: only one program can use the port at a time.
          </p>
          </details>
        </div>
      </Section>
      )}

      {/* The Arduino code */}
      {part === 'code' && (
      <Section icon={Usb} title="The glove's code" sub="The Arduino sketches to upload to the glove">
        <GloveCode />
      </Section>
      )}
    </div>
  );
};
