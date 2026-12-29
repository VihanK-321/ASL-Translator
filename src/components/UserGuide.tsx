import React from 'react';
import { HomeScreenSteps } from './HomeScreenSteps.tsx';
import {
  Hand,
  MessageCircle,
  GraduationCap,
  Plug,
  Smartphone,
  LifeBuoy,
  Rocket,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Wrench,
  Map as MapIcon,
} from 'lucide-react';
import { GlovePicture, OtherDevicePicture, ScreenPicture, TwoGlovesPicture } from './GuidePictures.tsx';
import { READABLE_TWO_HAND_SIGNS } from '../utils/twoHandSigns.ts';

/** One part of the guide: tap the heading to read it. Opening one closes the others, so the page stays short. */
const Part: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  startOpen?: boolean;
  children: React.ReactNode;
}> = ({ icon: Icon, title, startOpen, children }) => (
  <details name="user-guide" open={startOpen} className="panel group">
    <summary className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 cursor-pointer list-none">
      <span className="flex items-center gap-3">
        <span className="panel-icon" aria-hidden="true">
          <Icon />
        </span>
        <h2 className="panel-title">{title}</h2>
      </span>
      <ChevronDown className="w-5 h-5 shrink-0 text-[#5b6372] transition-transform group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="px-4 sm:px-5 pb-5 text-[15px] leading-relaxed text-[#273042] space-y-2">{children}</div>
  </details>
);

const Steps: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ol className="list-decimal pl-5 space-y-1.5">
    {items.map((it, i) => (
      <li key={i}>{it}</li>
    ))}
  </ol>
);

/**
 * How to use the app, for the person wearing the glove and the people they talk with.
 * The technical side (sensors, wiring, code) has its own view, opened from the last row.
 */
export const UserGuide: React.FC<{
  builderGuide: React.ReactNode;
  /** The builders view is showing (the Go to menu opens it at a topic) */
  builderOpen: boolean;
  onBuilderOpen: (open: boolean) => void;
  /** Play the new-account tour again */
  onShowTour: () => void;
}> = ({ builderGuide, builderOpen, onBuilderOpen, onShowTour }) => {
  if (builderOpen) {
    return (
      <div className="space-y-3">
        <button
          onClick={() => onBuilderOpen(false)}
          className="inline-flex items-center gap-1 min-h-10 pr-3 text-[14px] font-semibold text-[#3a4150] hover:text-[#0d1321] cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          Back to the user guide
        </button>
        {builderGuide}
      </div>
    );
  }
  return (
  <div className="space-y-3">
    <Part icon={Rocket} title="Getting started" startOpen>
      <GlovePicture />
      <Steps
        items={[
          <>Put the glove on and plug it into your computer or Android phone with its USB cable.</>,
          <>
            Go to <strong>Setup → Connect</strong>, press <strong>Connect glove</strong> and pick the glove from the
            list. After that it connects by itself when you open the app or plug it in.
          </>,
          <>Sign a letter to check it works. Then you're ready.</>,
        ]}
      />
      <ScreenPicture
        name="connect"
        alt="The Connect page in Setup"
        items={[
          ['menu', <><strong>Setup</strong> in the menu</>],
          ['tabs', <><strong>Connect</strong>, <strong>Tune &amp; my signs</strong> and this <strong>User guide</strong></>],
          ['device', <>Choose this where the glove is plugged in</>],
          ['other', <>Choose this on an iPhone or iPad</>],
          ['connect', <><strong>Connect glove</strong>: press it, then pick your glove from the list</>],
          ['left', <><strong>Connect left glove</strong>: only if you have two</>],
        ]}
      />
      <p className="text-[14px] text-[#5b6372]">
        No glove with you? Choose <strong>No glove</strong> on Sign to Speech and tap letters to try things out.
      </p>
      <button onClick={onShowTour} className="panel-btn">
        Show the tour again
      </button>
    </Part>

    <Part icon={MapIcon} title="Finding your way around">
      <p>
        The four pages are in the menu: down the left side on a computer, along the bottom on a phone. These buttons are
        at the top of every page:
      </p>
      <ScreenPicture
        name="top"
        alt="The buttons at the top of every page"
        items={[
          ['goto', <><strong>Go to</strong>: search for any page or topic</>],
          ['help', <><strong>How to use</strong>: a short tour of the app</>],
          ['sound', <><strong>Sound</strong> on or off</>],
          ['ask', <><strong>Ask a question</strong> about the app or ASL</>],
          ['history', <><strong>History</strong>: what you signed and heard</>],
          ['access', <><strong>Accessibility</strong>: bigger text, high contrast, less motion</>],
          ['feedback', <><strong>Send feedback</strong></>],
        ]}
      />
    </Part>

    <Part icon={Hand} title="Sign to Speech: your signs, out loud">
      <ScreenPicture
        name="glove"
        alt="The Sign to Speech page"
        items={[
          ['menu', <><strong>Sign to Speech</strong> in the menu</>],
          ['ring', <><strong>The letter you're signing</strong>. It counts when the ring closes</>],
          ['bars', <><strong>Your fingers</strong>: how far each one is bent</>],
          ['sentence', <><strong>Your sentence</strong></>],
          ['edit', <><strong>Space</strong>, <strong>Backspace</strong> and <strong>Clear</strong></>],
          ['speak', <><strong>Speak Aloud</strong> and <strong>Copy</strong></>],
          ['avatar', <><strong>The avatar</strong> makes the same sign</>],
          ['letters', <><strong>Show a letter</strong>: tap one to see how to sign it</>],
        ]}
      />
      <Steps
        items={[
          <>Fingerspell with the glove. Hold each letter still for a moment; it counts when the ring closes. A hand that rests
            stops writing until your fingers move.</>,
          <>
            Your words appear in big letters. Each finished word is <strong>said aloud</strong> so the person with
            you can hear it. Turn this off with <strong>Say each word aloud</strong>.
          </>,
          <>
            Tap a suggestion to finish a word or a whole phrase quickly, like <em>nice to meet you</em>.
          </>,
          <>
            Use <strong>Space</strong>, <strong>Backspace</strong> and <strong>Clear</strong> to fix the sentence,{' '}
            <strong>Speak Aloud</strong> to say it all again, and <strong>Copy</strong> to paste it elsewhere.
          </>,
        ]}
      />
    </Part>

    <Part icon={MessageCircle} title="Speech to Sign: their words, signed and written">
      <ScreenPicture
        name="speech"
        alt="The Speech to Sign page"
        items={[
          ['menu', <><strong>Speech to Sign</strong> in the menu</>],
          ['type', <><strong>Type</strong> what to say here</>],
          ['dictate', <><strong>Dictate</strong>: press the microphone and speak</>],
          ['sign', <><strong>Sign it</strong> starts the avatar</>],
          ['speed', <><strong>Speed</strong> of the signing</>],
          ['quick', <><strong>Quick replies</strong>: tap one to sign it straight away</>],
          ['avatar', <><strong>The avatar</strong> signs the words</>],
        ]}
      />
      <Steps
        items={[
          <>
            Hand the device to the person you're talking with. They press <strong>Dictate</strong> and speak, or type.
          </>,
          <>Their words show in big captions, and the avatar signs them: whole signs for words it knows, fingerspelling for the rest.</>,
          <>
            Use <strong>Speed</strong> to slow the signing down, and tap a quick reply like <em>THANK YOU</em> to sign it
            straight away.
          </>,
        ]}
      />
      <p className="text-[14px] text-[#5b6372]">
        Dictate needs Chrome, Edge or Safari, and permission to use the microphone. If it hears nothing, check your microphone isn't muted.
      </p>
    </Part>

    <Part icon={GraduationCap} title="Practice">
      <ScreenPicture
        name="practice"
        alt="The Practice page"
        items={[
          ['menu', <><strong>Practice</strong> in the menu</>],
          ['lessons', <><strong>Pick what to practice</strong> here</>],
          ['start', <><strong>Start</strong> the one you picked</>],
        ]}
      />
      <p>
        Brush up on letters with <strong>Flashcards</strong>, test your speed with the <strong>Timed Challenge</strong>,
        spell your own words, or watch <strong>Phrase Videos</strong> of real signers and have the avatar sign them.
      </p>
    </Part>

    <Part icon={Smartphone} title="Using an iPhone or iPad">
      <OtherDevicePicture />
      <p>
        iPhones and iPads can't plug the glove in, but they can show it. Sign in to the same account on both devices,
        plug the glove into your computer or Android phone, and on the iPhone choose{' '}
        <strong>Setup → Connect → Show my glove from another device</strong>. Your letters and sentence appear there.
      </p>
      <p>
        <strong>Add it to your home screen</strong> to open Easy ASL full screen, like any other app:
      </p>
      <HomeScreenSteps className="space-y-1.5" />
    </Part>

    <Part icon={Hand} title="Two gloves: two-handed signs">
      <TwoGlovesPicture />
      <p>
        With a second glove on your left hand, the app can read signs that use both hands. Connect the right glove
        first, then <strong>Connect left glove</strong> (in Setup → Connect, or the Gloves panel on Sign to Speech).
        Your right hand still fingerspells as usual.
      </p>
      <p>
        <strong>Two gloves of the same model:</strong> upload the newest glove code to both, then connect each one once
        with its own button. Each glove remembers its hand, so after that both connect on the right side by
        themselves. With older code, pick the right glove each time you open the app and the left one follows.
      </p>
      <p>
        To make a two-handed sign, hold the left hand's shape, then make the right hand's shape and hold it. The app
        writes the whole word and the avatar signs it. The gloves feel finger bends, not movement, so these signs are
        told apart by their hand shapes:
      </p>
      <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
        {READABLE_TWO_HAND_SIGNS.map((s) => (
          <li key={s.word}>
            <strong className="uppercase">{s.word}</strong>: {s.how}{' '}
            <span className="text-[13px] text-[#5b6372]">
              (left {s.left.toUpperCase()}, right {s.right.toUpperCase()})
            </span>
          </li>
        ))}
      </ul>
    </Part>

    <Part icon={Hand} title="Moving signs">
      <p>
        The app can learn signs where your fingers move, like MILK or NO. Upload the <strong>Moving signs</strong> glove
        code first (in For builders, below).
      </p>
      <Steps
        items={[
          <>
            Go to <strong>Setup → Tune &amp; my signs → Moving signs</strong> and pick a word.
          </>,
          <>Press Record and make the sign five times, keeping your hand still after each one.</>,
          <>On Sign to Speech, make the sign and pause. The app writes the word and the avatar signs it.</>,
        ]}
      />
      <p className="text-[14px] text-[#5b6372]">
        Signs that move your whole hand, like J and Z, need a motion sensor on the glove: see Wiring in For builders. In
        Setup → Connect you can watch what the sensor feels, live. If you
        spell letters that move your fingers the same way as one of your signs, the app may write the word instead.
      </p>
    </Part>

    <Part icon={Plug} title="Tuning and your own signs">
      <ScreenPicture
        name="tune"
        alt="The Tune and my signs page in Setup"
        items={[
          ['menu', <><strong>Setup</strong> in the menu, then <strong>Tune &amp; my signs</strong></>],
          ['hand', <><strong>Which glove</strong> to tune</>],
          ['parts', <><strong>What to do</strong>: Flat hand and fist, Record a sign, Moving signs, My signs or Check fingers</>],
        ]}
      />
      <p>
        If letters come out wrong, use <strong>Setup → Tune &amp; my signs</strong>. <strong>Flat hand and fist</strong> teaches the app
        how your hand bends and how it looks at rest, and <strong>Check fingers</strong> fixes sensors that are on the wrong finger. You can also record your own signs (a name sign, for example) so the glove
        recognises them. If you have a second glove, choose <strong>Left glove</strong> at the top of that page to tune
        it on its own.
      </p>
    </Part>

    <Part icon={LifeBuoy} title="If something isn't working">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong>Won't connect:</strong> use Chrome or Edge, close the Arduino Serial Monitor if it's open, and try
          the cable in another USB port.
        </li>
        <li>
          <strong>Doesn't connect by itself:</strong> pick it once with Connect glove. You may need to do that again after
          using another USB port or browser.
        </li>
        <li>
          <strong>Can't upload code to the glove:</strong> press Disconnect in the app first; only one program can use the
          glove at a time.
        </li>
        <li>
          <strong>One finger never changes:</strong> a sensor wire may be loose. Run Check fingers in Setup → Tune &amp; my signs.
        </li>
        <li>
          <strong>Wrong letters:</strong> some letters look alike to the glove (like U and V). Pick the right word from
          the suggestions.
        </li>
        <li>
          <strong>Text too small or hard to see:</strong> open accessibility settings (the person icon at the top) for
          bigger text, high contrast and less motion.
        </li>
      </ul>
    </Part>

    {/* The technical side, for building or fixing the glove */}
    <button
      onClick={() => {
        onBuilderOpen(true);
        window.scrollTo(0, 0);
      }}
      className="panel w-full text-left px-4 sm:px-5 py-3 flex items-center justify-between gap-3 cursor-pointer"
    >
      <span className="flex items-center gap-3">
        <span className="panel-icon" aria-hidden="true">
          <Wrench />
        </span>
        <span>
          <span className="panel-title block">For builders: how the glove works</span>
          <span className="panel-sub block">Sensors, wiring, how letters are read, and the Arduino code</span>
        </span>
      </span>
      <ChevronRight className="w-5 h-5 shrink-0 text-[#5b6372]" aria-hidden="true" />
    </button>
  </div>
  );
};
