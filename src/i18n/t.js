import en from './en.js';

// Only English is in the main bundle. Other languages are files of their own in
// src/lang/, loaded by src/index.js when someone wants one.
const words = { en };
let extra = {};
export let lang = 'en'; // shared by every game on the page

export function addWords(code, list) {
  words[code] = list;
}

// Add optional race messages without marking a language as loaded.
export function addExtraWords(list) {
  extra = list;
}

// False if that language hasn't loaded yet.
export function setLang(code) {
  if (words[code]) lang = code;
  return lang === code;
}

const find = (id) => words[lang][id] ?? extra[lang]?.[id] ?? en[id] ?? extra.en?.[id]; // a missing message is said in English

// The words for a message: { id, ...values }, or a list of them, which become
// sentences one after another. The rules in src/game/ send messages and never
// see the words.
//
// `roll`, from 0 to 1, picks the line when a message has several. It's drawn
// by the rules, so the same seed gives the same line in every language.
export function t(message) {
  if (Array.isArray(message)) return message.map((m) => t(m)).join(' ');
  const { id, roll } = message;
  const found = find(id) ?? id;
  const line = Array.isArray(found) ? found[Math.floor(roll * found.length)] : found;
  return line.replace(/{(\w+)}/g, (_, blank) => find(`${blank}.${message[blank]}`) ?? message[blank]);
}
