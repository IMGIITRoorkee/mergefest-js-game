// Listen before the game loads. Policy violations can arrive after the layout checks.
const result = document.querySelector('output');
const failures = [];
function fail(message) {
  failures.push(message);
  result.textContent = 'FAIL: ' + failures.join(', ');
}

document.addEventListener('securitypolicyviolation', (event) => fail(event.effectiveDirective));

function check(game, label) {
  const root = game.shadowRoot;
  const board = root?.querySelector('.board');
  const canvas = root?.querySelector('canvas');
  if (!board || !canvas || !board.clientHeight || canvas.clientWidth !== board.clientWidth ||
      canvas.clientHeight !== board.clientHeight) fail(label + ' canvas does not fill board');
  if (root?.querySelector('.watch')?.getBoundingClientRect().width !== 15) fail(label + ' stopwatch');
}

window.addEventListener('load', () => {
  const [first, second] = document.querySelectorAll('cross-to-the-mess');
  check(first, 'first');
  check(second, 'second');
  const accent = (game) => getComputedStyle(game).getPropertyValue('--accent');
  if (accent(first) === accent(second)) fail('themes are identical');

  first.remove();
  second.before(first);
  check(first, 'reconnected');
  check(second, 'remaining');
  // Both optional files must work with only default-src 'self'.
  first.shadowRoot.querySelector('[data-el=practice]').click();
  setTimeout(() => {
    if (second.shadowRoot.querySelector('.board').lang !== 'hi') fail('Hindi did not load');
    if (!first.shadowRoot.querySelector('[role=application]')) fail('Practice did not load');
    if (!failures.length) result.textContent = 'PASS';
  }, 1000);
});
