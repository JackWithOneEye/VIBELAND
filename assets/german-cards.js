// German-suited Skat cards in the Altenburg woodcut style (cream paper, ink lines, earthy colours),
// after the town where Skat was invented. Used by pages/skat.html.
// germanCardHTML(card) returns an SVG face for a card such as "♣J" or "♥10":
// ♣ is Eichel (acorns), ♠ Grün (leaves), ♥ Herz (hearts), ♦ Schellen (bells); J is the Unter, Q the Ober.
// The card back is CSS (.card.face-down in the page).

const GERMAN_RANKS = { "7": "7", "8": "8", "9": "9", "10": "10", J: "U", Q: "O", K: "K", A: "A" };
const GERMAN_SUIT_NAMES = { "♣": "Eichel", "♠": "Grün", "♥": "Herz", "♦": "Schellen" };

const GERMAN_INK = "#2b1d0e";
const GERMAN_PAPER = "#f4e8c8";
const GERMAN_SKIN = "#f1cfa5";
const GERMAN_HAIR = "#7a4a1f";
const GERMAN_GOLD = "#d9a521";
const GERMAN_WHITE = "#fffaf0";
const GERMAN_SUIT_COLORS = {
  "♣": { main: "#c98b2b", dark: "#6b4219", robe: "#9c6a2a", trim: "#3f6b2a" },
  "♠": { main: "#3f8a2c", dark: "#24541a", robe: "#3f7a2c", trim: "#b8862a" },
  "♥": { main: "#c4161c", dark: "#7c0c10", robe: "#b3261e", trim: "#284f8f" },
  "♦": { main: "#e3ad1f", dark: "#a3271c", robe: "#d08a1a", trim: "#7c0c10" },
};

// Layout grid of the 66×90 face, in card units. The corner indexes sit in gutters left and right of the body,
// and everything in the body is laid out symmetrically about the card's centre (33, 45), so the margins
// on opposite sides are equal on every card.
const GERMAN_BODY = { x: 15, y: 6, w: 36, h: 78 };
const GERMAN_PIP = 10; // pip size on number cards
// Pip centres: rows 20 units apart from y 15 to 75; two columns at 22/44, three at 21/33/45.
const GERMAN_PIPS = {
  "7": [[22, 15], [44, 15], [21, 45], [33, 45], [45, 45], [22, 75], [44, 75]],
  "8": [[22, 15], [44, 15], [22, 35], [44, 35], [22, 55], [44, 55], [22, 75], [44, 75]],
  "9": [[21, 15], [33, 15], [45, 15], [21, 45], [33, 45], [45, 45], [21, 75], [33, 75], [45, 75]],
  "10": [[21, 15], [33, 15], [45, 15], [22, 35], [44, 35], [22, 55], [44, 55], [21, 75], [33, 75], [45, 75]],
};

// The four German suit signs, each drawn in a 100×100 box.
function germanPip(suit) {
  const c = GERMAN_SUIT_COLORS[suit];
  const fill = color => `fill="${color}" stroke="${GERMAN_INK}" stroke-width="3" stroke-linejoin="round"`;
  if (suit === "♣") {
    // Eichel: an acorn with a scaly cap on a short stem
    return `<rect x="45" y="3" width="10" height="17" rx="3" ${fill(c.dark)}/>
      <path d="M24 50Q22 80 50 97Q78 80 76 50Z" ${fill(c.main)}/>
      <path d="M14 52Q14 22 50 18Q86 22 86 52Q50 60 14 52Z" ${fill(c.dark)}/>
      <path d="M26 30L36 50M42 22L50 52M58 22L64 50M74 30L80 46M22 42L74 32" stroke="${GERMAN_INK}" stroke-width="2.5" opacity="0.6"/>`;
  }
  if (suit === "♠") {
    // Grün: a lime leaf with its stalk and veins
    return `<path d="M50 97V82" stroke="${GERMAN_INK}" stroke-width="6" stroke-linecap="round"/>
      <path d="M50 84C18 76 4 44 50 3C96 44 82 76 50 84Z" ${fill(c.main)}/>
      <path d="M50 80V12M50 62L30 46M50 62L70 46M50 44L34 30M50 44L66 30" stroke="${c.dark}" stroke-width="3" fill="none"/>`;
  }
  if (suit === "♥") {
    return `<path d="M50 95C20 69 4 53 4 32C4 16 16 4 29 4C39 4 46 10 50 19C54 10 61 4 71 4C84 4 96 16 96 32C96 53 80 69 50 95Z" ${fill(c.main)}/>`;
  }
  // Schellen: a round sleigh bell with a red band, a slit and a loop
  return `<circle cx="50" cy="12" r="8" fill="none" stroke="${GERMAN_INK}" stroke-width="5"/>
    <circle cx="50" cy="58" r="37" ${fill(c.main)}/>
    <path d="M14 50Q50 64 86 50L85 60Q50 74 15 60Z" ${fill(c.dark)}/>
    <path d="M30 80Q50 88 70 80" fill="none" stroke="${GERMAN_INK}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="50" cy="84" r="4" fill="${GERMAN_INK}"/>`;
}

// A suit sign centred at (x, y), size units wide.
function germanPipAt(suit, x, y, size) {
  return `<svg class="pip" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 100 100" overflow="visible"><g>${germanPip(suit)}</g></svg>`;
}

// Small inline suit sign for text, such as the game buttons, the result dialog and the rules.
function germanSuitSVG(suit, px = 14) {
  return `<svg class="suit-sign" width="${px}" height="${px}" viewBox="-4 -4 108 108" style="vertical-align:-2px">${germanPip(suit)}</svg>`;
}

function germanCardHTML(card) {
  const suit = card[0];
  const rank = card.slice(1);
  const label = GERMAN_RANKS[rank];
  // Corner index: rank over a small suit sign, centred at x 9.3 in the gutter between the inner border (3.6)
  // and the body (15); "10" is squeezed to the width of the widest letter.
  const fit = label === "10" ? ` textLength="7" lengthAdjust="spacingAndGlyphs"` : "";
  const index = `<g class="face-index"><text x="9.3" y="12.6" font-family="Georgia, 'Times New Roman', serif" font-weight="bold" font-size="8.4"
      text-anchor="middle" fill="${GERMAN_INK}"${fit}>${label}</text>${germanPipAt(suit, 9.3, 18, 5.6)}</g>`;
  let body;
  if (GERMAN_PIPS[rank]) body = GERMAN_PIPS[rank].map(([x, y]) => germanPipAt(suit, x, y, GERMAN_PIP)).join("");
  else if (rank === "A") body = germanDaus(suit);
  else body = germanCourt(rank, suit);
  return `<svg class="german-card" viewBox="0 0 66 90" width="100%" height="100%" preserveAspectRatio="none" style="display:block">
    <rect width="66" height="90" fill="${GERMAN_PAPER}"/>
    <rect x="2" y="2" width="62" height="86" rx="3" fill="none" stroke="#5a3d1c" stroke-width="0.8"/>
    <rect x="3.6" y="3.6" width="58.8" height="82.8" rx="2" fill="none" stroke="#5a3d1c" stroke-width="0.3"/>
    <g class="face-body">${body}</g>${index}<g transform="rotate(180 33 45)">${index}</g></svg>`;
}

// The Daus: a large suit sign over a ribbon with its name, the pair centred on the card (sign 19.8–49.8, ribbon to 70.2).
function germanDaus(suit) {
  return `${germanPipAt(suit, 33, 34.8, 30)}
    <path class="ribbon" d="M16 57.8Q33 61.8 50 57.8L48.5 67.8Q33 70.8 17.5 67.8Z" fill="${GERMAN_PAPER}" stroke="${GERMAN_INK}" stroke-width="0.5"/>
    <text class="ribbon-text" x="33" y="65.1" font-family="Georgia, serif" font-size="3.8" text-anchor="middle" fill="${GERMAN_INK}">${GERMAN_SUIT_NAMES[suit]}-Daus</text>`;
}

// Unter, Ober and König: a double-headed figure in a frame filling the body. The Ober holds his suit sign
// up by his hat, the Unter holds it low at his belt, as on real German cards; the König wears a crown and a beard.
// Turning the half figure 180° about the centre of its 40×88 box makes the whole drawing point-symmetric,
// so it sits centred in the frame with equal margins.
function germanCourt(rank, suit) {
  const c = GERMAN_SUIT_COLORS[suit];
  const line = `stroke="${GERMAN_INK}" stroke-width="0.6" stroke-linejoin="round" stroke-linecap="round"`;
  const head = `<rect x="18" y="20" width="4" height="5" fill="${GERMAN_SKIN}"/>
    <ellipse cx="20" cy="16" rx="5" ry="5.8" fill="${GERMAN_SKIN}" ${line}/>
    <circle cx="18.2" cy="15.6" r="0.6" fill="${GERMAN_INK}"/><circle cx="21.8" cy="15.6" r="0.6" fill="${GERMAN_INK}"/>
    <path d="M18.6 19.2Q20 20.2 21.4 19.2" fill="none" ${line}/>`;
  const robe = `<path d="M4 44L6 32Q8 26 15 25L25 25Q32 26 34 32L36 44Z" fill="${c.robe}" ${line}/>
    <path d="M15 25L20 33L25 25" fill="${c.trim}" ${line}/>
    <path d="M7 39H33" stroke="${c.trim}" stroke-width="1.6"/>`;
  let hat, extra, pip;
  if (rank === "J") {
    // Unter: soft cap with a short feather, sign held at the belt, a halberd over the shoulder
    hat = `<path d="M14 12Q14 5 21 5Q28 6 27 12Z" fill="${c.trim}" ${line}/><path d="M26 7Q31 2 34 3Q31 5 27 9" fill="${GERMAN_WHITE}" ${line}/>`;
    extra = `<path d="M8 6V40" ${line} stroke-width="1.1"/><path d="M5 9L8 3L11 9L8 12Z" fill="${GERMAN_GOLD}" ${line}/>
      <circle cx="9" cy="33" r="2" fill="${GERMAN_SKIN}" ${line}/>`;
    pip = germanPipAt(suit, 27, 36, 11);
  } else if (rank === "Q") {
    // Ober: broad hat with a plume, arm raised, sign held high
    hat = `<ellipse cx="20" cy="10.5" rx="9.5" ry="2.2" fill="${c.trim}" ${line}/><path d="M15 10Q15 4 20 4Q25 4 25 10Z" fill="${c.trim}" ${line}/>
      <path d="M24 5Q29 1 33 2Q29 3 26 8" fill="${GERMAN_WHITE}" ${line}/>`;
    extra = `<path d="M30 28L32 17" ${line} stroke-width="1.4"/><circle cx="32" cy="17" r="1.8" fill="${GERMAN_SKIN}" ${line}/>`;
    pip = germanPipAt(suit, 31, 9, 10);
  } else {
    // König: crown, beard and the sign before his chest
    hat = `<path d="M14 11L13.5 4L16.5 7.5L20 2.5L23.5 7.5L26.5 4L26 11Z" fill="${GERMAN_GOLD}" ${line}/>
      <path d="M15 18Q15.5 26 20 27.5Q24.5 26 25 18Q22.5 21 20 21Q17.5 21 15 18Z" fill="${GERMAN_HAIR}" ${line}/>`;
    extra = `<path d="M30 30L33 6" ${line} stroke-width="1.1"/><circle cx="33" cy="5" r="1.6" fill="${GERMAN_GOLD}" ${line}/>`;
    pip = germanPipAt(suit, 20, 35, 10);
  }
  const half = `${robe}${extra}${head}${hat}${pip}`;
  const { x, y, w, h } = GERMAN_BODY;
  return `<rect class="frame" x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${GERMAN_WHITE}" stroke="${GERMAN_INK}" stroke-width="0.6"/>
    <svg x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" viewBox="0 0 40 88" preserveAspectRatio="xMidYMid meet" overflow="hidden">
      <g class="figure"><g>${half}</g><g transform="rotate(180 20 44)">${half}</g></g>
      <path d="M1 44H39" stroke="${GERMAN_INK}" stroke-width="0.5" opacity="0.7"/></svg>`;
}
