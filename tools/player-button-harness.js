// The app's corner button exists only while a video he opened is on screen. His 19 December report:
// «بسحب من الجنب بيظهر» - a strip that turned on for a moment while the page was moving left the
// button behind. So the page must report a player only after the answer has held, and must report
// "off" the moment it stops holding.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');

function cut(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start), depth = 0, end = -1;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return src.slice(start, end);
}

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

function make() {
  const sent = [];
  const window = { FBC: { player: (on, why) => sent.push((on ? 'on' : 'off') + ':' + why) } };
  const bar = { __fbcOn: 0, state: '-' };
  const body = "var FBC = window.FBC;\nvar playerOn = 0, playerWant = -1, playerHeld = 0, barState = '-';\n" +
    cut('playerWhy') + '\n' + cut('playerSay') + '\n' + cut('playerSet') +
    '\nreturn { set: playerSet, on: function () { return playerOn; } };';
  const f = new Function('window', 'bar', 'barRoute', body);
  const api = f(window, bar, () => 'home');
  return { sent, api, bar };
}

// A flash: the strip turns on for one tick while the page moves, then off.
{
  const { sent, api } = make();
  api.set(true);
  api.set(false);
  check('a one-tick flash never shows the button', sent.length === 0 && api.on() !== 1,
    'sent=' + JSON.stringify(sent) + ' on=' + api.on());
}

// A real player: it holds, so the button appears - once, not on every tick.
{
  const { sent, api } = make();
  api.set(true); api.set(true); api.set(true); api.set(true);
  check('a player that holds shows the button once', sent.length === 1 && sent[0].indexOf('on:') === 0,
    'sent=' + JSON.stringify(sent));
  check('and the page knows it is on', api.on() === 1, 'on=' + api.on());
}

// It closes: the button goes at once, not two ticks later.
{
  const { sent, api } = make();
  api.set(true); api.set(true); api.set(true);
  api.set(false);
  check('closing the player hides the button immediately', sent.length === 2 && sent[1].indexOf('off:') === 0,
    'sent=' + JSON.stringify(sent));
  check('and the page knows it is off', api.on() === 0, 'on=' + api.on());
}

// No player at all: nothing is ever sent.
{
  const { sent, api } = make();
  for (let i = 0; i < 10; i++) api.set(false);
  check('a page with no player never reports one', sent.length === 0, 'sent=' + JSON.stringify(sent));
}

// A flash that repeats (moving through a feed of videos) still never shows it, because each flash
// starts the count again.
{
  const m = make();
  for (let i = 0; i < 6; i++) { m.api.set(true); m.api.set(false); }
  check('repeated flashes never show the button', m.sent.length === 0, 'sent=' + JSON.stringify(m.sent));
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
