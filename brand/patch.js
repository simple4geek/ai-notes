// Rebrands the built Blinko app in place. Runs once, at image build time.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const NAME = 'Pidz';
const SITE = 'https://www.pidz.top';
const pub = '/app/server/public';

// [file pattern, search, replacement]. Each one must match, so a new upstream version fails the build loudly.
const required = [
  // Settings > About: hide the upstream GitHub / Discord / Telegram block.
  [/assets\/index-.*\.js$/, /className:"space-y-4",(children:\[g\.jsx\("h3",\{className:"font-medium text-gray-500 mb-2",children:\w\("community"\)\}\))/g, 'className:"hidden",$1'],
  // No "new upstream version" prompts: point the release checks at a closed local port.
  [/server\/index\.js$/, /https:\/\/api\.github\.com\/repos\/blinko-space\/blinko\/releases\/latest/g, 'http://127.0.0.1:9/'],
  [/server\/index\.js$/, /https:\/\/hub\.docker\.com\/v2\/repositories\/blinkospace\/blinko\/tags/g, 'http://127.0.0.1:9/'],
  // Upstream bug: the public share list and RSS feed include notes that are in the Recycle Bin.
  [/server\/index\.js$/, /isShare:!0,sharePassword:"",OR:/g, 'isShare:!0,isRecycle:!1,sharePassword:"",OR:'],
];
const hits = required.map(() => 0);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}

const changed = new Set();
const files = [...walk(pub), '/app/server/index.js', '/app/server/seed.js']
  .filter((f) => /\.(js|json|html|webmanifest)$/.test(f) && !/(sw|workbox-\w+)\.js$/.test(f));

for (const file of files) {
  const before = fs.readFileSync(file, 'utf8');
  let text = before;
  required.forEach(([pattern, search, replacement], i) => {
    if (pattern.test(file)) text = text.replace(search, (...m) => { hits[i]++; return replacement.replace('$1', m[1]); });
  });
  text = text
    .replace(/https:\/\/github\.com\/blinko-space\/blinko(?![\w-])\/?/g, SITE)
    .replace(/https:\/\/(www\.)?blinko\.(space|com)\/?/g, SITE)
    .replace(/Create a blinko/g, 'Create a ' + NAME)
    // The visible name. Leaves identifiers such as window.Blinko, BlinkoStore and lowercase keys alone.
    .replace(/(?<![\w.$])Blinko(?![\w$])/g, NAME)
    .replace(/블링코|بلينكو/g, NAME);
  if (text !== before) {
    fs.writeFileSync(file, text);
    changed.add(file);
  }
}
const missed = required.filter((_, i) => !hits[i]);
if (missed.length) throw new Error('Patterns not found: ' + missed.map((m) => m[1]).join(' '));

for (const file of walk('/brand/public')) {
  const target = path.join(pub, path.relative('/brand/public', file));
  if (!fs.existsSync(target)) throw new Error('No upstream file to replace: ' + target);
  fs.copyFileSync(file, target);
  changed.add(target);
}

// Footer on every page (all routes are served by this one HTML file).
const indexPath = path.join(pub, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('</body>')) throw new Error('No </body> in index.html');
fs.writeFileSync(indexPath, html.replace('</body>', () => fs.readFileSync('/brand/footer.html', 'utf8') + '</body>'));
changed.add(indexPath);

// Browsers that already visited keep the old files unless the service worker sees new revisions.
const swPath = path.join(pub, 'sw.js');
let bumped = 0;
const sw = fs.readFileSync(swPath, 'utf8').replace(/\{url:"([^"]+)",revision:(null|"\w+")\}/g, (all, url) => {
  const file = path.join(pub, url);
  if (!changed.has(file)) return all;
  bumped++;
  return `{url:"${url}",revision:"${crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex')}"}`;
});
fs.writeFileSync(swPath, sw);
console.log(`Rebranded ${changed.size} files, ${bumped} service worker revisions updated`);
