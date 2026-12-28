import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import standardSketch from '../../arduino/asl_glove_standard/asl_glove_standard.ino?raw';
import leftSketch from '../../arduino/asl_glove_left/asl_glove_left.ino?raw';
import movingSketch from '../../arduino/asl_glove_moving/asl_glove_moving.ino?raw';
import testSketch from '../../arduino/asl_glove_sensor_test/asl_glove_sensor_test.ino?raw';

const SKETCHES = [
  {
    id: 'asl_glove_standard',
    label: 'Standard',
    about: 'Matches the letter on the glove and sends it once you have held the sign. Use this one normally.',
    code: standardSketch,
  },
  {
    id: 'asl_glove_left',
    label: 'Left glove',
    about:
      'Only for a second glove, worn on your left hand for two-handed signs. Wire it like the first one: thumb to A0, index A1, middle A2, ring A3, little A4. Plug in only the left glove when you upload.',
    code: leftSketch,
  },
  {
    id: 'asl_glove_moving',
    label: 'Moving signs',
    about:
      'Sends your finger readings 20 times a second, so the app can follow signs whose fingers move. Letters still work. If you add a motion sensor, it is found by itself and hand movement counts too. Use it on the left glove too for moving signs that need both hands.',
    code: movingSketch,
  },
  {
    id: 'asl_glove_sensor_test',
    label: 'Sensor test',
    about: 'Sends the five raw readings ten times a second. Use it to check wiring and for Check fingers.',
    code: testSketch,
  },
];

/** The Arduino sketches, to read, copy or download and upload to the glove. */
export const GloveCode: React.FC<{ start?: string }> = ({ start }) => {
  const [pick, setPick] = useState(start ?? SKETCHES[0].id);
  const [copied, setCopied] = useState(false);
  const s = SKETCHES.find((x) => x.id === pick)!;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([s.code], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${s.id}.ino`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex p-1 rounded-xl bg-[#eef0f3]" role="tablist" aria-label="Glove sketch">
          {SKETCHES.map((x) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={pick === x.id}
              onClick={() => setPick(x.id)}
              className={`h-9 px-3 rounded-lg text-[13px] font-semibold cursor-pointer ${
                pick === x.id ? 'bg-white text-[#0d1321] shadow-sm' : 'text-[#5b6372] hover:text-[#0d1321]'
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={copy} className="panel-btn">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={download} className="panel-btn">
            <Download className="w-4 h-4" />
            Download .ino
          </button>
        </div>
      </div>
      <p className="text-[13px] text-[#3a4150]">{s.about}</p>
      <pre className="p-4 bg-[#0d1321] text-[#e6e8ec] rounded-2xl text-[12px] leading-relaxed font-mono max-h-72 sm:max-h-96 overflow-auto">
        {s.code}
      </pre>
      <p className="text-[13px] text-[#5b6372]">
        Open it in the Arduino IDE, pick your board and port, and press Upload. If the glove is connected in the app,
        press Disconnect first. The glove remembers which hand it is for, even after new code.
      </p>
    </div>
  );
};
