/* Tiny Wins · 微光花园 — procedurally grown SVG flowers.
 * Every flower is a pure function of its entry: same win, same bloom.
 * User-written text is never inserted into these SVG strings.
 */
(function (root) {
  'use strict';

  const core = root.TinyWins || (typeof require === 'function' ? require('./garden-core.js') : null);

  function round(n) {
    return Number(n.toFixed(1));
  }

  function buildDefs() {
    let defs = '';
    defs += '<linearGradient id="leafGrad" x1="0" y1="0" x2="1" y2="0.6">';
    defs += '<stop offset="0" stop-color="#3d8067"/><stop offset="1" stop-color="#8bc3a0"/>';
    defs += '</linearGradient>';
    defs += '<radialGradient id="bloomGlow">';
    defs += '<stop offset="0" stop-color="#fff4c7" stop-opacity="0.95"/>';
    defs += '<stop offset="0.48" stop-color="#ffe6a3" stop-opacity="0.36"/>';
    defs += '<stop offset="1" stop-color="#ffe6a3" stop-opacity="0"/>';
    defs += '</radialGradient>';
    for (const key of core.CATEGORY_ORDER) {
      const c = core.CATEGORIES[key];
      defs += '<linearGradient id="petal-' + key + '" x1="0" y1="1" x2="0.25" y2="0">';
      defs += '<stop offset="0" stop-color="' + c.color + '"/>';
      defs += '<stop offset="0.62" stop-color="' + c.color + '"/>';
      defs += '<stop offset="1" stop-color="' + c.light + '"/>';
      defs += '</linearGradient>';
    }
    return defs;
  }

  function daisy(categoryKey, category, rng) {
    const count = 7 + Math.floor(rng() * 4);
    const offset = rng() * 360;
    let petals = '';
    for (let i = 0; i < count; i += 1) {
      const angle = offset + (i * 360) / count;
      petals +=
        '<path d="M0 -4 C-12 -16 -12 -36 0 -48 C12 -36 12 -16 0 -4Z" ' +
        'fill="url(#petal-' + categoryKey + ')" transform="rotate(' + round(angle) + ')"/>';
    }
    return (
      petals +
      '<circle r="12.5" fill="' + category.center + '"/>' +
      '<circle cx="-3.5" cy="-3.8" r="4" fill="#fff7db" opacity="0.38"/>' +
      '<circle cx="4" cy="4" r="1.6" fill="#fff7db" opacity="0.24"/>'
    );
  }

  function cosmos(categoryKey, category, rng) {
    const count = 5 + Math.floor(rng() * 2);
    const offset = rng() * 60;
    let petals = '';
    for (let i = 0; i < count; i += 1) {
      const angle = offset + (i * 360) / count;
      petals +=
        '<path d="M0 0 C-20 -9 -25 -29 -13 -42 C-5 -49 5 -49 13 -42 C25 -29 20 -9 0 0Z" ' +
        'fill="url(#petal-' + categoryKey + ')" opacity="0.96" transform="rotate(' + round(angle) + ')"/>';
    }
    return (
      petals +
      '<circle r="12" fill="' + category.center + '"/>' +
      '<circle cx="-3.5" cy="-3.5" r="3.8" fill="#fff7db" opacity="0.36"/>'
    );
  }

  function poppy(categoryKey, category, rng) {
    const offset = rng() * 45;
    let petals = '';
    for (let i = 0; i < 4; i += 1) {
      const angle = offset + i * 90;
      petals +=
        '<ellipse cx="0" cy="-26" rx="24" ry="30" fill="url(#petal-' + categoryKey + ')" ' +
        'opacity="0.95" transform="rotate(' + round(angle) + ')"/>';
    }
    return (
      petals +
      '<circle r="10.5" fill="' + category.center + '"/>' +
      '<circle cx="-3" cy="-3" r="3.2" fill="#fff7db" opacity="0.32"/>' +
      '<circle cx="18" cy="-8" r="2.2" fill="' + category.center + '" opacity="0.7"/>' +
      '<circle cx="-15" cy="11" r="1.8" fill="' + category.center + '" opacity="0.6"/>'
    );
  }

  function tulip(categoryKey, category, rng) {
    const lean = round((rng() - 0.5) * 8);
    return (
      '<g transform="rotate(' + lean + ')">' +
      '<path d="M0 27 C-29 16 -40 -8 -33 -39 C-27 -55 -10 -55 0 -43 C10 -55 27 -55 33 -39 C40 -8 29 16 0 27Z" ' +
      'fill="url(#petal-' + categoryKey + ')"/>' +
      '<path d="M0 25 C-19 8 -21 -22 0 -46 C21 -22 19 8 0 25Z" fill="' + category.light + '" opacity="0.36"/>' +
      '<path d="M-15 -25 C-11 -36 -6 -42 0 -46" fill="none" stroke="#fff7db" stroke-width="2" stroke-linecap="round" opacity="0.3"/>' +
      '</g>'
    );
  }

  const BLOSSOMS = [daisy, cosmos, poppy, tulip];

  function buildFlower(entry, index, total) {
    const categoryKey = core.CATEGORIES[entry.category] ? entry.category : 'life';
    const category = core.CATEGORIES[categoryKey];
    const seed = core.hashString(entry.id + '|' + entry.text);
    const rng = core.mulberry32(seed);

    const left = 102;
    const right = 658;
    let baseX = total === 1 ? 376 : left + (index / (total - 1)) * (right - left);
    baseX += (rng() - 0.5) * (total > 7 ? 20 : 32);
    baseX = Math.max(80, Math.min(680, baseX));
    const baseY = 530 + rng() * 28;
    const height = 180 + rng() * 102;
    const bend = (rng() - 0.5) * 24;
    const angle = (rng() - 0.5) * 16;
    const size = 0.86 + rng() * 0.28;
    const type = (seed + index * 3) % BLOSSOMS.length;
    const blossom = BLOSSOMS[type](categoryKey, category, rng);

    const leafOneT = 0.29 + rng() * 0.07;
    const leafTwoT = 0.5 + rng() * 0.08;
    const leafOneSide = seed % 2 === 0 ? 1 : -1;
    const leafTwoSide = -leafOneSide;
    const leafOneScale = 0.68 + rng() * 0.26;
    const leafTwoScale = 0.54 + rng() * 0.22;

    const leaf = function (t, side, scale) {
      const y = baseY - height * t;
      const x = baseX + 2 * t * (1 - t) * bend;
      const rotation = (side > 0 ? -1 : 1) * (24 + rng() * 12);
      return (
        '<g transform="translate(' + round(x) + ' ' + round(y) + ') rotate(' + round(rotation) + ') scale(' +
        round(side * scale) + ' ' + round(scale) + ')">' +
        '<path d="M0 0 C14 -19 42 -24 72 -7 C48 10 17 12 0 0Z" fill="url(#leafGrad)"/>' +
        '<path d="M5 -1 C24 -7 45 -9 64 -6" fill="none" stroke="#d8ebd0" stroke-width="1.5" ' +
        'stroke-linecap="round" opacity="0.43"/>' +
        '</g>'
      );
    };

    const stem =
      '<path d="M' + round(baseX) + ' ' + round(baseY) + ' Q' + round(baseX + bend) + ' ' +
      round(baseY - height * 0.52) + ' ' + round(baseX) + ' ' + round(baseY - height) + '" ' +
      'fill="none" stroke="#8cc49e" stroke-width="3.4" stroke-linecap="round"/>';

    const headX = baseX;
    const headY = baseY - height;

    return (
      '<g class="garden-flower" data-id="' + entry.id + '" tabindex="0" role="button">' +
      '<ellipse cx="' + round(baseX) + '" cy="' + round(baseY + 3) + '" rx="30" ry="7" fill="#0f3028" opacity="0.24"/>' +
      '<g class="flower-rise" style="animation-delay:' + Math.min(index * 75, 700) + 'ms">' +
      '<g transform="rotate(' + round(angle) + ' ' + round(baseX) + ' ' + round(baseY) + ')">' +
      stem +
      leaf(leafOneT, leafOneSide, leafOneScale) +
      leaf(leafTwoT, leafTwoSide, leafTwoScale) +
      '<g transform="translate(' + round(headX) + ' ' + round(headY) + ') scale(' + round(size) + ')">' +
      '<circle class="flower-glow" r="64" fill="url(#bloomGlow)"/>' +
      '<g class="bloom-pop" style="animation-delay:' + Math.min(260 + index * 75, 1000) + 'ms">' +
      blossom +
      '</g>' +
      '</g>' +
      '</g>' +
      '</g>' +
      '</g>'
    );
  }

  /** Return SVG markup for the newest `max` entries (default 12). */
  function buildFlowers(entries, max) {
    const visible = core.getFlowerEntries(entries, max);
    return visible
      .map(function (entry, index) {
        return buildFlower(entry, index, visible.length);
      })
      .join('');
  }

  /** A small, colour-matched blossom for the journal and tooltip. */
  function miniFlower(categoryKey) {
    const key = core.CATEGORIES[categoryKey] ? categoryKey : 'life';
    const c = core.CATEGORIES[key];
    let petals = '';
    for (let i = 0; i < 5; i += 1) {
      petals +=
        '<ellipse cx="0" cy="-8.2" rx="5" ry="7.8" fill="' + c.color + '" transform="rotate(' +
        (i * 72 - 90) + ')"/>';
    }
    return (
      '<svg class="mini-flower" viewBox="-20 -20 40 40" aria-hidden="true" focusable="false">' +
      petals +
      '<circle r="4.4" fill="' + c.center + '"/>' +
      '<circle cx="-1.4" cy="-1.4" r="1.35" fill="#fff8e2" opacity="0.55"/>' +
      '</svg>'
    );
  }

  const api = {
    buildDefs: buildDefs,
    buildFlower: buildFlower,
    buildFlowers: buildFlowers,
    miniFlower: miniFlower,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GardenArt = api;
})(typeof window !== 'undefined' ? window : globalThis);
