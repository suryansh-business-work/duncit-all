/** The web addresses in what a person typed, a post or a message: found, and swapped for others. */

/** An address, up to the next space or quote. */
const ADDRESS = /https?:\/\/[^\s<>"']+/gi;
/** What ends a sentence rather than an address. */
const SENTENCE_END = new Set(['.', ',', '!', '?', ';', ':', '…']);
/** A closing bracket, and what opens it. */
const BRACKETS: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

const countOf = (text: string, char: string): number => text.split(char).length - 1;

/** A bracket belongs to the sentence unless the address opened it, as in /wiki/Pune_(city). */
const isStray = (address: string, last: string): boolean => {
  const opener = BRACKETS[last];
  return Boolean(opener) && countOf(address, last) > countOf(address, opener);
};

function addressIn(run: string): string {
  let address = run;
  for (;;) {
    const last = address.slice(-1);
    if (!SENTENCE_END.has(last) && !isStray(address, last)) return address;
    address = address.slice(0, -1);
  }
}

/** The text with each address put through `swap`; everything round it stays as it was typed. */
export const swapLinks = (text: string, swap: (address: string) => string): string =>
  text.replaceAll(ADDRESS, (run) => {
    const address = addressIn(run);
    return swap(address) + run.slice(address.length);
  });

/** The addresses of a text that are real ones, each once. */
export function linksIn(text: string): string[] {
  const found = new Set<string>();
  swapLinks(text, (address) => {
    if (URL.canParse(address)) found.add(address);
    return address;
  });
  return [...found];
}
