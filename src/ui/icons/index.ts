/**
 * Original 32 px "Precision Deep-Space Telemetry" glyphs, drawn for Containment.
 *
 * Every glyph is three layers that inherit `currentColor` only, so buttons, the
 * ability dock and contrast enforcement keep owning the colour:
 *  1. backplate  – a 22% tint of the silhouette for weight at 16 px,
 *  2. geometry   – crisp 1.8 px structural contours inside the 2..30 safe zone,
 *  3. focal core – solid accents (visor slits, cores, pips, pins, sparks).
 */

/** Layer 1: silhouette backplate. */
const F = (d: string) => `<path fill="currentColor" fill-opacity="0.22" stroke="none" d="${d}"/>`;
/** Layer 2: structural contour. */
const S = (d: string) => `<path d="${d}"/>`;
/** Layer 3: solid focal accent. */
const A = (d: string) => `<path fill="currentColor" stroke="none" d="${d}"/>`;
const disc = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" fill-opacity="0.22" stroke="none"/>`;
const ring = (cx: number, cy: number, r: number, dash = '') => `<circle cx="${cx}" cy="${cy}" r="${r}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const dot = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number, rotate = 0) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${rotate ? ` transform="rotate(${rotate} ${cx} ${cy})"` : ''}/>`;
const spin = (markup: string, degrees: number) => `<g transform="rotate(${degrees} 16 16)">${markup}</g>`;

const HEX = 'M16 2l12 7v14l-12 7-12-7V9z';
const TREFOIL_BLADE = 'M10.5 6.5A11 11 0 0 1 21.5 6.5L18 12.5A4 4 0 0 0 14 12.5z';
const BURN_FLAME = 'M16 3c1 6 9 9 9 16a9 9 0 0 1-18 0c0-4 2-7 5-9l1.5 5C14 12 16 8 16 3z';
const SHIELD = 'M16 3l11 4.5V16c0 6-5 11-11 13.5C10 27 5 22 5 16V7.5z';

const glyphs = {
  // Weapons: side elevations, muzzle right.
  pistol: F('M4 10h20l3 3v3H14l-1.5 4H10l-1.8 7H4l2.5-11H4z')
    + S('M4 10h20l3 3v3H14l-1.5 4H10l-1.8 7H4l2.5-11H4zM7 10V8h9v2M13 16v3.5h3')
    + dot(21, 13, 1.4) + A('M6.5 12h5v1.4h-5z'),
  rifle: F('M2 12h9l2-2h10v2h6v3h-6v2H15l-2 3h-2l-1.5 6H6l1.5-7H2z')
    + S('M2 12h9l2-2h10v2h6v3h-6v2H15l-2 3h-2l-1.5 6H6l1.5-7H2zM13 10V7h7v3M16 17l1.5 5h3l-1-5')
    + dot(16.5, 8.5, 1.1) + A('M23 12.8h5.5v1.4H23z'),
  shotgun: F('M3 11h24v3H11l-4 9H3l3-8H3zM15 14h8v5h-8z')
    + S('M3 11h24v3H11l-4 9H3l3-8H3zM11 14h17v2.6H11M15 14v5h8v-5')
    + A('M25.5 11.6h2.8v1.8h-2.8zM12 12h3.5v1.2H12z') + dot(5.5, 13.5, 1),
  plasma: F('M3 11h8l3-4h9l5 5v4l-5 5h-9l-3-4H3z')
    + S('M3 11h8l3-4h9l5 5v4l-5 5h-9l-3-4H3zM28 12.5h2M28 15.5h2M7 17l-2 8h4l2-6M13 7.5v13M21.5 7.5v13')
    + dot(17.2, 14, 2.4) + dot(29, 14, 0.9),
  rocket: F('M3 11h18l3 .5 5 3-5 3-3 .5H3z')
    + S('M3 11h18v7H3zM21 11.5h3l5 3-5 3h-3M3 11l-1-3h4l2 3M3 18l-1 3h4l2-3M10 18l-1 6h3l1-6M13 11V8h4v3')
    + A('M24.5 12.6l3.6 1.9-3.6 1.9z') + dot(5, 14.5, 1.2),
  grenade: disc(16, 19, 9)
    + ring(16, 19, 9) + ring(9.5, 5.5, 2.4) + S('M19 7h5l2 5M8 17h16M8 21h16M12 7.5L13 10')
    + A('M13 6h6v4h-6z') + dot(16, 24.6, 1.3),
  medkit: F('M4 9h24v18H4z')
    + S('M4 9h24v18H4zM11 9V5h10v4M4 13h3M25 13h3')
    + A('M14 12h4v4h4v4h-4v4h-4v-4h-4v-4h4z'),
  credits: F('M16 3l11 6.5v13L16 29 5 22.5v-13z')
    + S('M16 3l11 6.5v13L16 29 5 22.5v-13zM16 8l6 3.5v9L16 24l-6-3.5v-9z')
    + A('M16 12l3.5 4-3.5 4-3.5-4z'),
  'credits-info': disc(16, 16, 12)
    + ring(16, 16, 12) + S('M16 2v2.4M16 27.6V30M2 16h2.4M27.6 16H30M13 23.5h6')
    + dot(16, 10.4, 1.7) + A('M14.6 14h2.8v9.5h-2.8z'),
  health: F('M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z')
    + S('M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z')
    + A('M14 14h4v4h-4z'),
  armor: F(SHIELD)
    + S(`${SHIELD}M16 8l6 2.5V16c0 3.5-2.5 6.5-6 8.5-3.5-2-6-5-6-8.5v-5.5z`)
    + A('M12.5 14l3.5-2 3.5 2v2.4l-3.5-2-3.5 2z'),

  // Breacher.
  ram: F('M12 6h8l8 10-8 10h-8l4-10z')
    + S('M12 6h8l8 10-8 10h-8l4-10zM3 10h7M2 16h10M3 22h7')
    + A('M21 9.5l5.2 6.5-5.2 6.5 2-6.5z'),
  'seismic-slam': F('M11 3h10v6H11zM8 24a8 5.5 0 0 1 16 0z')
    + S('M11 3h10v6H11zM3 24h26M4 24a12 9 0 0 1 6-7M28 24a12 9 0 0 0-6-7M8 24a8 5.5 0 0 1 4-4.3M24 24a8 5.5 0 0 0-4-4.3M10 24l-1.5 4M16 24v4.5M22 24l1.5 4')
    + A('M14.8 9h2.4v10h-2.4zM13 5h6v2h-6zM16 18.5l1.4 2.6 2.6.9-2.6.9L16 25.5l-1.4-2.6-2.6-.9 2.6-.9z'),
  bulwark: F('M6 5h20v15l-10 8-10-8z')
    + S('M6 5h20v15l-10 8-10-8zM6 15.5h20M10 16v4M22 16v4M16 16v7M3 28l5-4M29 28l-5-4')
    + A('M10 9.5h12v3H10z'),
  railbreaker: F('M18 4h4v24h-4zM2 11.5h15v9H2z')
    + S('M2 11.5h15M2 20.5h15M18 4h4v24h-4zM24 9l4-4M24 23l4 4M19 10l2 2M21 20l-2 2')
    + A('M4 14.6h22l3 1.4-3 1.4H4z'),

  // Cryo.
  'frost-trail': F('M19 11h6l4 5-4 5h-6l-3-2v-6zM2 20c5 0 8-5 14-5v2c-5 1-8 9-14 9z')
    + S('M19 11h6l4 5-4 5h-6zM19 11l-3 2v6l3 2M2 20c5 0 8-5 14-5M2 26c6 0 9-8 14-9')
    + dot(24, 16, 1.5) + A('M6 8.5l1.3 2-1.3 2-1.3-2zM11 4.5l1 1.6-1 1.6-1-1.6zM3.5 13l.9 1.4-.9 1.4-.9-1.4z'),
  'cryo-nova': disc(16, 16, 10.5)
    + ring(16, 16, 10.5) + S('M16 8v5M16 19v5M9.1 12l4.3 2.5M18.6 17.5l4.3 2.5M9.1 20l4.3-2.5M18.6 14.5l4.3-2.5M16 4V2M26.4 10l1.7-1M26.4 22l1.7 1M5.6 10L3.9 9M5.6 22l-1.7 1M16 28v2')
    + A('M16 13.2l2.4 1.4v2.8L16 18.8l-2.4-1.4v-2.8z'),
  glacier: F('M4 27l3-13 5-4 3-7 5 6 4-2 4 20z')
    + S('M4 27l3-13 5-4 3-7 5 6 4-2 4 20zM2 27h28M15 3l1 24M12 10l4 6M7 14l5 3M24 7l-3 9 3 11')
    + A('M15 3l5 6-4 7z'),
  whiteout: F('M16 16C16 10 20 5 27 5c-3 2-5 5-5 9-2 1-4 2-6 2z') + spin(F('M16 16C16 10 20 5 27 5c-3 2-5 5-5 9-2 1-4 2-6 2z'), 180)
    + S('M16 16C16 10 20 5 27 5c-3 2-5 5-5 9-2 1-4 2-6 2z') + spin(S('M16 16C16 10 20 5 27 5c-3 2-5 5-5 9-2 1-4 2-6 2z'), 180)
    + S('M4.5 13a12 12 0 0 1 3.5-6.5M27.5 19a12 12 0 0 1-3.5 6.5')
    + dot(16, 16, 2.2) + A('M6 2.8l1.4 2.2-1.4 2.2-1.4-2.2zM26 24.8l1.4 2.2-1.4 2.2-1.4-2.2z'),

  // Pyro.
  afterburn: F('M14 6l14 10-14 10 4-10zM14 12c-4 0-6-3-11-2 3 2 4 4 6 4zM14 20c-4 0-6 3-11 2 3-2 4-4 6-4z')
    + S('M14 6l14 10-14 10 4-10zM14 12c-4 0-6-3-11-2 3 2 4 4 6 4M14 20c-4 0-6 3-11 2 3-2 4-4 6-4M12 16H7')
    + dot(21, 16, 1.8) + dot(4, 16, 1.1),
  flashfire: F('M8 14l16-9a18 18 0 0 1 0 22L8 18z')
    + S('M8 14l16-9M8 18l16 9M24 5a18 18 0 0 1 0 22M11 16c3-1 5-3 8-3.5M11 16h9M11 16c3 1 5 3 8 3.5')
    + A('M3 13h5v6H3z') + dot(22, 10, 1.1) + dot(22.5, 22, 1.1) + dot(25.5, 16, 1.3),
  'napalm-charge': F('M11 6h10v9l-5 3-5-3zM4 25a12 4 0 0 1 24 0 12 4 0 0 1-24 0z')
    + S('M12 3h8v3h-8zM11 6h10v9l-5 3-5-3zM11 10h10M7 20c1-1 1-2 0-3.5M25 20c1-1 1-2 0-3.5') + ellipse(16, 25, 12, 4)
    + dot(16, 13, 1.3) + A('M10 25c2-1.6 10-1.6 12 0-2 1.6-10 1.6-12 0z'),
  meltdown: disc(16, 16, 6.5)
    + ring(16, 16, 5.5) + ellipse(16, 16, 13, 4, -28) + ellipse(16, 16, 13, 4, 28)
    + S('M16 2.5v4M16 25.5v4M2.5 16h3.5M26 16h3.5')
    + dot(16, 16, 3.2),

  // Arc.
  'static-step': F('M20 11h6l1 9h-2l-.5 8h-3l-.5-8h-2z')
    + S('M20 11h6l1 9h-2l-.5 8h-3l-.5-8h-2zM12.5 11l4 4-3 2 4.5 5')
    + `<path stroke-dasharray="2 2" d="M5 11h5l1 9H9.5L9 28H6.5L6 20H4z"/>` + ring(7.5, 7, 2.2, '2 1.5')
    + dot(23, 7, 2.4) + A('M17 21l1 1-2 .5z'),
  overload: disc(6, 7, 2.8) + disc(26, 9, 2.8) + disc(14, 26, 2.8)
    + ring(6, 7, 2.6) + ring(26, 9, 2.6) + ring(14, 26, 2.6)
    + S('M14 13.5l-2-.5-1-3-3-1M18 13.5l2 .5 1-3 2.6-.5M16 18l1.5 2.5-2.5 1.5-.5 1.5')
    + A('M16 12l3 3-3 3-3-3z') + dot(6, 7, 1) + dot(26, 9, 1) + dot(14, 26, 1),
  'tesla-pylon': F('M13 28l2-16h2l2 16z') + disc(16, 8.5, 4)
    + S('M13 28l2-16h2l2 16zM9 28h14M14.4 18h3.2M13.8 23h4.4M10 4.5l-2 2 2 2.5-2 2.5M22 4.5l2 2-2 2.5 2 2.5M6 3l-2.5 3 2.5 3-2.5 3M26 3l2.5 3-2.5 3 2.5 3')
    + dot(16, 8.5, 2.8),
  overclock: disc(16, 17, 11)
    + ring(16, 17, 11) + S('M13 3h6M16 3v3M25 7.5l2-2M16 8.5v2M16 25.5v-2M7.5 17h2M24.5 17h-2')
    + A('M17.5 11l-4.5 7h3l-1 5.5 4.5-7.5h-3z'),

  // Rig augments.
  afterquake: F('M6 26a10 8 0 0 1 20 0z')
    + S('M2 26h28M6 26a10 8 0 0 1 20 0M10 26a6 4.5 0 0 1 12 0M16 9v5M3 22l2 1M29 22l-2 1')
    + A('M13 4h6v5h-6z') + dot(16, 24, 1.4),
  'reinforced-bulwark': F('M4 7h20v13l-10 9-10-9z')
    + S('M4 7h20v13l-10 9-10-9zM8 7V3h20v13l-4 3.6')
    + A('M12.5 11h3v3.5H19v3h-3.5V21h-3v-3.5H9v-3h3.5z'),
  'spreading-nova': disc(16, 16, 7)
    + ring(16, 16, 7) + ring(16, 16, 4, '1.6 1.4')
    + S('M16 9V3M13.5 5.5L16 3l2.5 2.5M16 23v6M13.5 26.5L16 29l2.5-2.5M9 16H3M5.5 13.5L3 16l2.5 2.5M23 16h6M26.5 13.5L29 16l-2.5 2.5')
    + A('M16 13.5l2.2 1.25v2.5L16 18.5l-2.2-1.25v-2.5z'),
  'twin-glacier': F('M3 28l2-14 4-5 4 6 1 13zM15 28l2-17 5-8 5 8 2 17z')
    + S('M3 28l2-14 4-5 4 6 1 13zM15 28l2-17 5-8 5 8 2 17zM9 9l-1 19M22 3v25M2 28h28')
    + A('M9 9l4 6-4 1zM22 3l5 8-5 3z'),
  'scorched-fan': F('M7 10l17-7a14 14 0 0 1 0 15L7 13zM7 25a11 3.5 0 0 1 22 0 11 3.5 0 0 1-22 0z')
    + S('M7 10l17-7M7 13l17 5M24 3a14 14 0 0 1 0 15') + ellipse(18, 25, 11, 3.5)
    + A('M3 9h4v5H3zM14 25c0-2 1-3.5 2-5 0 2 2 2.5 2 1 1 1 2 2.5 2 4z'),
  'napalm-triplet': F('M12 5h8v8l-4 3-4-3zM3 28l4-6 4 6zM12 28l4-6 4 6zM21 28l4-6 4 6z')
    + S('M13 3h6v2h-6zM12 5h8v8l-4 3-4-3zM13 15l-6 7M16 16v6M19 15l6 7M3 28l4-6 4 6zM12 28l4-6 4 6zM21 28l4-6 4 6z')
    + dot(16, 9, 1.3) + A('M5.5 27l1.5-2.4 1.5 2.4zM14.5 27l1.5-2.4 1.5 2.4zM23.5 27l1.5-2.4 1.5 2.4z'),
  'forked-overload': disc(6.5, 6, 2.8) + disc(25.5, 6, 2.8) + disc(16, 27, 3)
    + ring(6.5, 6, 2.6) + ring(25.5, 6, 2.6) + ring(16, 27, 2.8)
    + S('M16 24l-1.5-4 2.5-2-1-3M16 15l-3-1.5.5-3-3.5-1.5-1.5-1.5M16 15l3-1.5-.5-3 3.5-1.5 1.5-1.5')
    + dot(16, 27, 1.6) + dot(6.5, 6, 1) + dot(25.5, 6, 1),
  'twin-pylon': F('M5.5 28l1.8-15h1.4l1.8 15zM21.5 28l1.8-15h1.4l1.8 15z') + disc(8, 9, 3.5) + disc(24, 9, 3.5)
    + S('M5.5 28l1.8-15h1.4l1.8 15M21.5 28l1.8-15h1.4l1.8 15M3 28h10M19 28h10M11.5 9l2-2 1.5 3 1.5-3 1.5 3 1.5-3 2 2M6.5 21h3M22.5 21h3')
    + dot(8, 9, 2.2) + dot(24, 9, 2.2),
  'reserve-thruster': F('M4 7l9 9-9 9 3-9z')
    + S('M4 7l9 9-9 9 3-9zM12 7l9 9-9 9 3-9zM23 17.5h6v10h-6zM25 16h2')
    + A('M12 7l9 9-9 9 3-9zM24.6 22h2.8v4h-2.8z'),
  'tactical-salvage': disc(16, 16, 10)
    + S('M7 8a11 11 0 1 1-2.5 10M7 3v5H2')
    + A('M14 10h4v4h4v4h-4v4h-4v-4h-4v-4h4z'),
  'drive-dynamo': F(HEX)
    + S(`${HEX}M4 13h3.5M4 16h3.5M4 19h3.5M24.5 13H28M24.5 16H28M24.5 19H28`)
    + A('M16 5l4.5 6H18l2 5h-3.2l1.2 9-6-11h3.2l-2-3H11.5z'),
  'slide-loader': F('M19 5h8v22h-8z')
    + S('M19 5h8v22h-8zM3 16h12M11 11l5 5-5 5M3 10h5M3 22h5')
    + A('M21 8h4v2.6h-4zM21 12h4v2.6h-4zM21 16h4v2.6h-4z'),
  'impact-thruster': F('M4 11l8 5-8 5 2.4-5z') + disc(21, 16, 8)
    + S('M4 11l8 5-8 5 2.4-5z') + ring(21, 16, 8, '3 2.5') + S('M16 4v4M16 24v4M27 8l-3 3M27 24l-3-3')
    + dot(21, 16, 2.8),
  'blitz-reset': F('M4 8l9 8-9 8 2.8-8z')
    + S('M4 8l9 8-9 8 2.8-8zM15 16h13M23 11l5 5-5 5')
    + A('M20 5l-4 7h4.5l-2 6 6.5-8.5H21z'),
  'gravity-anchor': disc(16, 16, 10)
    + ring(16, 16, 10, '3 2.2') + S('M16 3v5M16 29v-5M3 16h5M29 16h-5M12 7l4 4 4-4M12 25l4-4 4 4M7 12l4 4-4 4M25 12l-4 4 4 4')
    + dot(16, 16, 3),

  // Transformative augments.
  'siege-plow': F('M9 4h5l12 10-12 10H9l6-10z')
    + S('M9 4h5l12 10-12 10H9l6-10zM6 25.5h18a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4zM2 9h4M2 14h7M2 19h4')
    + A('M17.5 12.6h4l1.6 1.4-1.6 1.4h-4z') + dot(8, 27.5, 1) + dot(15, 27.5, 1) + dot(22, 27.5, 1),
  'fault-line': F('M1.5 27l6-8v-3l6-4V8l7-4 8-2-3 7-6 4v4l-6 4v4l-6 5z')
    + S('M5 13l3 2M10 7l2 3M20 22l3 2M14 26l2 2M24 3h5v5')
    + A('M2 28l6-7v-4l6-3v-4l7-3 8-4-6 6-7 3v4l-6 3v4l-6 5z'),
  'shard-harvest': F('M5 13l5-5 6 1 3 6-3 6-6 2-5-4z')
    + S('M5 13l5-5 6 1 3 6-3 6-6 2-5-4zM10 8l2 7H5M12 15l4 6')
    + A('M19 11l9-7-6 9zM21 15l8 1.5-8 1.5zM19.5 20.5l8.5 7.5-10.5-5z'),
  'ice-road': F('M12 4h8l6 24H6z')
    + S('M12 4h8l6 24H6zM3 12l2-3 2 3M3 19l2-3 2 3M25 12l2-3 2 3M25 19l2-3 2 3')
    + A('M15.2 6h1.6v4h-1.6zM15 13h2v4.5h-2zM14.7 20.5h2.6v6h-2.6z'),
  'ember-relay': F('M2 24a7 3 0 0 1 14 0 7 3 0 0 1-14 0z') + disc(25, 20, 4)
    + ellipse(9, 24, 7, 3) + ring(25, 20, 4) + `<path stroke-dasharray="2.2 2" d="M11 12c3-7 12-9 14 3"/>` + S('M25 14.5v1.5M25 24v1.5M19.5 20H21M29 20h1.5')
    + A('M9 24c-3-2-3-5 0-9 1 3 3 3 3 6s-1.5 3-3 3zM18.4 4.6l1.3 1.8-1.3 1.8-1.3-1.8z') + dot(25, 20, 1.4),
  'meltdown-core': disc(16, 16, 7.5)
    + S('M16 4a12 12 0 1 1-12 12M28 16h-2.5M16 28v-2.5M16 4v2.5') + ring(16, 16, 7.5)
    + dot(16, 16, 3.5) + dot(4, 16, 1.9),
  'pilgrim-pylon': F('M19.5 13l1.2-6.5h1.6l1.2 6.5zM14 15l2.6 1.5v3L14 21l-2.6-1.5v-3z')
    + ring(14, 18, 10, '3 2.2') + S('M19.5 13l1.2-6.5h1.6l1.2 6.5zM16.6 15.4l3-2.6M16.2 26.4L14 28l2.2 1.6')
    + A('M14 15l2.6 1.5v3L14 21l-2.6-1.5v-3z') + dot(21.5, 4.6, 1.8),
  'live-wire': F('M4 11h4v10H4zM24 11h4v10h-4z')
    + S('M8 11H4v10h4M24 11h4v10h-4M8 16h16M11 12l1.5 2.5L14 12l1.5 2.5L17 12l1.5 2.5L20 12l1.5 2.5M11 20l1.5-2.5L14 20l1.5-2.5L17 20l1.5-2.5L20 20l1.5-2.5')
    + dot(6, 16, 1.8) + dot(26, 16, 1.8),

  // Rigs.
  breacher: F('M4 5h24v22H4z')
    + S('M4 5h24v22H4zM20 10v12M4 10H2M4 22H2M28 10h2M28 22h2')
    + A('M9 10l8 6-8 6 2.5-6zM21 10h2.4v12H21z'),
  cryo: F(HEX)
    + S(`${HEX}M16 7v5M16 20v5M8.2 11.5l4.3 2.5M19.5 18l4.3 2.5M8.2 20.5l4.3-2.5M19.5 14l4.3-2.5`)
    + A('M16 12.4l3.1 1.8v3.6L16 19.6l-3.1-1.8v-3.6z'),
  pyro: F(HEX)
    + S(HEX)
    + A('M16.5 7c0 4.5 5.5 5.5 5 11-.5 6-11 6-11 0 0-3 2.5-5.5 2.5-5.5l1 3.5z'),
  arc: F(HEX)
    + S(HEX)
    + A('M18 6.5l-8 11h6l-2.5 8 8.5-12h-6z'),

  // Boon families.
  'family-kinetic': F('M4 5h9v8H4zM19 19h9v8h-9z')
    + S('M4 5h9v8H4zM19 19h9v8h-9zM13 9h9M19 6l3 3-3 3M19 23h-9M13 20l-3 3 3 3')
    + A('M16 12.5l1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4-2.4-1.1 2.4-1.1z'),
  'family-cryo': F('M16 8l7 4v8l-7 4-7-4v-8z')
    + S('M16 3v26M5 9.5l22 13M5 22.5l22-13M12 5l4 4 4-4M12 27l4-4 4 4M5 14l5-2-1-5M27 18l-5 2 1 5M5 18l5 2-1 5M27 14l-5-2 1-5')
    + dot(16, 16, 2.2),
  'family-pyro': disc(16, 17, 12)
    + ring(16, 17, 12) + S('M16.5 6c1 5 7 7 7 12.5a7.5 7.5 0 0 1-15 0c0-3.5 2-6 4.5-8l1 4c1-3 2.5-5 2.5-8.5z')
    + A('M16 15c-1 3.5-3.5 4.5-2.8 7.5.8 2.6 5.6 2.6 5.6 0 0-2.6-2.8-4-2.8-7.5z') + dot(25, 6, 1.2),
  'family-reactor': F(TREFOIL_BLADE) + spin(F(TREFOIL_BLADE), 120) + spin(F(TREFOIL_BLADE), 240)
    + S(TREFOIL_BLADE) + spin(S(TREFOIL_BLADE), 120) + spin(S(TREFOIL_BLADE), 240) + ring(16, 16, 13.5, '3 2.4')
    + dot(16, 16, 2.4),
  'family-recovery': disc(16, 16, 12)
    + ring(16, 16, 12) + S('M5 17h5l2-5 3.5 9 3-6.5 1.5 2.5H27')
    + A('M20.4 6h2.2v2.4H25v2.2h-2.4V13h-2.2v-2.4H18V8.4h2.4z'),

  // Rarities: escalating diamond tiers.
  'rarity-common': F('M16 8l8 8-8 8-8-8z')
    + S('M16 8l8 8-8 8-8-8z')
    + dot(16, 16, 1.8),
  'rarity-uncommon': F('M16 5l11 11-11 11L5 16z')
    + S('M16 5l11 11-11 11L5 16z')
    + A('M16 11.5l4.5 4.5-4.5 4.5-4.5-4.5z'),
  'rarity-rare': F('M16 3l12 13-12 13L4 16z')
    + S('M16 3l12 13-12 13L4 16zM16 8.5l6.5 7.5-6.5 7.5L9.5 16zM2 11v10M30 11v10')
    + A('M16 12l3.5 4-3.5 4-3.5-4z'),
  'rarity-legendary': F('M16 2l5 9 9 5-9 5-5 9-5-9-9-5 9-5z')
    + S('M16 2l5 9 9 5-9 5-5 9-5-9-9-5 9-5zM5 4l3 3M27 4l-3 3M5 28l3-3M27 28l-3-3')
    + A('M16 10.5l5.5 5.5-5.5 5.5-5.5-5.5z'),

  // Statuses.
  burn: F(BURN_FLAME)
    + S(`${BURN_FLAME}M27 5v4M29 8h-4`)
    + A('M16 15c-1 4-4 5-3 9 1 3 6 3 6 0 0-3-3-5-3-9z'),
  chill: F('M10 5a3 3 0 0 1 6 0v13a5.5 5.5 0 1 1-6 0z')
    + S('M10 5a3 3 0 0 1 6 0v13a5.5 5.5 0 1 1-6 0zM24 4v10M19.7 6.5l8.6 5M19.7 11.5l8.6-5M18 10h1.5')
    + dot(13, 22.5, 3) + A('M12 11h2v10h-2z'),
  freeze: F('M16 3l12 6.5v13L16 29 4 22.5v-13z')
    + S('M16 3l12 6.5v13L16 29 4 22.5v-13zM4 9.5L16 16l12-6.5M16 16v13M9 18l1 3M22 23l2-2')
    + A('M16 3l12 6.5L16 16 4 9.5z'),
  shock: F('M18 2L6 18h9l-2 12 13-18h-9z')
    + S('M18 2L6 18h9l-2 12 13-18h-9zM5 8l3 1.5M27 24l-3-1.5M25 4l-1.5 3M7 28l1.5-3')
    + A('M17 7.5L10.5 16H17l-1 7 6-8.5h-6.5z'),
  acid: F('M16 3C13 9 6 15 6 20a10 10 0 0 0 20 0c0-5-7-11-10-17z')
    + S('M16 3C13 9 6 15 6 20a10 10 0 0 0 20 0c0-5-7-11-10-17zM10 19c0 3 2 5 4 6')
    + dot(19, 20, 2.2) + dot(15, 15, 1.3) + dot(20.5, 25, 1.1),

  // Rooms and encounter marks.
  combat: F('M4 4l3 1 11 11-2 2L5 7zM28 4l-3 1-11 11 2 2L27 7z')
    + S('M4 4l3 1 11 11-2 2L5 7zM28 4l-3 1-11 11 2 2L27 7zM14 20l6-6M18 20l-6-6M19 19l6 6M13 19l-6 6')
    + dot(26, 26, 1.7) + dot(6, 26, 1.7),
  elite: F('M16 2l13 14-13 14L3 16z')
    + S('M16 2l13 14-13 14L3 16zM12 23h8')
    + A('M9 12l4 7h6l4-7-7 4z'),
  medical: F('M7 4h18v24H7z')
    + S('M7 4h18v24H7zM12 2h8v5h-8z')
    + A('M13.5 11h5v4h4v5h-4v4h-5v-4h-4v-5h4z'),
  armory: F('M3 5h26v24H3z')
    + S('M3 5h26v24H3zM3 10h26M8 14v10M12 14v10M8 2v5M24 2v5')
    + A('M19 14h6v3h-6zM19 21h6v3h-6z'),
  boss: F('M6 6l5 5 5-8 5 8 5-5 3 12-8 11H11L3 18z')
    + S('M6 6l5 5 5-8 5 8 5-5 3 12-8 11H11L3 18zM12 25v-3M20 25v-3M16 24v4')
    + A('M9 15l5 3-4.5 1.5zM23 15l-5 3 4.5 1.5z'),

  // Interface chrome.
  pause: F('M8 5h5v22H8zM19 5h5v22h-5z')
    + S('M8 5h5v22H8zM19 5h5v22h-5z')
    + A('M9.6 8h1.8v16H9.6zM20.6 8h1.8v16h-1.8z'),
  settings: F('M12 3h8l1 5 4 2 4 3v6l-4 3-4 2-1 5h-8l-1-5-4-2-4-3v-6l4-3 4-2z')
    + S('M12 3h8l1 5 4 2 4 3v6l-4 3-4 2-1 5h-8l-1-5-4-2-4-3v-6l4-3 4-2z') + ring(16, 16, 4.5)
    + dot(16, 16, 2),
  sound: F('M4 12h6l7-7v22l-7-7H4z')
    + S('M4 12h6l7-7v22l-7-7H4zM22 10c4 3 4 9 0 12M26 6c7 6 7 14 0 20')
    + A('M5.5 13.5h3.5v5H5.5z'),
  mute: F('M4 12h6l7-7v22l-7-7H4z')
    + S('M4 12h6l7-7v22l-7-7H4zM22 12l8 8M30 12l-8 8')
    + A('M5.5 13.5h3.5v5H5.5z'),
  keyboard: F('M3 7h26v19H3z')
    + S('M3 7h26v19H3zM9 21.5h14')
    + A('M6.5 11h3v2.6h-3zM12.5 11h3v2.6h-3zM18.5 11h3v2.6h-3zM24 11h2.5v2.6H24zM6.5 15.5h3v2.6h-3zM12.5 15.5h3v2.6h-3zM18.5 15.5h3v2.6h-3zM24 15.5h2.5v2.6H24z'),
  arrow: F('M4 13.5h14v5H4z')
    + S('M4 16h15')
    + A('M18 8l10 8-10 8z'),
  'arrow-left': F('M14 13.5h14v5H14z')
    + S('M28 16H13')
    + A('M14 8L4 16l10 8z'),
  'arrow-up': F('M13.5 14h5v14h-5z')
    + S('M16 28V13')
    + A('M8 14l8-10 8 10z'),
  check: disc(16, 16, 13)
    + S('M7 16.5l6 6L25.5 9')
    + dot(13, 22.5, 1.6),
  lock: F('M6 14h20v15H6z')
    + S('M6 14h20v15H6zM10 14V8a6 6 0 0 1 12 0v6')
    + A('M16 17.5a2.2 2.2 0 0 1 1.1 4.1V25h-2.2v-3.4a2.2 2.2 0 0 1 1.1-4.1z'),
  warning: F('M16 3l14 25H2z')
    + S('M16 3l14 25H2z')
    + A('M14.7 11h2.6l-.5 9h-1.6zM16 21.6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z'),
  close: disc(16, 16, 13)
    + S('M9 9l14 14M23 9L9 23')
    + dot(16, 16, 1.6),
  reload: F('M25 10A11 11 0 0 0 6.5 9L3.5 12.5l7.5-1zM7 22a11 11 0 0 0 18.5 1l3 -3.5-7.5 1z')
    + S('M25 10A11 11 0 0 0 6.5 9M7 22a11 11 0 0 0 18.5 1')
    + A('M3 6l1 8 7-3zM29 26l-1-8-7 3z') + dot(16, 16, 1.8),
  dash: F('M4 8l10 8-10 8 3-8zM15 8l10 8-10 8 3-8z')
    + S('M4 8l10 8-10 8 3-8zM15 8l10 8-10 8 3-8zM3 4h7M3 28h7')
    + A('M15 8l10 8-10 8 3-8z'),
  overdrive: F('M9 4h14l7 12-7 12H9L2 16z')
    + S('M9 4h14l7 12-7 12H9L2 16z')
    + A('M18 7l-8 11h6l-2 7 8-12h-6z'),
  target: disc(16, 16, 9)
    + ring(16, 16, 9) + ring(16, 16, 4) + S('M16 2v6M16 24v6M2 16h6M24 16h6')
    + dot(16, 16, 1.8),
  ship: F('M16 2l8 9v15l-8 4-8-4V11z')
    + S('M16 2l8 9v15l-8 4-8-4V11zM8 15l-5 5v6h5M24 15l5 5v6h-5M13 25h6')
    + A('M14 9l2-2.4L18 9v6h-4zM4.5 22h2.4v3H4.5zM25.1 22h2.4v3h-2.4z'),
  save: F('M5 3h19l4 4v22H4V3z')
    + S('M5 3h19l4 4v22H4V3zM10 3v9h12V3M9 29V18h14v11M12 22h8M12 25.5h8')
    + A('M17 5h2.6v5H17z'),
  loadout: F('M11 3h10l3 6 5 4-4 15H7L3 13l5-4z')
    + S('M11 3h10l3 6 5 4-4 15H7L3 13l5-4zM11 3v7h10V3M16 10v18M8 16h16')
    + A('M9 19h5v5.5H9zM18 19h5v5.5h-5z'),
  controls: F('M11 3h10v8H11zM2 20h8v9H2zM12 20h8v9h-8zM22 20h8v9h-8z')
    + S('M11 3h10v8H11zM2 20h8v9H2zM12 20h8v9h-8zM22 20h8v9h-8zM16 11v9M6 20v-5h20v5')
    + A('M16 4.8l2.4 3.6h-4.8zM16 26.6l2.4-3.6h-4.8zM4 24.5l3.4-2.4v4.8zM28 24.5l-3.4-2.4v4.8z'),
} as const;

type IconName = keyof typeof glyphs;

/** Canonical names accepted by the shared SVG helper. Prefix aliases also work. */
export const ICON_NAMES: readonly IconName[] = Object.freeze(Object.keys(glyphs) as IconName[]);

const aliases: Readonly<Record<string, IconName>> = {
  evade: 'dash',
  kinetic: 'family-kinetic',
  reactor: 'family-reactor',
  recovery: 'family-recovery',
  wildfire: 'family-pyro',
  'family-arc': 'family-reactor',
  'family-breacher': 'family-kinetic',
  'room-shop': 'armory',
  'room-rest': 'medical',
  'room-exit': 'ship',
  'rarity-epic': 'rarity-legendary',
  'rarity-risk': 'warning',
  'rarity-risky': 'warning',
  'volume': 'sound',
  'credit': 'credits',
  info: 'credits-info',
  about: 'credits-info',
  'menu-credits': 'credits-info',
};

function escapeAttribute(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    };
    return entities[character];
  });
}

/** Render a decorative, color-inheriting SVG. Its containing control owns its label. */
export function icon(name: string, className = ''): string {
  let normalized = name.trim().toLowerCase().replace(/\s+/g, '-');
  normalized = normalized.replace(/^boon-/, 'family-');
  const plainName = normalized.replace(/^(weapon|ability|rig|status|room)-/, '');
  const candidate = aliases[normalized] ?? aliases[plainName] ?? normalized;
  const resolved = Object.hasOwn(glyphs, candidate)
    ? candidate as IconName
    : Object.hasOwn(glyphs, plainName) ? plainName as IconName : 'warning';
  const classes = escapeAttribute(`icon ui-icon${className ? ` ${className}` : ''}`);

  return `<svg class="${classes}" data-icon="${resolved}" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${glyphs[resolved]}</svg>`;
}
