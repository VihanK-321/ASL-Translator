import React, { useState, useEffect } from 'react';
import { SensorReading, ASLRule } from '../types.ts';
import { getAllActiveRules, subscribeToRulesChange } from '../utils/aslRules.ts';
import { generateGloveSketch } from '../utils/arduinoSketch.ts';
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
  // appOnly letters share their finger bends with another letter, so the glove can't detect them.
  const activeSketchRules = () => getAllActiveRules().filter((r) => !r.appOnly);
  const [rules, setRules] = useState<ASLRule[]>(activeSketchRules());

  useEffect(() => {
    setRules(activeSketchRules());
    const unsub = subscribeToRulesChange(() => {
      setRules(activeSketchRules());
    });
    return unsub;
  }, []);

  const fullArduinoCode = generateGloveSketch({ customRules: rules.filter((r) => r.isCustom) });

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
