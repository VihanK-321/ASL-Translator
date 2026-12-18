import { STANDARD_ASL_RULES } from './aslRules.ts';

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
    const set = LOOK_ALIKES[typed[i]];
    if (set ? !set.has(word[i]) : word[i] !== typed[i]) return false;
  }
  return true;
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
