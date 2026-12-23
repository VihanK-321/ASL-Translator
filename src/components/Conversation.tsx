import React, { useEffect, useRef } from 'react';
import { Ear, Hand, MessagesSquare, RotateCcw } from 'lucide-react';

/** One finished turn: what you signed, or what the other person said. */
export interface ChatMessage {
  id: string;
  from: 'me' | 'them';
  text: string;
  at: Date;
}

/** Normal sentence case, whatever case the words were typed or signed in */
export const toCaption = (t: string) => {
  const x = t.trim().toLowerCase().replace(/\bi\b/g, 'I');
  return x ? x[0].toUpperCase() + x.slice(1) : '';
};

interface ConversationProps {
  messages: ChatMessage[];
  /** Your sentence so far, not yet answered */
  signing: string;
  onReset: () => void;
}

/** The whole conversation, both ways. The same one shows on Sign to Speech and Speech to Sign. */
export const Conversation: React.FC<ConversationProps> = ({ messages, signing, onReset }) => {
  const listRef = useRef<HTMLOListElement>(null);
  const draft = signing.trim();

  // Keep the newest words in view (scrolls only the list, not the page)
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, draft]);

  if (!messages.length && !draft) return null;

  const bubble = (key: string, mine: boolean, text: string, note: string, live = false) => (
    <li key={key} className={`flex flex-col max-w-[85%] ${mine ? 'self-end items-end' : 'self-start items-start'}`}>
      <span className="flex items-center gap-1 text-[12px] text-[#5b6372] mb-1">
        {mine ? <Hand className="w-3.5 h-3.5" aria-hidden="true" /> : <Ear className="w-3.5 h-3.5" aria-hidden="true" />}
        {note}
      </span>
      <span
        className={`px-4 py-2.5 rounded-2xl text-[16px] font-semibold break-words max-w-full text-[#0d1321] border ${
          mine ? 'bg-[#fff3ee] border-[#ff9e7d]' : 'bg-[#eef0f3] border-[#d9dde3]'
        } ${live ? 'border-dashed' : ''}`}
      >
        {toCaption(text)}
      </span>
    </li>
  );

  return (
    <section className="panel panel-pad space-y-3" aria-label="Conversation">
      <div className="flex items-center justify-between gap-3">
        <h2 className="panel-title flex items-center gap-2">
          <MessagesSquare className="w-5 h-5" aria-hidden="true" />
          Conversation
        </h2>
        <button
          onClick={onReset}
          className="min-h-10 px-3 rounded-xl text-[13px] font-semibold text-[#5b6372] hover:text-[#0d1321] hover:bg-[#eef0f3] inline-flex items-center gap-1.5 cursor-pointer"
          title="Clear both sides and start again"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Start over
        </button>
      </div>
      <ol ref={listRef} tabIndex={0} className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1" aria-label="Messages, oldest first">
        {messages.map((m) =>
          bubble(
            m.id,
            m.from === 'me',
            m.text,
            `${m.from === 'me' ? 'You signed' : 'They said'}, ${m.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
          )
        )}
        {draft && bubble('signing', true, draft, "You're signing", true)}
      </ol>
    </section>
  );
};
