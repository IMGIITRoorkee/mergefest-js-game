import en from './en.js';

// The words for a message: { id, ...values }, or a list of them, which become
// sentences one after another. The rules in src/game/ send messages and never
// see the words.
//
// `roll`, from 0 to 1, picks the line when a message has several. It's drawn
// by the rules, so the same seed gives the same line.
export function t(message) {
  if (Array.isArray(message)) return message.map((m) => t(m)).join(' ');
  const { id, roll } = message;
  const words = en[id] ?? id;
  const line = Array.isArray(words) ? words[Math.floor(roll * words.length)] : words;
  return line.replace(/{(\w+)}/g, (_, blank) => en[`${blank}.${message[blank]}`] ?? message[blank]);
}
