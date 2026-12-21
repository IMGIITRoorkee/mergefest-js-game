import { COUNTDOWN } from '../game/config.js';
import { t } from '../i18n/t.js';

// What screen readers hear. They queue polite messages and read them one by
// one, and a message can't be taken back once it's on the page. So messages
// are short, start with the word that matters, and wait here before they're
// written. No DOM in this file: `write` puts the text on the page.

const AREA_WAIT = 1000; // ms; walk through an area faster than this and it isn't read out
const WRITE_WAIT = 100; // ms the region stays empty, so the same text twice is read twice
const READ_TIME = 65; // ms a screen reader needs per letter, roughly; a hit is left alone this long

export function createAnnouncer(write) {
  let area = null; // waiting to be read out
  let lastArea = null; // the last one read out
  let unwritten = null; // the message about to be written: { type, text }
  let hitTimer = 0; // runs while a hit is being read out
  let held = []; // what happened meanwhile, said after the hit
  let areaTimer = 0;
  let writeTimer = 0;

  // Only the latest message is written. An area that's waiting starts its
  // wait again, so it never cuts in on this one.
  function say(type, text) {
    if (type !== 'hit' && unwritten?.type === 'race') {
      text = `${unwritten.text} ${text}`;
      type = 'race';
    }
    clearTimeout(writeTimer);
    write('');
    unwritten = { type, text };
    writeTimer = setTimeout(() => {
      unwritten = null;
      write(text);
    }, WRITE_WAIT);
    if (area) waitToSayArea();
  }

  // A hit must be heard, and some screen readers drop a message when the next
  // one comes. So a hit goes first and everything else waits until it's read.
  function sayHit(text) {
    const before = unwritten;
    clearTimeout(hitTimer); // after a second hit, what was held still waits
    say('hit', text);
    hitTimer = setTimeout(() => {
      const rest = held.join(' ');
      endHit();
      if (rest) say('held', rest);
    }, WRITE_WAIT + text.length * READ_TIME);
    if (before && !['area', 'hit', 'bump'].includes(before.type)) hold(before.type, before.text);
  }

  function hold(type, text) {
    if (type === 'soon') return; // "5 seconds left" would be wrong by then
    if (type === 'arrive' || type === 'day') held = []; // old news now
    held.push(text);
  }

  function endHit() {
    clearTimeout(hitTimer);
    hitTimer = 0;
    held = [];
  }

  function waitToSayArea() {
    clearTimeout(areaTimer);
    areaTimer = setTimeout(() => {
      if (hitTimer) return waitToSayArea();
      lastArea = area;
      area = null;
      say('area', phrase('area', lastArea));
    }, AREA_WAIT);
  }

  // A new area replaces the one waiting. Stepping back into the area that was
  // read out last says nothing.
  function enterArea(name) {
    clearTimeout(areaTimer);
    area = name === lastArea ? null : name;
    if (area) waitToSayArea();
  }

  function forgetArea() {
    clearTimeout(areaTimer);
    area = null;
    lastArea = null;
  }

  function stop() {
    forgetArea();
    endHit();
    unwritten = null;
    clearTimeout(writeTimer);
  }

  return {
    // Takes every event from the game; the ones with nothing to say are ignored.
    handle(type, data, player) {
      if (player && type === 'hit') {
        forgetArea();
        const text = t({ id: 'race.hit', number: player });
        // Both runners can get hit on the same tick. Read the first hit,
        // then the rest of the race news, without restarting its timer.
        return hitTimer ? hold(type, text) : sayHit(text);
      }
      if (player && type === 'toast' && /^hit/.test(data[0].id)) return;
      if (type === 'area') return enterArea(data);
      // A restart or the end of a run drops what was waiting. `start` doesn't:
      // it fires on the first step of every day, which can come right after
      // the day's announcement.
      if (type === 'restart' || type === 'over') return stop();
      // The student is somewhere else now, so a waiting area is out of date.
      if (type === 'hit' || type === 'arrive' || type === 'day') forgetArea();
      let text = phrase(type, data);
      if ((player && type === 'snack') || type === 'raceOver') {
        if (player) text = t({ id: 'race.snack', number: player, message: text });
        if (hitTimer) return hold(type, text);
        return say('race', text);
      }
      if (!text) return;
      // What a toast is about is in the name of its first message.
      const about = type === 'toast' && data[0].id;
      if (/^hit/.test(about)) sayHit(text);
      // Walking into a tree or a building is the least important: it's only
      // read if nothing else is about to be.
      else if (/^bump/.test(about)) {
        if (!hitTimer && (!unwritten || unwritten.type === 'bump')) say('bump', text);
      } else if (hitTimer) hold(type, text);
      else say(type, text);
    },
    stop,
  };
}

// The words for an event, or '' if it isn't read out.
export function phrase(type, data) {
  if (type === 'raceOver') return t({ id: data.winner ? 'race.win' : 'race.draw', number: data.winner });
  if (type === 'toast') return t(data);
  if (type === 'area') return t({ id: `place.${data}` });
  if (type === 'countdown') return data === COUNTDOWN ? t({ id: 'say.countdown', seconds: data }) : '';
  if (type === 'resume') return t({ id: 'say.resume' });
  if (type === 'soon') return t({ id: 'say.soon', seconds: data });
  if (type === 'snack') return snackPhrase(data);
  if (type === 'arrive') return t({ id: `say.${data.place}`, menu: data.menu });
  if (type === 'day') {
    const says = ['say.day', data.night && `night.${data.night}`, data.sooner ? 'say.closesSooner' : 'say.closes'];
    return t(says.filter(Boolean).map((id) => ({ ...data, id })));
  }
  return '';
}

function snackPhrase(got) {
  const gave = ['points', 'seconds', 'lives'].filter((what) => got[what]);
  return t([got.kind, ...gave].map((what) => ({ ...got, id: `say.${what}` })));
}
