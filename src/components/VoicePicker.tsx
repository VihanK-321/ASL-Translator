import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { chooseVoice, chosenVoice, speakAloud, useEnglishVoices } from '../utils/speech.ts';

const readable = (name: string) => name.replace(/^Microsoft /, '').replace(/ - English.*$/, '');

/** Which voice says your words out loud */
export const VoicePicker: React.FC = () => {
  const voices = useEnglishVoices();
  const [uri, setUri] = useState(chosenVoice);
  if (!voices.length) return null;
  const known = voices.some((v) => v.voiceURI === uri);
  return (
    <div className="pt-4">
      <label htmlFor="a11y-voice" className="font-semibold text-[15px] block">
        Voice
      </label>
      <div className="flex items-center gap-2 mt-2">
        <select
          id="a11y-voice"
          value={known ? uri : ''}
          onChange={(e) => {
            chooseVoice(e.target.value);
            setUri(e.target.value);
          }}
          className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-[#d9dde3] bg-white text-[14px]"
        >
          <option value="">Best on this device (picked for you)</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {readable(v.name)}
              {v.localService ? '' : ' (needs internet)'}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => speakAloud('Hello! Nice to meet you. How are you today?')}
          className="h-11 px-4 rounded-xl border border-[#d9dde3] bg-white text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer hover:border-[#8a93a3]"
        >
          <Volume2 className="w-4 h-4" aria-hidden="true" /> Hear it
        </button>
      </div>
      <p className="text-[13px] text-[#5b6372] mt-1">
        {voices.some((v) => !v.localService)
          ? 'Voices that need internet often sound more natural, but they send the words to the company that makes your browser. The app only uses one if you pick it.'
          : 'These are the voices on this device. Microsoft Edge and Google Chrome often have more natural ones.'}
      </p>
    </div>
  );
};
