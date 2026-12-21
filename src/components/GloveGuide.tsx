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
  <section className="panel panel-pad space-y-5">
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

export const GloveGuide: React.FC<Props> = ({ holdMs, repeatMs, onTryLetter }) => {
  const [demoValue, setDemoValue] = useState(900);
  const demoZone = ZONE[bendLevel(demoValue)];

  const detectable = useMemo(() => STANDARD_ASL_RULES.filter((r) => !r.appOnly), []);
  const notDetectable = useMemo(() => STANDARD_ASL_RULES.filter((r) => r.appOnly), []);
  const [picked, setPicked] = useState(detectable[0]?.letter ?? 'a');
  const pickedRule = detectable.find((r) => r.letter === picked) ?? detectable[0];

  // Position (0..100%) of a reading on the 800–1000 scale used by the meter.
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - 800) / 200) * 100));

  return (
    <div className="space-y-6">
      {/* Overview */}
      <section className="stage-band text-white rounded-3xl p-6 sm:p-8 overflow-hidden" aria-labelledby="guide-overview">
        <h2 id="guide-overview" className="font-display text-3xl sm:text-4xl font-bold leading-tight max-w-2xl">
          How the glove reads your hand
        </h2>
        <p className="text-white/70 mt-2 max-w-2xl text-[15px]">
          Five flex sensors, one on each finger, measure how far each finger bends. The app turns those
          five bends into an ASL fingerspelled letter, and the letters into English.
        </p>
        <ol className="mt-6 grid gap-3 sm:grid-cols-5">
          {FLOW.map((step, i) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="relative rounded-2xl bg-white/6 border border-white/8 p-4">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-[#ff5b2e] text-white text-[13px] font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <Icon className="w-4 h-4 text-[#ff9e7d]" aria-hidden="true" />
                  <span className="font-display font-bold">{step.title}</span>
                </div>
                <p className="text-[13px] text-white/70 mt-2 leading-snug">{step.text}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Hold to count */}
        <Section icon={Timer} title="Hold to count" sub="Why letters don't appear the instant your hand moves">
          <div className="flex items-center gap-5">
            <svg viewBox="0 0 100 100" className="w-24 h-24 -rotate-90 shrink-0" aria-hidden="true">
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
              <li>Keep holding and the same letter repeats every {(repeatMs / 1000).toFixed(1)} s, for double letters.</li>
            </ul>
          </div>
        </Section>


      {/* Connecting */}
      <Section icon={Usb} title="Connecting the glove" sub="Plug in by USB, then press Connect on the Translate page">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              icon: Laptop,
              title: 'Computer',
              ok: true,
              text: 'Chrome or Edge. Plug the glove in by USB, press Connect Arduino Glove via USB and pick the board. Runs at 9600 baud.',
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
              text: 'Use the simulator on the Translate page, or the sliders under Analog Flex Sensor Inputs, to try every letter.',
            },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="rounded-2xl bg-[#f6f7f9] border border-[#eef0f3] p-4">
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
                <p className="text-[13px] text-[#3a4150] mt-2 leading-snug">{c.text}</p>
              </div>
            );
          })}
        </div>
        <div className="rounded-2xl border border-[#eef0f3] p-4 text-[14px] space-y-1.5">
          <h4 className="font-semibold">Two glove sketches</h4>
          <p>
            <strong>asl_glove_standard</strong>: the glove matches the letter itself and sends it once you've held the
            sign. Use this one normally.
          </p>
          <p>
            <strong>asl_glove_sensor_test</strong>: sends the five raw readings ten times a second, so the bars and 3D
            hand move live and the app does the matching. Use it to check wiring.
          </p>
          <p className="text-[13px] text-[#5b6372]">
            Close the Arduino IDE's Serial Monitor before connecting: only one program can use the port at a time.
          </p>
        </div>
      </Section>
    </div>
  );
};
