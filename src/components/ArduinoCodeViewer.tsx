import React, { useState, useEffect } from 'react';
import { SensorReading, ASLRule } from '../types.ts';
import { getAllActiveRules, subscribeToRulesChange } from '../utils/aslRules.ts';
import { Code2, CheckCircle, Copy, Check, Sparkles } from 'lucide-react';

interface ArduinoCodeViewerProps {
  sensors: SensorReading;
  detectedLetter: string | null;
}

export const ArduinoCodeViewer: React.FC<ArduinoCodeViewerProps> = ({
  sensors,
  detectedLetter,
}) => {
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [rules, setRules] = useState<ASLRule[]>(getAllActiveRules());

  useEffect(() => {
    setRules(getAllActiveRules());
    const unsub = subscribeToRulesChange(() => {
      setRules(getAllActiveRules());
    });
    return unsub;
  }, []);

  const fullArduinoCode = `/*
 * Calibrated ASL Smart Glove Sketch
 * Source Code & Real-time Rule Evaluator
 * Pins: A0=Thumb, A1=Index, A2=Middle, A3=Ring, A4=Little
 */

int a = 0; // Thumb  (A0)
int c = 0; // Index  (A1)
int d = 0; // Middle (A2)
int b = 0; // Ring   (A3)
int e = 0; // Little (A4)

void setup() {
  pinMode(A0, INPUT);
  pinMode(A1, INPUT);
  pinMode(A2, INPUT);
  pinMode(A3, INPUT);
  pinMode(A4, INPUT);
  Serial.begin(9600);
}

void loop() {
  a = analogRead(A0); // Thumb
  c = analogRead(A1); // Index
  d = analogRead(A2); // Middle
  b = analogRead(A3); // Ring
  e = analogRead(A4); // Pinky

${rules
  .map(
    (r) => `  // ${r.title || `ASL '${r.letter.toUpperCase()}'`}${r.isCustom ? ' (Custom)' : ''}
  if (${r.conditionCode}) {
    Serial.println("${r.letter}");
    delay(2000);
  }`
  )
  .join('\n\n')}

  delay(50);
}`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(fullArduinoCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-slate-950 text-slate-200 rounded-2xl p-5 border border-slate-800 shadow-xs flex flex-col gap-3">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Source Code Logic &amp; Real-Time Match Inspector ({rules.length} Rules Active)
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded bg-slate-900 border border-slate-800 cursor-pointer"
          >
            {collapsed ? 'Expand Code' : 'Collapse'}
          </button>
          <button
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded bg-slate-900 border border-slate-800 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy C++'}
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-400">
        Live variables: <code className="text-sky-400 font-mono">a={sensors.a}</code> (thumb),{' '}
        <code className="text-teal-400 font-mono">c={sensors.c}</code> (index),{' '}
        <code className="text-emerald-400 font-mono">d={sensors.d}</code> (middle),{' '}
        <code className="text-amber-400 font-mono">b={sensors.b}</code> (ring),{' '}
        <code className="text-purple-400 font-mono">e={sensors.e}</code> (pinky)
      </div>

      {!collapsed && (
        <div className="max-h-72 overflow-y-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs border border-slate-800 space-y-1.5">
          {rules.map((rule) => {
            const isMatched = detectedLetter?.toLowerCase() === rule.letter.toLowerCase();
            return (
              <div
                key={rule.letter}
                className={`p-2.5 rounded-lg transition-all ${
                  isMatched
                    ? 'bg-emerald-950/80 border border-emerald-500/60 text-emerald-200 ring-1 ring-emerald-500/40 shadow-xs'
                    : 'text-slate-400 hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={isMatched ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
                      if ({rule.conditionCode}) &#123;
                    </span>
                    {rule.isCustom && (
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-500/40">
                        CUSTOM
                      </span>
                    )}
                  </div>
                  {isMatched && (
                    <span className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-900/60 px-2 py-0.5 rounded-full">
                      <CheckCircle className="w-3 h-3 text-emerald-400" />
                      ACTIVATED
                    </span>
                  )}
                </div>
                <div className="pl-4 text-emerald-400 font-semibold">
                  Serial.println("{rule.letter}");
                </div>
                <div className="text-slate-400">&#125;</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
