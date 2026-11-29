// Skat rules engine after the International Skat Order (ISkO), used by pages/skat.html.
// It has no DOM code: a hand is a plain state object that act(state, seat, action) moves on,
// and act throws on anything the rules forbid, so the page cannot get into an illegal state.
//
// Seats are 0–2 clockwise. At a table of three the dealer plays as rearhand;
// forehand sits to the dealer's left, then middlehand (ISkO 3.2.6).
// Cards are strings of suit and rank, such as "♣J" or "♥10".

const Skat = (() => {
  const SUITS = ["♣", "♠", "♥", "♦"]; // ranked high to low (ISkO 1.2.1)
  const RANKS = ["7", "8", "9", "10", "J", "Q", "K", "A"];
  const POINTS = { A: 11, "10": 10, K: 4, Q: 3, J: 2, "9": 0, "8": 0, "7": 0 };
  const BASE = { "♦": 9, "♥": 10, "♠": 11, "♣": 12, grand: 24 };
  // The page plays with German-suited cards: ♣ Acorns, ♠ Leaves, ♥ Hearts, ♦ Bells; J is the Unter, Q the Ober.
  const SUIT_NAMES = { "♣": "Acorns", "♠": "Leaves", "♥": "Hearts", "♦": "Bells" };
  // Rank order low to high within a suit: trump and suit games (jacks aside), and null games (ISkO 2.2).
  const ORDER = ["7", "8", "9", "Q", "K", "10", "A"];
  const NULL_ORDER = ["7", "8", "9", "10", "J", "Q", "K", "A"];

  // Every game value is a valid bid (ISkO 3.3.1–3.3.2): suit games reach 2 to 18 multipliers, grands 2 to 11.
  const BIDS = [...new Set([
    ...[9, 10, 11, 12].flatMap(base => Array.from({ length: 17 }, (_, i) => base * (i + 2))),
    ...Array.from({ length: 10 }, (_, i) => 24 * (i + 2)),
    23, 35, 46, 59,
  ])].sort((a, b) => a - b);

  const suitOf = card => card[0];
  const rankOf = card => card.slice(1);
  const points = card => POINTS[rankOf(card)];

  function deck() {
    return SUITS.flatMap(s => RANKS.map(r => s + r));
  }

  // Seeded PRNG so a deal number always gives the same cards.
  function mulberry32(seed) {
    return function () {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffled(seed) {
    const cards = deck();
    const rand = mulberry32(seed);
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }

  function isTrump(card, game) {
    if (game.type === "null") return false;
    return rankOf(card) === "J" || (game.type === "suit" && suitOf(card) === game.trump);
  }

  // The "suit" a card belongs to for following: all trumps count as one suit.
  function follows(card, game) {
    return isTrump(card, game) ? "trump" : suitOf(card);
  }

  // Strength within the card's own following suit.
  function strength(card, game) {
    if (game.type === "null") return NULL_ORDER.indexOf(rankOf(card));
    if (rankOf(card) === "J") return 100 - SUITS.indexOf(suitOf(card));
    return ORDER.indexOf(rankOf(card));
  }

  function legalCards(hand, trick, game) {
    if (trick.length === 0) return hand.slice();
    const led = follows(trick[0].card, game);
    const same = hand.filter(c => follows(c, game) === led);
    return same.length ? same : hand.slice();
  }

  // Index of the winning play in a trick of three, in play order (ISkO 4.3.2).
  function trickWinner(cards, game) {
    let best = 0;
    for (let i = 1; i < cards.length; i++) {
      const c = cards[i], b = cards[best];
      if (isTrump(c, game) && !isTrump(b, game)) best = i;
      else if (follows(c, game) === follows(b, game) && strength(c, game) > strength(b, game)) best = i;
    }
    return best;
  }

  // Trumps from the top: the four jacks, then the trump suit by rank.
  function trumpRanking(game) {
    const jacks = SUITS.map(s => s + "J");
    return game.type === "suit" ? [...jacks, ...["A", "10", "K", "Q", "9", "8", "7"].map(r => game.trump + r)] : jacks;
  }

  // "With" or "without" so many tops, counted over the declarer's ten cards and the skat (ISkO 2.3).
  function tops(cards, game) {
    const ranking = trumpRanking(game);
    const held = cards.includes(ranking[0]);
    let n = 0;
    while (n < ranking.length && cards.includes(ranking[n]) === held) n++;
    return { with: held, n };
  }

  function nullValue(game) {
    return game.hand ? (game.ouvert ? 59 : 35) : (game.ouvert ? 46 : 23);
  }

  // Scores a finished game (ISkO 2.5, 3.6). info: { game, bid, tops, declarerPoints, declarerTricks, defenderTricks, conceded }.
  // Returns the game value, whether it was won, the multipliers that made it, and the score-sheet entry.
  function evaluate({ game, bid, tops, declarerPoints, declarerTricks, defenderTricks, conceded }) {
    if (game.type === "null") {
      const value = nullValue(game);
      const won = !conceded && declarerTricks === 0 && value >= bid;
      return { value, won, overbid: value < bid, levels: [], score: won ? value : -2 * value };
    }
    const base = BASE[game.type === "grand" ? "grand" : game.trump];
    const announcedSchneider = game.schneider || game.schwarz || game.ouvert;
    const announcedSchwarz = game.schwarz || game.ouvert;
    // A conceded game counts at the basic level, without schneider or schwarz taken in play (ISkO 4.4.1).
    const schwarz = !conceded && (declarerTricks === 0 || defenderTricks === 0);
    const schneider = schwarz || (!conceded && (declarerPoints >= 90 || declarerPoints <= 30));
    const levels = [[`${tops.with ? "With" : "Without"} ${tops.n}`, tops.n], ["Game", 1]];
    if (game.hand) levels.push(["Hand", 1]);
    if (schneider || announcedSchneider) levels.push(["Schneider", 1]);
    if (announcedSchneider) levels.push(["Schneider announced", 1]);
    if (schwarz || announcedSchwarz) levels.push(["Schwarz", 1]);
    if (announcedSchwarz) levels.push(["Schwarz announced", 1]);
    if (game.ouvert) levels.push(["Ouvert", 1]);
    const multiplier = levels.reduce((sum, [, n]) => sum + n, 0);
    let value = base * multiplier;
    let won = !conceded && declarerPoints >= 61 &&
      (!announcedSchneider || declarerPoints >= 90) && (!announcedSchwarz || defenderTricks === 0);
    const overbid = value < bid;
    if (overbid) {
      // An overbid game is lost at the lowest multiple of the base value that covers the bid (ISkO 3.6.1).
      won = false;
      value = base * Math.ceil(bid / base);
    }
    return { value, won, overbid, base, multiplier, levels, score: won ? value : -2 * value };
  }

  function gameName(game) {
    let name = game.type === "grand" ? "Grand" : game.type === "null" ? "Null" : SUIT_NAMES[game.trump];
    if (game.hand) name += " Hand";
    if (game.ouvert) name += " Ouvert";
    else if (game.schwarz) name += ", Schwarz announced";
    else if (game.schneider) name += ", Schneider announced";
    return name;
  }

  // ---- A hand from the deal to the score ----

  function roles(dealer) {
    return { forehand: (dealer + 1) % 3, middlehand: (dealer + 2) % 3, rearhand: dealer };
  }

  // Deals 3 each, 2 to the skat, 4 each, 3 each, starting at forehand (ISkO 3.2.6).
  function newHand(dealer, seed) {
    const cards = shuffled(seed);
    const { forehand, middlehand, rearhand } = roles(dealer);
    const order = [forehand, middlehand, rearhand];
    const hands = [[], [], []];
    let k = 0;
    const give = (seat, n) => { hands[seat].push(...cards.slice(k, k + n)); k += n; };
    order.forEach(s => give(s, 3));
    const skat = cards.slice(k, k + 2); k += 2;
    order.forEach(s => give(s, 4));
    order.forEach(s => give(s, 3));
    return {
      dealer, seed, forehand, middlehand, rearhand, hands, skat,
      originalSkat: skat.slice(),
      phase: "bidding",
      bid: 0,
      // Middlehand bids to forehand first (ISkO 3.3.2); rearhand then bids to whoever is left.
      auction: { stage: 1, bidder: middlehand, listener: forehand, awaiting: "bid" },
      bidLog: [],
      actor: middlehand,
      declarer: null, game: null, pickedUp: false,
      trick: [], tricks: [], won: [[], [], []],
      result: null,
    };
  }

  function sortHand(hand, game) {
    const g = game || { type: "grand" };
    const group = c => isTrump(c, g) ? -1 : SUITS.indexOf(suitOf(c));
    return hand.slice().sort((a, b) => group(a) - group(b) || strength(b, g) - strength(a, g));
  }

  function act(state, seat, action) {
    if (state.phase === "done") throw new Error("The hand is over");
    if (seat !== state.actor) throw new Error("It is not this player's turn");
    const handlers = { bidding: bidAction, forehandDecides: forehandAction, pickup: pickupAction, discard: discardAction, declare: declareAction, play: playAction };
    handlers[state.phase](state, seat, action);
    return state;
  }

  function bidAction(state, seat, action) {
    const a = state.auction;
    state.bidLog.push({ seat, ...action });
    if (a.awaiting === "bid") {
      if (action.type === "bid") {
        if (!BIDS.includes(action.value) || action.value <= state.bid) throw invalid(state, "Bids must be a higher game value");
        state.bid = action.value;
        a.awaiting = "answer";
        state.actor = a.listener;
      } else if (action.type === "pass") {
        if (a.stage === 1) nextStage(state, a.listener);
        else if (state.bid === 0) {
          // Middlehand and rearhand passed without bidding: forehand may play or pass (ISkO 3.3.6–3.3.7).
          state.phase = "forehandDecides";
          state.actor = state.forehand;
        } else becomeDeclarer(state, a.listener);
      } else throw invalid(state, "Bid or pass");
    } else {
      if (action.type === "hold") {
        a.awaiting = "bid";
        state.actor = a.bidder;
      } else if (action.type === "pass") {
        if (a.stage === 1) nextStage(state, a.bidder);
        else becomeDeclarer(state, a.bidder);
      } else throw invalid(state, "Hold or pass");
    }
  }

  function invalid(state, message) {
    state.bidLog.pop();
    return new Error(message);
  }

  function nextStage(state, survivor) {
    state.auction = { stage: 2, bidder: state.rearhand, listener: survivor, awaiting: "bid" };
    state.actor = state.rearhand;
  }

  function forehandAction(state, seat, action) {
    if (action.type === "play") becomeDeclarer(state, seat);
    else if (action.type === "pass") {
      // All three passed: the cards are thrown in and the next player deals.
      state.phase = "done";
      state.actor = null;
      state.result = { passedIn: true };
    } else throw new Error("Play or pass");
  }

  function becomeDeclarer(state, seat) {
    state.declarer = seat;
    state.phase = "pickup";
    state.actor = seat;
  }

  function pickupAction(state, seat, action) {
    if (action.type === "pickup") {
      state.pickedUp = true;
      state.hands[seat].push(...state.skat);
      state.skat = [];
      state.phase = "discard";
    } else if (action.type === "hand") {
      state.phase = "declare";
    } else throw new Error("Pick up the skat or play hand");
  }

  function discardAction(state, seat, action) {
    const cards = action.cards || [];
    const hand = state.hands[seat];
    if (action.type !== "discard" || cards.length !== 2 || cards[0] === cards[1] || !cards.every(c => hand.includes(c))) {
      throw new Error("Put exactly two of your cards in the skat");
    }
    state.skat = cards.slice();
    state.hands[seat] = hand.filter(c => !cards.includes(c));
    state.phase = "declare";
  }

  function declareAction(state, seat, action) {
    if (action.type !== "declare") throw new Error("Declare a game");
    const g = action.game;
    const hand = !state.pickedUp;
    if (!["suit", "grand", "null"].includes(g.type) || (g.type === "suit" && !SUITS.includes(g.trump))) throw new Error("Unknown game");
    const game = {
      type: g.type, trump: g.type === "suit" ? g.trump : null, hand,
      ouvert: !!g.ouvert, schneider: !!(g.schneider || g.schwarz), schwarz: !!g.schwarz,
    };
    if (game.type === "null") {
      if (game.schneider) throw new Error("Null games have no schneider or schwarz");
      if (nullValue(game) < state.bid) throw new Error(`${gameName(game)} is worth ${nullValue(game)}, less than the bid of ${state.bid}`);
    } else {
      // Announcements and open suit or grand games are hand games only (ISkO 2.5.7–2.5.8, 3.5.5).
      if ((game.schneider || game.ouvert) && !hand) throw new Error("Schneider, schwarz and ouvert can only be announced in a hand game");
      if (game.ouvert) game.schneider = game.schwarz = true;
    }
    state.game = game;
    state.phase = "play";
    state.actor = state.forehand;
    state.declarerTops = tops([...state.hands[seat], ...(hand ? state.originalSkat : state.skat)], game);
  }

  function playAction(state, seat, action) {
    if (action.type === "concede") {
      // The declarer may give up while holding at least nine cards (ISkO 4.4.1).
      if (seat !== state.declarer || state.hands[seat].length < 9) throw new Error("Only the declarer may concede, with at least nine cards in hand");
      finish(state, true);
      return;
    }
    if (action.type !== "play") throw new Error("Play a card");
    const hand = state.hands[seat];
    if (!legalCards(hand, state.trick, state.game).includes(action.card)) throw new Error(`${action.card} cannot be played now`);
    state.hands[seat] = hand.filter(c => c !== action.card);
    state.trick.push({ seat, card: action.card });
    if (state.trick.length < 3) {
      state.actor = (seat + 1) % 3;
      return;
    }
    const winner = state.trick[trickWinner(state.trick.map(t => t.card), state.game)].seat;
    state.tricks.push({ plays: state.trick, winner });
    state.won[winner].push(...state.trick.map(t => t.card));
    state.trick = [];
    state.actor = winner;
    // A null game is lost with the declarer's first trick; there is nothing left to play for.
    if ((state.game.type === "null" && winner === state.declarer) || state.tricks.length === 10) finish(state, false);
  }

  function finish(state, conceded) {
    const d = state.declarer;
    const declarerTricks = state.tricks.filter(t => t.winner === d).length;
    const declarerPoints = [...state.won[d], ...state.skat].reduce((s, c) => s + points(c), 0);
    state.phase = "done";
    state.actor = null;
    state.result = {
      passedIn: false, conceded, declarerPoints, declarerTricks,
      defenderTricks: state.tricks.length - declarerTricks,
      ...evaluate({
        game: state.game, bid: state.bid, tops: state.declarerTops, declarerPoints, declarerTricks,
        defenderTricks: state.tricks.length - declarerTricks, conceded,
      }),
    };
  }

  // ---- Score sheet ----

  // Totals of a list after the extended Seeger-Fabian system at a table of three (ISkO, Skat Tournament Order 6.3):
  // game points, plus 50 for every won and minus 50 for every lost game, plus 40 for every game another player lost.
  // entries: [{ declarer, score }] where score is the signed score-sheet value; passed-in deals have no declarer.
  function totals(entries) {
    return [0, 1, 2].map(seat => {
      const own = entries.filter(e => e.declarer === seat);
      const gamePoints = own.reduce((s, e) => s + e.score, 0);
      const won = own.filter(e => e.score > 0).length;
      const lost = own.length - won;
      const othersLost = entries.filter(e => e.declarer != null && e.declarer !== seat && e.score < 0).length;
      return { gamePoints, won, lost, othersLost, total: gamePoints + (won - lost) * 50 + othersLost * 40 };
    });
  }

  return {
    SUITS, RANKS, BIDS, BASE, SUIT_NAMES,
    suitOf, rankOf, points, deck, shuffled, isTrump, legalCards, trickWinner, tops, nullValue,
    evaluate, gameName, roles, newHand, sortHand, act, totals,
  };
})();
