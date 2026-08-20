// Chrome manifest icons must be PNG — render the size-specific SVG sources
// to pixel-exact PNGs so nothing is scaled (= no blur).
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';

for (const size of [16, 32, 48, 128]) {
  const svg = readFileSync(`src/assets/icon-${size}.svg`, 'utf8');
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(`dist/icon-${size}.png`, png);
  console.log(`icon-${size}.png ${png.length}b`);
}
