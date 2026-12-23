import { STANDARD_ASL_RULES } from './aslRules.ts';
import { EXTRA_SUGGESTIONS } from './avatarSignsExtra.ts';

/**
 * Word suggestions for fingerspelling.
 *
 * The glove reads five bends, so letters with the same bends look identical to it
 * (for example U, H, R and V). Suggestions treat those look-alikes as the same letter:
 * signing "u-e-l-l" still offers "hello", and picking it writes the right letters.
 */

// Letters that share a bend pattern, built from the letter rules.
const LOOK_ALIKES: Record<string, Set<string>> = (() => {
  const byPattern: Record<string, string[]> = {};
  for (const r of STANDARD_ASL_RULES) {
    (byPattern[r.pattern] ??= []).push(r.letter.toLowerCase());
  }
  const map: Record<string, Set<string>> = {};
  for (const letters of Object.values(byPattern)) {
    for (const l of letters) map[l] = new Set(letters);
  }
  return map;
})();

/** The letters the glove can't tell apart from this one (including itself). */
export function lookAlikes(letter: string): string[] {
  const l = letter.toLowerCase();
  return [...(LOOK_ALIKES[l] ?? new Set([l]))];
}

// About 400 common English words, most common first (order is the ranking).
const WORDS = `the be to of and a in that have i it for not on with he as you do at this but his by from
they we say her she or an will my one all would there their what so up out if about who get which go me
when make can like time no just him know take people into year your good some could them see other than
then now look only come its over think also back after use two how our work first well way even new want
because any these give day most us is are was were has had did said hello hi thanks thank please yes
okay ok sorry help name nice meet friend family mom dad mother father brother sister baby boy girl man
woman child children school class teacher student learn learning study book read write sign language
deaf hearing love like happy sad angry tired hungry thirsty sick fine great bad good morning afternoon
evening night today tomorrow yesterday week month home house room bed bathroom kitchen door water food
eat drink milk coffee tea juice bread apple pizza lunch dinner breakfast money pay buy store car bus
train walk run play game fun music movie phone computer glove hand finger letter word sentence again
slow fast more less many much big small hot cold warm new old young open close start stop wait where
why when how who what which here there right left up down yes no maybe always never sometimes often
need feel hurt doctor nurse hospital police emergency call text email talk speak listen understand
remember forget question answer problem idea true false same different easy hard ready finished done
late early soon later now still very really too also together alone each every both few first last next
before after during between under above inside outside near far around through against without about
dog cat bird fish animal tree flower sun rain snow wind weather blue red green yellow black white orange
purple pink brown color birthday party holiday gift card name number count one two three four five six
seven eight nine ten hundred thousand city country world street park beach shop office job work boss
team meeting project class test homework paper pen table chair window light fire air earth life health
body head face eye ear nose mouth arm leg foot heart mind world peace hope dream plan trip travel visit`
  .split(/\s+/)
  .filter(Boolean);
const WORD_LIST = [...new Set(WORDS)];

/** The word being spelled: letters after the last space. */
export function currentPartialWord(text: string): string {
  const m = text.match(/([a-z]+)$/i);
  return m ? m[1].toLowerCase() : '';
}

function matchesPrefix(word: string, typed: string): boolean {
  if (word.length < typed.length) return false;
  for (let i = 0; i < typed.length; i++) {
    // Spaces have no look-alikes, so a finished word must end where the target's word ends.
    const set = LOOK_ALIKES[typed[i]];
    if (set ? !set.has(word[i]) : word[i] !== typed[i]) return false;
  }
  return true;
}

// Everyday phrases, offered once the last few words you signed match their start.
const PHRASES = `how are you|i am fine|i am good|nice to meet you|thank you|thank you very much|you are welcome
|what is your name|my name is|see you later|see you tomorrow|see you soon|good morning|good afternoon
|good evening|good night|excuse me|i am sorry|i love you|i need help|can you help me|please help me
|where is the bathroom|i do not understand|can you repeat that|please slow down|i am deaf
|i use sign language|how much is it|what time is it|i am hungry|i am thirsty|i am tired|call for help
|have a nice day|happy birthday|no problem|of course|let us go|i miss you|take care|be right back
|i have a question|what does that mean|how was your day|i am happy|i feel sick|i need water
|goodbye|where are you|where are you going|who are you|what do you want|what do you need|i want water
|i want to eat|i want a drink|i want to go home|more please|please stop|i am done|i am sad|i am sick
|are you okay|i am learning sign language|please sign again|come here|go home|go to school|go to work
|my family|i love my family|see you next time|right now|one more time
|i know|i dont know|what do you think|how do you feel|i feel good|i forgot|are you sure|i like it
|how old are you|where do you live|i need a doctor|call me|come with me|please sign slower
|i want to sleep|i am cold|i am hot|it hurts|good day|i like you
|my brother|my sister|my mom|my dad|my friend|i have a dog|i am scared|i am angry|please sit down
|stand up|look at me|can we talk|can you hear me|i cant hear you|open the door|close the door
|i want coffee|go to bed|see you next week|me too|good afternoon|wash your hands
|are you ready|i am ready|whats wrong|thats right|you are right|try again|lets start|lets dance
|go to the store|go to the hospital|sorry i am late|i am excited|i am bored|thats funny|dont cry
|you are beautiful|its easy|its hard|not good|next month
|tell me|show me|can i ask|do you have|i am lost|i found it|come visit|wake up|take a shower
|brush your teeth|clean up|please be quiet|its nothing|go to the library|i want ice cream
|its raining|its snowing|its sunny|my son|my daughter|do you have kids|dont worry|i am proud of you
|lets go together|take the bus|lets play a game|watch a movie|take a picture|whats the problem
|good idea|i have an idea
|i want pizza|whats for dinner|open the window|do you remember|i hope so|i need to study
|i am a student|how much does it cost|wait a minute|call the police|its an emergency|i am nervous
|see you tonight|this weekend|we won
|see you soon|whats next|next time|i believe you|i need medicine|take your medicine|so cute
|i have a test|do your homework|go to the park|do you like sports|go to class|its warm`
  .split('|')
  .map((p) => p.trim())
  .filter(Boolean)
  .concat(EXTRA_SUGGESTIONS);

export interface Suggestion {
  /** What the chip finishes the text as. */
  text: string;
  /** How many characters at the end of the sentence it replaces. */
  replaceChars: number;
  /** The part already signed, for highlighting. */
  typed: string;
}

/**
 * Phrase and word suggestions for the sentence so far. Phrases come first: they match
 * the last one to four words (and any word being spelled). Look-alike letters count.
 */
export function suggestForText(fullText: string, limit = 4): Suggestion[] {
  const lower = fullText.toLowerCase();
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const add = (s: Suggestion) => {
    if (seen.has(s.text) || out.length >= limit) return;
    seen.add(s.text);
    out.push(s);
  };

  const words = [...lower.matchAll(/\S+/g)];
  let phraseCount = 0;
  for (let k = Math.min(4, words.length); k >= 1 && phraseCount < 2; k--) {
    const start = words[words.length - k].index ?? 0;
    const typed = lower.slice(start).replace(/\s+/g, ' ');
    if (typed.trim().length < 2) continue;
    for (const p of PHRASES) {
      if (phraseCount >= 2) break;
      if (p.length > typed.length && matchesPrefix(p, typed) && !seen.has(p)) {
        add({ text: p, replaceChars: lower.length - start, typed });
        phraseCount++;
      }
    }
  }

  const partial = currentPartialWord(lower);
  for (const w of suggestWords(partial, limit)) add({ text: w, replaceChars: partial.length, typed: partial });
  return out;
}

/** Up to `limit` words that the letters signed so far could be the start of. */
export function suggestWords(typed: string, limit = 4): string[] {
  const t = typed.toLowerCase();
  if (!t) return [];
  const hits: string[] = [];
  for (const w of WORD_LIST) {
    if (w === t) continue; // already spelled exactly
    if (matchesPrefix(w, t)) hits.push(w);
    if (hits.length >= limit) break;
  }
  return hits;
}
