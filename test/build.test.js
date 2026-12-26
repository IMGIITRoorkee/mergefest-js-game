import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PRIVATE } from '../scripts/private-names.js';
import { COOLDOWNS } from '../src/audio/cue.js';
import { KINDS } from '../src/game/kinds.js';
import { PLACES } from '../src/data/places.js';
import { PARTS } from '../src/sprites/meal.js';
import { SPRITES } from '../src/sprites/index.js';
import english, { practiceWords, runWords, replayWords } from '../src/i18n/en.js';
import { calendarWords } from '../src/calendar.js';

const en = { ...english, ...practiceWords, ...runWords, ...calendarWords, ...replayWords };

const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .map((name) => [name, readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')]);

test('names the build shortens are never looked up by their text', () => {
  const tables = { COOLDOWNS, KINDS, PLACES, PARTS, SPRITES, en };
  const blanks = JSON.stringify(en).match(/(?<={)\w+(?=})/g);
  for (const name of PRIVATE) {
    for (const [table, keys] of Object.entries(tables)) assert.ok(!(name in keys), `${name} is a key of ${table}`);
    assert.ok(!blanks.includes(name), `{${name}} is a blank in a message`);
  }
});

test('names the build shortens are still in use', () => {
  for (const name of PRIVATE) {
    const used = files.some(([, code]) => new RegExp(`\\b${name}\\b`).test(code));
    assert.ok(used, `${name} is gone from src/: take it off the list`);
  }
});
