/**
 * Keeps rude and hateful names off the public leaderboard. It runs on this device, so it works
 * offline and sends nothing anywhere. It is a word list: it catches common words and the usual
 * disguises (sh1t, f.u.c.k, repeated letters), not every possible insult.
 */

// Blocked even inside a longer word: these don't turn up in real names
const ANYWHERE =
  'fuck phuck fck cunt bitch nigger nigga faggot whore slut penis vagina dildo pussy hitler asshole arsehole dumbass jackass bastard blowjob handjob cocksuck dickhead shithead bullshit retard pornstar pornhub hentai jizz tranny pedophile paedophile masturbat ejaculat heilhitler wanker';
// Blocked only as a whole word, because real names and words contain them (Hancock, Cassie, Harshit)
const WHOLE =
  'shit shits shitty ass asses arse dick dicks cock cocks cum tit tits titties boob boobs boobies porn sex sexy anal anus rape raped rapist nazi nazis fag fags dyke homo kike chink gook spic coon paki wetback twat wank fuk fuking kys milf pedo paedo poop pee turd piss pissed penises hoe hoes thot horny nude nudes orgasm incest negro molest molester';
// Real words that contain a blocked one
const FINE = /scunthorpe|van ?dyke/g;

const pattern = (word: string) =>
  word.replace(/(.)\1*/g, (run, ch: string) => (run.length > 1 ? `${ch}{${run.length},}` : `${ch}+`));
const anywhere = new RegExp([...ANYWHERE.split(' ').map(pattern), 'kil+\\s*(?:yo)?u?r\\s*self'].join('|'));
const whole = new RegExp(`(?:^|[^\\p{L}])(?:${WHOLE.split(' ').map(pattern).join('|')})(?![\\p{L}])`, 'u');

const LOOKALIKE: Record<string, string> = {
  '0': 'o', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't',
  // Cyrillic and Greek letters that look like Latin ones
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', к: 'k', ѕ: 's', н: 'h', т: 't', ο: 'o', α: 'a', ι: 'i', υ: 'u', κ: 'k',
};
const swap = (s: string, one: string) => s.replace(/[^a-z\s]/g, (ch) => (ch === '1' ? one : (LOOKALIKE[ch] ?? ch)));

/** Whether a name is fine for everyone, children included, to see */
export function isAppropriateName(name: string): boolean {
  const plain = name
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2') // BigFox -> Big Fox
    .toLowerCase();
  const versions = [plain.replace(/\d/g, ' '), swap(plain, 'i'), swap(plain, 'l'), swap(plain.replace(/\d+(?=\s|$)/g, ''), 'i')];
  return versions.every((v) => {
    const spaced = v.replace(/[^\p{L}\s]|_/gu, ' ');
    const joined = v.replace(/[^\p{L}\s]|_/gu, '');
    // "f u c k" and "sh it": put very short pieces back together
    const glued = spaced.replace(/(?<=(?:^|\s)\p{L}{1,2})\s+(?=\p{L}{1,2}(?:\s|$))/gu, '');
    // Undo the BigFox split for words written LikEThis
    const together = name.trim().includes(' ') ? joined : joined.replace(/\s/g, '');
    return [spaced, joined, glued, together].every((t) => {
      const s = t.replace(FINE, ' ');
      return !anywhere.test(s) && !whole.test(s);
    });
  });
}
