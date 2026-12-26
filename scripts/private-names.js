// Names of our own properties, like state.player, that get a one or two letter
// name in the build. That's only safe for a name that is always written out, as
// in `state.player`. Leave a name off this list if it is ever looked up by its
// text: as a {blank} or a message name in src/i18n/, as a key of a table that is
// read with `table[name]`, or by the page the game is on. A name that isn't on
// the list costs a few bytes and breaks nothing. See test/build.test.js.
export const PRIVATE = `
  bonus bumpWait clock countdown face food furthest hands held holdLock holdT
  hurt hurtAt lamps landmarks lanes level meal paused player puddles queued safe
  shake sleeping slide snacks streak timer trees tufts blocked blocks ents
  fromCol fromRow phase look warned
  earlyDays gap gaps joins naps odds pack perSecond speed seatY tableY
  hideOverlay hidePrompt hideToast isMuted keepOutRects muteButton overlayButton
  pauseButton setKeepOut setMuted setPaused showOverlay teardown updateTheme
  langButton relabel card
  age announce area capture closesIn dpr draw handle hold hud len
  onEvent onHold onMove onPause pick resize roll says setAccent silence steps
  getUp prompt unlock soon storm morning nap range int next wait seated big fade pass vehicle
  later most long
  delays elapsed duration until headway safeColumns followDelay settings
  accelerate interval extra cue brake recover events
  accelerate interval extra cue brake recover cycleStand
  loadingCalendar hitId adjust paint daily surface count
`.trim().split(/\s+/);
