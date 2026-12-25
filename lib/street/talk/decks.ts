// A pile of lines, taken from the top. Nothing comes again before the pile has been gone through,
// and not soon after that either: each half is only shuffled among itself.

export const linesOf = (text: string) => text.trim().split('\n').map((line) => line.trim()).filter(Boolean);
export const dialogsOf = (text: string) => text.trim().split(/\n\s*\n/).map(linesOf);

export class Deck<T> {
  private readonly cards: T[];
  private at = 0;

  constructor(cards: readonly T[], private readonly random: () => number) {
    this.cards = [...cards];
    this.shuffle(0, cards.length);
  }

  next() {
    const { cards } = this, card = cards[this.at++];
    if (this.at === cards.length) {
      const half = cards.length >> 1;
      this.at = 0;
      this.shuffle(0, half);
      this.shuffle(half, cards.length);
    }
    return card;
  }

  private shuffle(from: number, to: number) {
    const { cards, random } = this;
    for (let i = to - 1; i > from; i--) {
      const j = from + Math.floor(random() * (i - from + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
  }
}
