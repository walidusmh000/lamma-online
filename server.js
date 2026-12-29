const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');
const {
  BARA_WORDS,
  SPY_LOCATIONS,
  ARABIC_LETTERS,
  INSAN_CATS,
  TABOO_CARDS,
  TRIVIA,
  WYR_LIST,
  MOST_LIKELY
} = require('./data/content');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 30000,
  pingInterval: 15000
});

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 10;
const AVATAR_COLORS = ['#FF6B4A', '#2557D6', '#14A06B', '#7B4CE2', '#0E9AA7', '#E63946', '#D97706', '#DB2777', '#0891B2', '#4F46E5'];

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

/* =====================================================================
   HELPERS
   ===================================================================== */
const rooms = new Map();

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function genCode() {
  for (let i = 0; i < 100; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(10000 + Math.random() * 89999));
}

function sanitizeName(name) {
  return String(name || '').trim().slice(0, 18);
}

function clearRoomTimers(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
  if (room.interval) {
    clearInterval(room.interval);
    room.interval = null;
  }
}

function publicPlayers(room) {
  return room.players.map(p => ({
    id: p.id,
    name: p.name,
    color: p.color,
    score: p.score,
    team: p.team,
    connected: p.connected,
    isHost: p.id === room.hostId
  }));
}

function buildPublicState(room, forPlayerId) {
  const base = {
    code: room.code,
    hostId: room.hostId,
    youId: forPlayerId,
    players: publicPlayers(room),
    view: room.view, // 'lobby' | 'game'
    gameId: room.gameId,
    maxPlayers: MAX_PLAYERS
  };

  if (!room.game) return base;
  const g = room.game;

  if (room.gameId === 'bara') {
    const isImpostor = forPlayerId === g.impostorId;
    base.game = {
      phase: g.phase, // 'reveal' | 'questions' | 'vote' | 'guess' | 'result'
      cat: g.cat,
      role: isImpostor ? 'impostor' : 'insider',
      word: (isImpostor && g.phase !== 'result') ? null : g.secretWord,
      readyIds: Array.from(g.readyIds),
      askerPair: g.askerPair,
      votedIds: Object.keys(g.votes),
      impostorId: (g.phase === 'guess' || g.phase === 'result') ? g.impostorId : null,
      guessOptions: (g.phase === 'guess' && isImpostor) ? g.guessOptions : (g.phase === 'result' ? g.guessOptions : null),
      guessCorrect: g.guessCorrect,
      impostorGuess: g.impostorGuess,
      voteCounts: g.phase === 'result' || g.phase === 'guess' ? g.voteCounts : null,
      correctVoters: g.phase === 'result' || g.phase === 'guess' ? g.correctVoters : null
    };
  } else if (room.gameId === 'spy') {
    const isSpy = forPlayerId === g.spyId;
    base.game = {
      phase: g.phase, // 'reveal' | 'play' | 'vote' | 'guess' | 'result'
      readyIds: Array.from(g.readyIds),
      isSpy,
      location: (isSpy && g.phase !== 'result') ? null : g.locationName,
      myRole: isSpy ? null : g.rolesMap[forPlayerId],
      starterName: g.starterName,
      endsAt: g.endsAt,
      votedIds: Object.keys(g.votes),
      spyId: g.phase === 'result' ? g.spyId : null,
      allLocations: g.allLocations,
      spyGuess: g.spyGuess,
      spyWon: g.spyWon,
      outcomeText: g.outcomeText,
      voteCounts: g.phase === 'result' ? g.voteCounts : null
    };
  } else if (room.gameId === 'trivia') {
    const q = g.questions[g.qIdx] || null;
    base.game = {
      phase: g.phase, // 'question' | 'reveal' | 'final'
      qIdx: g.qIdx,
      totalQ: g.questions.length,
      question: q ? { q: q.q, opts: q.opts, cat: q.cat } : null,
      correctIdx: (g.phase === 'reveal' && q) ? q.a : null,
      endsAt: g.endsAt,
      answeredIds: Object.keys(g.answers),
      myAnswer: g.answers[forPlayerId] ? g.answers[forPlayerId].choice : null,
      roundResults: g.phase === 'reveal' ? g.roundResults : null,
      sessionScores: g.sessionScores
    };
  } else if (room.gameId === 'taboo') {
    const isGiver = forPlayerId === g.giverId;
    const isOpp = (() => {
      const me = room.players.find(p => p.id === forPlayerId);
      const giver = room.players.find(p => p.id === g.giverId);
      return me && giver && me.team !== giver.team;
    })();
    base.game = {
      phase: g.phase, // 'ready' | 'playing' | 'final'
      scores: g.scores,
      activeTeam: g.activeTeam,
      roundNum: g.roundNum,
      roundsTotal: g.roundsTotal,
      giverId: g.giverId,
      endsAt: g.endsAt,
      card: (g.phase === 'playing' && (isGiver || isOpp)) ? g.currentCard : null,
      isGiver,
      isOpp,
      turnDelta: g.turnDelta
    };
  } else if (room.gameId === 'insan') {
    base.game = {
      phase: g.phase, // 'writing' | 'review' | 'done'
      letter: g.letter,
      cats: INSAN_CATS,
      usedCount: room.insanUsedLetters.length,
      stopperName: g.stopperName,
      endsAt: g.endsAt,
      submittedIds: Object.keys(g.submissions),
      mySubmission: g.submissions[forPlayerId] || null,
      allSubmissions: (g.phase === 'review' || g.phase === 'done') ? g.submissions : null,
      roundPts: g.roundPts,
      awarded: g.awarded
    };
  } else if (room.gameId === 'wyr') {
    base.game = {
      mode: g.mode, // 'wyr' | 'most'
      pair: g.mode === 'wyr' ? g.pair : null,
      question: g.mode === 'most' ? g.question : null,
      votes: g.votes, // { playerId: choice }
      myVote: g.votes[forPlayerId] ?? null
    };
  }

  return base;
}

function broadcastRoom(room) {
  room.lastActive = Date.now();
  room.players.forEach(p => {
    if (p.connected && p.socketId) {
      io.to(p.socketId).emit('room:state', buildPublicState(room, p.id));
    }
  });
}

function assignBalancedTeam(room) {
  const t0 = room.players.filter(p => p.team === 0).length;
  const t1 = room.players.filter(p => p.team === 1).length;
  return t0 <= t1 ? 0 : 1;
}

function startBara(room, cat) {
  clearRoomTimers(room);
  const categories = Object.keys(BARA_WORDS);
  const chosenCat = categories.includes(cat) ? cat : pick(categories);
  const words = BARA_WORDS[chosenCat];
  const secretWord = pick(words);
  const impostor = pick(room.players);
  const others = shuffle(words.filter(w => w !== secretWord)).slice(0, 7);
  const order = shuffle(room.players);

  room.view = 'game';
  room.gameId = 'bara';
  room.game = {
    phase: 'reveal',
    cat: chosenCat,
    secretWord,
    impostorId: impostor.id,
    readyIds: new Set(),
    order: order.map(p => p.id),
    qIdx: 0,
    askerPair: { asker: order[0].name, target: order[1 % order.length].name },
    votes: {},
    voteCounts: {},
    correctVoters: [],
    guessOptions: shuffle([secretWord, ...others]),
    guessCorrect: null,
    impostorGuess: null
  };
  broadcastRoom(room);
}

function startSpy(room, minutes = 5) {
  clearRoomTimers(room);
  const loc = pick(SPY_LOCATIONS);
  const spy = pick(room.players);
  const rolesPool = shuffle(loc.roles);
  const rolesMap = {};
  room.players.forEach((p, idx) => {
    rolesMap[p.id] = rolesPool[idx % rolesPool.length];
  });
  const starter = pick(room.players);
  room.view = 'game';
  room.gameId = 'spy';
  room.game = {
    phase: 'reveal',
    readyIds: new Set(),
    spyId: spy.id,
    locationName: loc.name,
    rolesMap,
    minutes: [3, 5, 7].includes(Number(minutes)) ? Number(minutes) : 5,
    starterName: starter.name,
    endsAt: null,
    votes: {},
    voteCounts: {},
    allLocations: SPY_LOCATIONS.map(l => l.name),
    spyGuess: null,
    spyWon: false,
    outcomeText: ''
  };
  broadcastRoom(room);
}

function startTrivia(room, count = 8) {
  clearRoomTimers(room);
  const n = Math.max(5, Math.min(15, Number(count) || 8));
  const sessionScores = {};
  room.players.forEach(p => { sessionScores[p.id] = 0; });
  room.view = 'game';
  room.gameId = 'trivia';
  room.game = {
    phase: 'question',
    questions: shuffle(TRIVIA).slice(0, n),
    qIdx: 0,
    endsAt: Date.now() + 20000,
    answers: {},
    roundResults: [],
    sessionScores
  };
  broadcastRoom(room);
  scheduleTriviaReveal(room);
}

function scheduleTriviaReveal(room) {
  clearRoomTimers(room);
  const g = room.game;
  if (!g || room.gameId !== 'trivia' || g.phase !== 'question') return;
  const delay = Math.max(200, g.endsAt - Date.now());
  room.timer = setTimeout(() => finalizeTriviaQuestion(room), delay);
}

function finalizeTriviaQuestion(room) {
  const g = room.game;
  if (!g || room.gameId !== 'trivia' || g.phase !== 'question') return;
  clearRoomTimers(room);
  const q = g.questions[g.qIdx];
  const results = [];
  room.players.forEach(p => {
    const ans = g.answers[p.id];
    const ok = ans && ans.choice === q.a;
    let gain = 0;
    if (ok) {
      const remSec = Math.max(0, (g.endsAt - ans.at) / 1000);
      gain = 10 + Math.round(remSec / 2); // 10..20 pts based on speed
      p.score += gain;
      g.sessionScores[p.id] = (g.sessionScores[p.id] || 0) + gain;
    }
    results.push({ id: p.id, name: p.name, ok, gain, choice: ans ? ans.choice : -1 });
  });
  results.sort((a, b) => b.gain - a.gain);
  g.roundResults = results;
  g.phase = 'reveal';
  g.endsAt = null;
  broadcastRoom(room);
}

function startTaboo(room) {
  clearRoomTimers(room);
  // Auto-balance if one team is empty
  if (room.players.length >= 2) {
    const has0 = room.players.some(p => p.team === 0);
    const has1 = room.players.some(p => p.team === 1);
    if (!has0 || !has1) {
      room.players.forEach((p, idx) => { p.team = idx % 2; });
    }
  }
  const deck = shuffle(TABOO_CARDS);
  const firstGiver = room.players.find(p => p.team === 0) || room.players[0];
  room.view = 'game';
  room.gameId = 'taboo';
  room.game = {
    phase: 'ready',
    scores: [0, 0],
    activeTeam: 0,
    roundNum: 1,
    roundsTotal: 3,
    teamIdx: [0, 0],
    giverId: firstGiver.id,
    deck,
    dIdx: 0,
    currentCard: deck[0],
    endsAt: null,
    turnDelta: 0
  };
  broadcastRoom(room);
}

function pickNextTabooGiver(room, team) {
  const members = room.players.filter(p => p.team === team);
  if (!members.length) return room.players[0];
  const g = room.game;
  const idx = g.teamIdx[team] % members.length;
  g.teamIdx[team] = idx + 1;
  return members[idx];
}

function endTabooTurn(room) {
  const g = room.game;
  if (!g || room.gameId !== 'taboo') return;
  clearRoomTimers(room);
  g.endsAt = null;
  if (g.activeTeam === 0) {
    g.activeTeam = 1;
    g.giverId = pickNextTabooGiver(room, 1).id;
    g.phase = 'ready';
  } else {
    g.activeTeam = 0;
    g.roundNum += 1;
    if (g.roundNum > g.roundsTotal) {
      g.phase = 'final';
      if (g.scores[0] > g.scores[1]) {
        room.players.filter(p => p.team === 0).forEach(p => { p.score += 15; });
      } else if (g.scores[1] > g.scores[0]) {
        room.players.filter(p => p.team === 1).forEach(p => { p.score += 15; });
      }
    } else {
      g.giverId = pickNextTabooGiver(room, 0).id;
      g.phase = 'ready';
    }
  }
  broadcastRoom(room);
}

function startInsan(room) {
  clearRoomTimers(room);
  let avail = ARABIC_LETTERS.filter(l => !room.insanUsedLetters.includes(l));
  if (!avail.length) {
    room.insanUsedLetters = [];
    avail = ARABIC_LETTERS.slice();
  }
  const letter = pick(avail);
  room.insanUsedLetters.push(letter);
  const roundPts = {};
  room.players.forEach(p => { roundPts[p.id] = 0; });

  room.view = 'game';
  room.gameId = 'insan';
  room.game = {
    phase: 'writing',
    letter,
    stopperName: null,
    endsAt: Date.now() + 90000,
    submissions: {},
    roundPts,
    awarded: false
  };
  broadcastRoom(room);

  room.timer = setTimeout(() => {
    if (room.game && room.gameId === 'insan' && room.game.phase === 'writing') {
      finishInsanWriting(room, 'الوقت انتهى!');
    }
  }, 90000);
}

function autoScoreInsan(room) {
  const g = room.game;
  const norm = s => String(s || '').trim().replace(/\s+/g, ' ').replace(/^[أإآ]/, 'ا');
  INSAN_CATS.forEach((_, ci) => {
    const counts = {};
    room.players.forEach(p => {
      const sub = g.submissions[p.id];
      const val = sub ? norm(sub[ci]) : '';
      if (val) counts[val] = (counts[val] || 0) + 1;
    });
    room.players.forEach(p => {
      const sub = g.submissions[p.id];
      const val = sub ? norm(sub[ci]) : '';
      if (!val) return;
      g.roundPts[p.id] += counts[val] > 1 ? 5 : 10;
    });
  });
}

function finishInsanWriting(room, stopperName) {
  const g = room.game;
  if (!g || room.gameId !== 'insan' || g.phase !== 'writing') return;
  clearRoomTimers(room);
  g.phase = 'review';
  g.stopperName = stopperName;
  g.endsAt = null;
  autoScoreInsan(room);
  broadcastRoom(room);
}

function startWyr(room, mode = 'wyr') {
  clearRoomTimers(room);
  const chosenMode = mode === 'most' ? 'most' : 'wyr';
  room.view = 'game';
  room.gameId = 'wyr';
  room.game = {
    mode: chosenMode,
    pair: chosenMode === 'wyr' ? pick(WYR_LIST) : null,
    question: chosenMode === 'most' ? pick(MOST_LIKELY) : null,
    votes: {}
  };
  broadcastRoom(room);
}

/* =====================================================================
   SOCKET.IO EVENTS
   ===================================================================== */
io.on('connection', socket => {
  let boundRoom = null;
  let boundPlayer = null;

  function requireHost() {
    return boundRoom && boundPlayer && boundRoom.hostId === boundPlayer.id;
  }

  socket.on('room:create', ({ name, token }, cb) => {
    const clean = sanitizeName(name);
    if (!clean) return cb?.({ ok: false, error: 'اكتب اسمك أولاً!' });
    const code = genCode();
    const pid = token && typeof token === 'string' && token.length >= 6 ? token : crypto.randomUUID();
    const player = {
      id: pid,
      socketId: socket.id,
      name: clean,
      color: AVATAR_COLORS[0],
      score: 0,
      team: 0,
      connected: true
    };
    const room = {
      code,
      hostId: pid,
      players: [player],
      view: 'lobby',
      gameId: null,
      game: null,
      timer: null,
      interval: null,
      insanUsedLetters: [],
      lastActive: Date.now()
    };
    rooms.set(code, room);
    boundRoom = room;
    boundPlayer = player;
    socket.join(code);
    cb?.({ ok: true, code, playerId: pid });
    broadcastRoom(room);
  });

  socket.on('room:join', ({ code, name, token }, cb) => {
    const cleanCode = String(code || '').trim();
    const room = rooms.get(cleanCode);
    if (!room) return cb?.({ ok: false, error: 'ما لقينا غرفة بهذا الكود! تأكد من الرقم.' });

    const pid = token && typeof token === 'string' && token.length >= 6 ? token : crypto.randomUUID();
    const existing = room.players.find(p => p.id === pid);

    if (existing) {
      // Seamless reconnect!
      existing.socketId = socket.id;
      existing.connected = true;
      const clean = sanitizeName(name);
      if (clean) existing.name = clean;
      boundRoom = room;
      boundPlayer = existing;
      socket.join(cleanCode);
      cb?.({ ok: true, code: cleanCode, playerId: existing.id, reconnected: true });
      broadcastRoom(room);
      return;
    }

    const clean = sanitizeName(name);
    if (!clean) return cb?.({ ok: false, error: 'اكتب اسمك أولاً!' });
    if (room.players.length >= MAX_PLAYERS) return cb?.({ ok: false, error: 'الغرفة ممتلئة (الحد الأقصى 10 لاعبين).' });

    const player = {
      id: pid,
      socketId: socket.id,
      name: clean,
      color: AVATAR_COLORS[room.players.length % AVATAR_COLORS.length],
      score: 0,
      team: assignBalancedTeam(room),
      connected: true
    };
    room.players.push(player);
    boundRoom = room;
    boundPlayer = player;
    socket.join(cleanCode);
    cb?.({ ok: true, code: cleanCode, playerId: pid });
    io.to(cleanCode).emit('room:toast', `${player.name} انضم للغرفة! 👋`);
    broadcastRoom(room);
  });

  socket.on('room:react', emoji => {
    if (!boundRoom || !boundPlayer) return;
    const allowed = ['😂', '🔥', '👏', '🤔', '😱', '🎉'];
    if (!allowed.includes(emoji)) return;
    io.to(boundRoom.code).emit('room:reaction', { name: boundPlayer.name, emoji });
  });

  socket.on('team:toggle', targetId => {
    if (!boundRoom || !boundPlayer) return;
    const target = boundRoom.players.find(p => p.id === (targetId || boundPlayer.id));
    if (!target) return;
    if (target.id !== boundPlayer.id && !requireHost()) return;
    target.team = target.team === 0 ? 1 : 0;
    broadcastRoom(boundRoom);
  });

  socket.on('scores:reset', () => {
    if (!requireHost()) return;
    boundRoom.players.forEach(p => { p.score = 0; });
    io.to(boundRoom.code).emit('room:toast', 'تم تصفير نقاط السهرة');
    broadcastRoom(boundRoom);
  });

  socket.on('game:lobby', () => {
    if (!requireHost()) return;
    clearRoomTimers(boundRoom);
    boundRoom.view = 'lobby';
    boundRoom.gameId = null;
    boundRoom.game = null;
    broadcastRoom(boundRoom);
  });

  socket.on('game:start', ({ gameId, options }, cb) => {
    if (!requireHost()) return cb?.({ ok: false, error: 'فقط صاحب الغرفة يبدأ اللعبة.' });
    const count = boundRoom.players.length;
    if (gameId === 'bara') {
      if (count < 3) return cb?.({ ok: false, error: 'تحتاجون 3 لاعبين على الأقل لبرا السالفة.' });
      startBara(boundRoom, options?.cat);
    } else if (gameId === 'spy') {
      if (count < 3) return cb?.({ ok: false, error: 'تحتاجون 3 لاعبين على الأقل لجاسوس في المكان.' });
      startSpy(boundRoom, options?.minutes);
    } else if (gameId === 'trivia') {
      startTrivia(boundRoom, options?.count);
    } else if (gameId === 'taboo') {
      if (count < 2) return cb?.({ ok: false, error: 'تحتاجون لاعبين على الأقل لممنوع تقولها.' });
      startTaboo(boundRoom);
    } else if (gameId === 'insan') {
      if (count < 2) return cb?.({ ok: false, error: 'تحتاجون لاعبين على الأقل لإنسان حيوان نبات.' });
      startInsan(boundRoom);
    } else if (gameId === 'wyr') {
      startWyr(boundRoom, options?.mode);
    } else {
      return cb?.({ ok: false, error: 'لعبة غير معروفة.' });
    }
    cb?.({ ok: true });
  });

  /* ---- BARA EVENTS ---- */
  socket.on('bara:ready', () => {
    if (!boundRoom || boundRoom.gameId !== 'bara') return;
    const g = boundRoom.game;
    g.readyIds.add(boundPlayer.id);
    if (g.readyIds.size >= boundRoom.players.filter(p => p.connected).length) {
      g.phase = 'questions';
    }
    broadcastRoom(boundRoom);
  });

  socket.on('bara:nextQ', () => {
    if (!boundRoom || boundRoom.gameId !== 'bara') return;
    const g = boundRoom.game;
    g.qIdx = (g.qIdx + 1) % g.order.length;
    const asker = boundRoom.players.find(p => p.id === g.order[g.qIdx]);
    const target = boundRoom.players.find(p => p.id === g.order[(g.qIdx + 1) % g.order.length]);
    if (asker && target) g.askerPair = { asker: asker.name, target: target.name };
    broadcastRoom(boundRoom);
  });

  socket.on('bara:openVote', () => {
    if (!requireHost() || boundRoom.gameId !== 'bara') return;
    boundRoom.game.phase = 'vote';
    boundRoom.game.votes = {};
    broadcastRoom(boundRoom);
  });

  socket.on('bara:vote', targetId => {
    if (!boundRoom || boundRoom.gameId !== 'bara') return;
    const g = boundRoom.game;
    if (g.phase !== 'vote' || targetId === boundPlayer.id) return;
    g.votes[boundPlayer.id] = targetId;
    const need = boundRoom.players.filter(p => p.connected).length;
    if (Object.keys(g.votes).length >= need) {
      const counts = {};
      const correctVoters = [];
      Object.entries(g.votes).forEach(([vid, tid]) => {
        counts[tid] = (counts[tid] || 0) + 1;
        if (tid === g.impostorId && vid !== g.impostorId) {
          correctVoters.push(vid);
          const vp = boundRoom.players.find(p => p.id === vid);
          if (vp) vp.score += 10;
        }
      });
      g.voteCounts = counts;
      g.correctVoters = correctVoters;
      g.phase = 'guess';
    }
    broadcastRoom(boundRoom);
  });

  socket.on('bara:guess', word => {
    if (!boundRoom || boundRoom.gameId !== 'bara') return;
    const g = boundRoom.game;
    if (g.phase !== 'guess' || boundPlayer.id !== g.impostorId) return;
    g.impostorGuess = word;
    g.guessCorrect = word === g.secretWord;
    if (g.guessCorrect) {
      boundPlayer.score += 20;
    }
    g.phase = 'result';
    broadcastRoom(boundRoom);
  });

  /* ---- SPY EVENTS ---- */
  socket.on('spy:ready', () => {
    if (!boundRoom || boundRoom.gameId !== 'spy') return;
    const g = boundRoom.game;
    g.readyIds.add(boundPlayer.id);
    if (g.readyIds.size >= boundRoom.players.filter(p => p.connected).length) {
      g.phase = 'play';
      g.endsAt = Date.now() + g.minutes * 60 * 1000;
    }
    broadcastRoom(boundRoom);
  });

  socket.on('spy:openVote', () => {
    if (!requireHost() || boundRoom.gameId !== 'spy') return;
    boundRoom.game.phase = 'vote';
    boundRoom.game.votes = {};
    boundRoom.game.endsAt = null;
    broadcastRoom(boundRoom);
  });

  socket.on('spy:vote', targetId => {
    if (!boundRoom || boundRoom.gameId !== 'spy') return;
    const g = boundRoom.game;
    if (g.phase !== 'vote' || targetId === boundPlayer.id) return;
    g.votes[boundPlayer.id] = targetId;
    const need = boundRoom.players.filter(p => p.connected).length;
    if (Object.keys(g.votes).length >= need) {
      const counts = {};
      Object.values(g.votes).forEach(tid => { counts[tid] = (counts[tid] || 0) + 1; });
      g.voteCounts = counts;
      const topEntry = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      const accused = topEntry ? topEntry[0] : null;
      if (accused === g.spyId) {
        boundRoom.players.filter(p => p.id !== g.spyId).forEach(p => { p.score += 10; });
        g.spyWon = false;
        g.outcomeText = 'المجموعة كشفت الجاسوس بنجاح! 🎉 (+10 نقاط لكل لاعب)';
      } else {
        const sp = boundRoom.players.find(p => p.id === g.spyId);
        if (sp) sp.score += 20;
        g.spyWon = true;
        g.outcomeText = 'الجاسوس خدعكم ونجا من التصويت! 😈 (+20 نقطة للجاسوس)';
      }
      g.phase = 'result';
    }
    broadcastRoom(boundRoom);
  });

  socket.on('spy:guessLoc', locationName => {
    if (!boundRoom || boundRoom.gameId !== 'spy') return;
    const g = boundRoom.game;
    if (boundPlayer.id !== g.spyId || g.phase === 'result') return;
    g.spyGuess = locationName;
    g.endsAt = null;
    if (locationName === g.locationName) {
      boundPlayer.score += 25;
      g.spyWon = true;
      g.outcomeText = `الجاسوس (${boundPlayer.name}) خمّن المكان صح وفاز! (+25 نقطة)`;
    } else {
      boundRoom.players.filter(p => p.id !== g.spyId).forEach(p => { p.score += 10; });
      g.spyWon = false;
      g.outcomeText = `الجاسوس (${boundPlayer.name}) أخطأ في التخمين! المجموعة فازت (+10 نقاط)`;
    }
    g.phase = 'result';
    broadcastRoom(boundRoom);
  });

  /* ---- TRIVIA EVENTS ---- */
  socket.on('trivia:answer', choice => {
    if (!boundRoom || boundRoom.gameId !== 'trivia') return;
    const g = boundRoom.game;
    if (g.phase !== 'question' || g.answers[boundPlayer.id]) return;
    g.answers[boundPlayer.id] = { choice: Number(choice), at: Date.now() };
    const need = boundRoom.players.filter(p => p.connected).length;
    if (Object.keys(g.answers).length >= need) {
      finalizeTriviaQuestion(boundRoom);
    } else {
      broadcastRoom(boundRoom);
    }
  });

  socket.on('trivia:next', () => {
    if (!requireHost() || boundRoom.gameId !== 'trivia') return;
    const g = boundRoom.game;
    if (g.qIdx + 1 >= g.questions.length) {
      g.phase = 'final';
      broadcastRoom(boundRoom);
      return;
    }
    g.qIdx += 1;
    g.phase = 'question';
    g.answers = {};
    g.roundResults = [];
    g.endsAt = Date.now() + 20000;
    broadcastRoom(boundRoom);
    scheduleTriviaReveal(boundRoom);
  });

  /* ---- TABOO EVENTS ---- */
  socket.on('taboo:beginTurn', () => {
    if (!boundRoom || boundRoom.gameId !== 'taboo') return;
    const g = boundRoom.game;
    if (g.phase !== 'ready') return;
    if (boundPlayer.id !== g.giverId && !requireHost()) return;
    g.phase = 'playing';
    g.turnDelta = 0;
    g.endsAt = Date.now() + 60000;
    broadcastRoom(boundRoom);
    clearRoomTimers(boundRoom);
    boundRoom.timer = setTimeout(() => endTabooTurn(boundRoom), 60000);
  });

  socket.on('taboo:action', type => {
    if (!boundRoom || boundRoom.gameId !== 'taboo') return;
    const g = boundRoom.game;
    if (g.phase !== 'playing') return;
    const giver = boundRoom.players.find(p => p.id === g.giverId);
    const isGiver = boundPlayer.id === g.giverId;
    const isOpp = giver && boundPlayer.team !== giver.team;
    if (type === 'ok' && !isGiver && !requireHost()) return;
    if (type === 'bad' && !isGiver && !isOpp && !requireHost()) return;
    if (type === 'skip' && !isGiver && !requireHost()) return;

    if (type === 'ok') { g.scores[g.activeTeam] += 1; g.turnDelta += 1; }
    if (type === 'bad') { g.scores[g.activeTeam] -= 1; g.turnDelta -= 1; }

    g.dIdx += 1;
    if (g.dIdx >= g.deck.length) {
      g.deck = shuffle(TABOO_CARDS);
      g.dIdx = 0;
    }
    g.currentCard = g.deck[g.dIdx];
    broadcastRoom(boundRoom);
  });

  /* ---- INSAN EVENTS ---- */
  socket.on('insan:draft', values => {
    if (!boundRoom || boundRoom.gameId !== 'insan') return;
    const g = boundRoom.game;
    if (g.phase !== 'writing' || !Array.isArray(values)) return;
    g.submissions[boundPlayer.id] = values.slice(0, INSAN_CATS.length).map(v => String(v || '').slice(0, 26));
  });

  socket.on('insan:stop', values => {
    if (!boundRoom || boundRoom.gameId !== 'insan') return;
    const g = boundRoom.game;
    if (g.phase !== 'writing') return;
    if (Array.isArray(values)) {
      g.submissions[boundPlayer.id] = values.slice(0, INSAN_CATS.length).map(v => String(v || '').slice(0, 26));
    }
    io.to(boundRoom.code).emit('room:toast', `${boundPlayer.name} قال: وقف! ✋`);
    finishInsanWriting(boundRoom, boundPlayer.name);
  });

  socket.on('insan:adjust', ({ playerId, delta }) => {
    if (!requireHost() || boundRoom.gameId !== 'insan') return;
    const g = boundRoom.game;
    if (g.phase !== 'review' || g.awarded) return;
    g.roundPts[playerId] = Math.max(0, (g.roundPts[playerId] || 0) + Number(delta || 0));
    broadcastRoom(boundRoom);
  });

  socket.on('insan:commit', () => {
    if (!requireHost() || boundRoom.gameId !== 'insan') return;
    const g = boundRoom.game;
    if (g.phase !== 'review' || g.awarded) return;
    g.awarded = true;
    boundRoom.players.forEach(p => {
      p.score += g.roundPts[p.id] || 0;
    });
    g.phase = 'done';
    broadcastRoom(boundRoom);
  });

  /* ---- WYR EVENTS ---- */
  socket.on('wyr:vote', choice => {
    if (!boundRoom || boundRoom.gameId !== 'wyr') return;
    boundRoom.game.votes[boundPlayer.id] = choice;
    broadcastRoom(boundRoom);
  });

  socket.on('wyr:next', ({ mode }) => {
    if (!requireHost() || boundRoom.gameId !== 'wyr') return;
    startWyr(boundRoom, mode || boundRoom.game.mode);
  });

  socket.on('disconnect', () => {
    if (!boundRoom || !boundPlayer) return;
    boundPlayer.connected = false;
    boundPlayer.socketId = null;
    // Transfer host if no other connected host remains after a brief check
    const active = boundRoom.players.filter(p => p.connected);
    if (boundRoom.hostId === boundPlayer.id && active.length > 0) {
      boundRoom.hostId = active[0].id;
    }
    broadcastRoom(boundRoom);
  });
});

// Cleanup idle empty rooms every 10 minutes
setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    const anyOnline = room.players.some(p => p.connected);
    if (!anyOnline && room.lastActive < cutoff) {
      clearRoomTimers(room);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000);

server.listen(PORT, () => {
  console.log(`Lamma Online server listening on http://localhost:${PORT}`);
});
