(() => {
  /* =====================================================================
     SOUND EFFECTS (Pure Web Audio API)
     ===================================================================== */
  let soundOn = localStorage.getItem('lamma_sound') !== '0';
  let audioCtx = null;
  function tone(freq, dur = 0.08, type = 'triangle', gain = 0.12, delay = 0) {
    if (!soundOn) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
    g.gain.setValueAtTime(0.001, audioCtx.currentTime + delay);
    g.gain.linearRampToValueAtTime(gain, audioCtx.currentTime + delay + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(audioCtx.currentTime + delay);
    o.stop(audioCtx.currentTime + delay + dur + 0.02);
  }
  const sfxPop = () => tone(520, 0.06);
  const sfxOk = () => { tone(523, 0.09); tone(659, 0.09, 'triangle', 0.12, 0.07); tone(784, 0.15, 'triangle', 0.12, 0.14); };
  const sfxBad = () => { tone(220, 0.16, 'sawtooth', 0.1); tone(165, 0.22, 'sawtooth', 0.1, 0.12); };

  /* =====================================================================
     PERSISTENT IDENTITY & THEME
     ===================================================================== */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function getToken() {
    let t = localStorage.getItem('lamma_token');
    if (!t || t.length < 6) {
      t = 'tk_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('lamma_token', t);
    }
    return t;
  }

  let savedName = localStorage.getItem('lamma_name') || '';
  let savedCode = sessionStorage.getItem('lamma_room') || '';
  let isDark = localStorage.getItem('lamma_theme') === 'dark';
  if (isDark) {
    document.documentElement.classList.add('dark');
    document.body.classList.add('dark');
  }

  const els = {
    landingView: document.getElementById('landingView'),
    lobbyView: document.getElementById('lobbyView'),
    gameView: document.getElementById('gameView'),
    connBanner: document.getElementById('connBanner'),
    roomChip: document.getElementById('roomChip'),
    roomCodeBadge: document.getElementById('roomCodeBadge'),
    reactionBar: document.getElementById('reactionBar'),
    reactionsLayer: document.getElementById('reactionsLayer'),
    soundBtn: document.getElementById('soundBtn'),
    themeBtn: document.getElementById('themeBtn'),
    nameInput: document.getElementById('playerNameInput'),
    codeInput: document.getElementById('roomCodeInput'),
    joinForm: document.getElementById('joinForm'),
    entryError: document.getElementById('entryError'),
    toast: document.getElementById('toast'),
    lobbyCodeText: document.getElementById('lobbyCodeText'),
    lobbyCount: document.getElementById('lobbyCount'),
    lobbyPlayers: document.getElementById('lobbyPlayers'),
    lobbyGames: document.getElementById('lobbyGames'),
    hostHint: document.getElementById('hostHint'),
    resetScoresBtn: document.getElementById('resetScoresBtn'),
    backLobbyBtn: document.getElementById('backLobbyBtn'),
    gameHeadTitle: document.getElementById('gameHeadTitle'),
    gameStage: document.getElementById('gameStage'),
    scoresModal: document.getElementById('scoresModal'),
    scoresModalBody: document.getElementById('scoresModalBody')
  };

  els.soundBtn.textContent = soundOn ? '🔊' : '🔇';
  els.themeBtn.textContent = isDark ? '☀️' : '🌙';
  els.nameInput.value = savedName;

  // Auto-open join box if invite link contains ?room=XXXX
  const urlRoom = new URLSearchParams(window.location.search).get('room');
  if (urlRoom) {
    els.joinForm.classList.remove('hidden');
    els.codeInput.value = urlRoom;
  }

  let toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2600);
  }

  function showError(msg) {
    els.entryError.textContent = msg;
    els.entryError.classList.remove('hidden');
    sfxBad();
  }

  function copyInvite(code) {
    const url = `${window.location.origin}/?room=${code}`;
    const txt = `تعال العب معنا في لَمّة أونلاين!\nكود الغرفة: ${code}\nالرابط: ${url}`;
    navigator.clipboard?.writeText(txt).then(() => {
      toast('تم نسخ رابط الدعوة! الصقه في واتساب 📋');
      sfxOk();
    }).catch(() => {
      prompt('انسخ الرابط وأرسله لأصدقائك:', url);
    });
  }

  /* =====================================================================
     CATALOG METADATA
     ===================================================================== */
  const GAMES_META = [
    { id: 'bara', title: 'برا السالفة', icon: '🕵️', color: '#7B4CE2', desc: 'الكل يعرف الكلمة إلا واحد! بطاقة سرية وتصويت حيّ.', min: 3, opts: ['أكل', 'حيوانات', 'دول', 'أماكن', 'مهن', 'أشياء في البيت', 'رياضة'] },
    { id: 'spy', title: 'جاسوس في المكان', icon: '🧭', color: '#2557D6', desc: 'مكان سري وأدوار، والجاسوس يحاول يعرف وين أنتم.', min: 3 },
    { id: 'trivia', title: 'تحدي المعلومات', icon: '🧠', color: '#0E9AA7', desc: 'سباق أسئلة متزامن: الأسرع يربح نقاط أكثر!', min: 1 },
    { id: 'taboo', title: 'ممنوع تقولها', icon: '🚫', color: '#14A06B', desc: 'فريقان! الشارح يرى الكلمات الممنوعة على جواله.', min: 2 },
    { id: 'insan', title: 'إنسان حيوان نبات', icon: '🔤', color: '#FF6B4A', desc: 'كل واحد يكتب في جواله بنفس الوقت وأول مخلص يضغط وقف!', min: 2 },
    { id: 'wyr', title: 'لو خيّروك ومين فينا', icon: '⚖️', color: '#E63946', desc: 'تصويت مباشر من كل جوال مع نسب حقيقية فورية.', min: 1 }
  ];

  let state = null;
  let clockTimer = null;
  let insanDraft = ['', '', '', '', ''];
  let insanKey = '';
  let draftTimeout = null;
  let selectedBaraCat = 'أكل';

  const socket = io();

  function isHost() {
    return state && state.hostId === state.youId;
  }

  function playerById(id) {
    return state ? state.players.find(p => p.id === id) : null;
  }

  function stopClock() {
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  }

  function startClock(endsAt, elId) {
    stopClock();
    function tick() {
      const el = document.getElementById(elId);
      if (!el) return;
      const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      const m = Math.floor(rem / 60);
      const s = rem % 60;
      el.textContent = m > 0 ? `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${rem} ث`;
      el.classList.toggle('danger', rem <= 10 && rem > 0);
    }
    tick();
    clockTimer = setInterval(tick, 300);
  }

  /* =====================================================================
     SOCKET EVENTS
     ===================================================================== */
  socket.on('disconnect', () => {
    if (state) els.connBanner.classList.remove('hidden');
  });

  socket.on('connect', () => {
    els.connBanner.classList.add('hidden');
    if (savedCode && savedName) {
      socket.emit('room:join', { code: savedCode, name: savedName, token: getToken() }, res => {
        if (!res || !res.ok) {
          savedCode = '';
          sessionStorage.removeItem('lamma_room');
        }
      });
    }
  });

  socket.on('room:state', newState => {
    state = newState;
    savedCode = state.code;
    sessionStorage.setItem('lamma_room', state.code);
    render();
  });

  socket.on('room:toast', msg => toast(msg));

  socket.on('room:reaction', ({ name, emoji }) => {
    const d = document.createElement('div');
    d.className = 'float-react';
    d.style.left = (15 + Math.random() * 70) + 'vw';
    d.innerHTML = `${emoji}<span>${esc(name)}</span>`;
    els.reactionsLayer.appendChild(d);
    setTimeout(() => d.remove(), 2300);
  });

  /* =====================================================================
     RENDER CONTROLLER
     ===================================================================== */
  function render() {
    stopClock();
    if (!state) {
      els.landingView.classList.remove('hidden');
      els.lobbyView.classList.add('hidden');
      els.gameView.classList.add('hidden');
      els.roomChip.classList.add('hidden');
      els.reactionBar.classList.add('hidden');
      return;
    }

    els.landingView.classList.add('hidden');
    els.roomChip.classList.remove('hidden');
    els.roomCodeBadge.textContent = state.code;
    els.reactionBar.classList.toggle('hidden', state.view !== 'game');

    if (state.view === 'lobby') {
      els.lobbyView.classList.remove('hidden');
      els.gameView.classList.add('hidden');
      renderLobby();
    } else {
      els.lobbyView.classList.add('hidden');
      els.gameView.classList.remove('hidden');
      els.backLobbyBtn.classList.toggle('hidden', !isHost());
      renderGame();
    }
  }

  function renderLobby() {
    els.lobbyCodeText.textContent = state.code;
    els.lobbyCount.textContent = state.players.length;
    els.resetScoresBtn.classList.toggle('hidden', !isHost());
    els.hostHint.textContent = isHost() ? 'أنت قائد الغرفة — اختر لعبة للبدء' : 'بانتظار قائد الغرفة لاختيار اللعبة…';

    els.lobbyPlayers.innerHTML = state.players.map(p => `
      <div class="player-tile ${p.connected ? '' : 'offline'}" data-team-id="${p.id}" title="اضغط لتبديل الفريق">
        <div class="avatar" style="background:${p.color}">${esc(p.name.charAt(0))}</div>
        <div class="player-meta">
          <strong>${p.isHost ? '👑 ' : ''}${esc(p.name)}${p.id === state.youId ? ' (أنت)' : ''}</strong>
          <small>${p.score} نقطة ${p.connected ? '' : '• منفصل'}</small>
        </div>
        <span class="team-dot team-${p.team}" title="${p.team === 0 ? 'الفريق الأزرق' : 'الفريق البرتقالي'}"></span>
      </div>
    `).join('');

    els.lobbyPlayers.querySelectorAll('[data-team-id]').forEach(tile => {
      tile.addEventListener('click', () => {
        const tid = tile.dataset.teamId;
        if (tid === state.youId || isHost()) {
          sfxPop();
          socket.emit('team:toggle', tid);
        }
      });
    });

    els.lobbyGames.innerHTML = GAMES_META.map(g => {
      const canStart = isHost() && state.players.length >= g.min;
      return `
        <div class="game-card">
          <div class="game-card-top">
            <div class="game-icon" style="background:${g.color}">${g.icon}</div>
            <div>
              <h4>${g.title}</h4>
              <small class="muted">الحد الأدنى: ${g.min}</small>
            </div>
          </div>
          <p>${g.desc}</p>
          ${g.id === 'bara' && isHost() ? `
            <select class="cat-select" id="baraCatSelect">
              ${g.opts.map(c => `<option value="${c}" ${c === selectedBaraCat ? 'selected' : ''}>التصنيف: ${c}</option>`).join('')}
            </select>
          ` : ''}
          <button class="btn ${canStart ? 'btn-coral' : ''} btn-sm" data-start="${g.id}" ${isHost() ? '' : 'disabled'} ${state.players.length < g.min ? 'disabled' : ''}>
            ${!isHost() ? 'بانتظار القائد' : state.players.length < g.min ? `تحتاجون ${g.min} لاعبين` : 'ابدأ الآن ←'}
          </button>
        </div>
      `;
    }).join('');

    const sel = document.getElementById('baraCatSelect');
    if (sel) sel.addEventListener('change', () => { selectedBaraCat = sel.value; });

    els.lobbyGames.querySelectorAll('[data-start]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gid = btn.dataset.start;
        sfxPop();
        socket.emit('game:start', { gameId: gid, options: gid === 'bara' ? { cat: selectedBaraCat } : {} }, res => {
          if (res && !res.ok) toast(res.error);
        });
      });
    });
  }

  /* =====================================================================
     GAME RENDERERS
     ===================================================================== */
  function renderGame() {
    const meta = GAMES_META.find(m => m.id === state.gameId);
    els.gameHeadTitle.textContent = meta ? `${meta.icon} ${meta.title}` : '';
    const st = els.gameStage;
    const g = state.game;
    if (!g) return;

    if (state.gameId === 'bara') renderBara(st, g);
    else if (state.gameId === 'spy') renderSpy(st, g);
    else if (state.gameId === 'trivia') renderTrivia(st, g);
    else if (state.gameId === 'taboo') renderTaboo(st, g);
    else if (state.gameId === 'insan') renderInsan(st, g);
    else if (state.gameId === 'wyr') renderWyr(st, g);
  }

  function renderBara(st, g) {
    const isImp = g.role === 'impostor';
    const readyDone = g.readyIds.includes(state.youId);

    if (g.phase === 'reveal') {
      st.innerHTML = `
        <span class="eyebrow">التصنيف: ${esc(g.cat)}</span>
        <div class="secret-box ${isImp ? 'secret-impostor' : 'secret-safe'}">
          ${isImp ? `
            <div style="font-size:48px;">🤫</div>
            <div class="secret-word">أنت برا السالفة!</div>
            <p class="muted" style="margin:0;">لا تفضح نفسك… اسمع أسئلة الباقين وحاول تعرف وش الكلمة!</p>
          ` : `
            <div style="font-size:48px;">💡</div>
            <div class="muted">الكلمة السرية هي:</div>
            <div class="secret-word">${esc(g.word)}</div>
            <p class="muted" style="margin:0;">اسأل أسئلة ذكية تكشف اللي ما يعرفها!</p>
          `}
        </div>
        <button class="btn ${readyDone ? 'btn-green' : 'btn-blue'} btn-lg" id="baraReadyBtn" ${readyDone ? 'disabled' : ''}>
          ${readyDone ? '✅ جاهز — ننتظر الباقين' : 'فهمت بطاقتي — جاهز!'}
        </button>
        <div class="chips">${state.players.map(p => `<span class="chip ${g.readyIds.includes(p.id) ? 'done' : ''}">${g.readyIds.includes(p.id) ? '✅' : '⏳'} ${esc(p.name)}</span>`).join('')}</div>
      `;
      const b = document.getElementById('baraReadyBtn');
      if (b && !readyDone) b.addEventListener('click', () => { sfxPop(); socket.emit('bara:ready'); });
    } else if (g.phase === 'questions') {
      st.innerHTML = `
        <span class="eyebrow">جولة الأسئلة • ${esc(g.cat)}</span>
        <h2 class="big-heading">${esc(g.askerPair.asker)} يسأل ${esc(g.askerPair.target)}</h2>
        <div class="callout">${isImp ? '🤫 تذكير: أنت برا السالفة! جاوب بذكاء.' : `💡 تذكير: الكلمة السرية هي <strong>${esc(g.word)}</strong>`}</div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-blue" id="baraNextQ">سؤال جديد ↻</button>
          ${isHost() ? '<button class="btn btn-coral btn-lg" id="baraOpenVote">ابدأ التصويت 🗳</button>' : '<span class="muted">القائد يفتح التصويت لما تكونون جاهزين</span>'}
        </div>
      `;
      document.getElementById('baraNextQ').addEventListener('click', () => { sfxPop(); socket.emit('bara:nextQ'); });
      const ov = document.getElementById('baraOpenVote');
      if (ov) ov.addEventListener('click', () => { sfxPop(); socket.emit('bara:openVote'); });
    } else if (g.phase === 'vote') {
      const voted = g.votedIds.includes(state.youId);
      st.innerHTML = `
        <span class="eyebrow">التصويت السري (${g.votedIds.length}/${state.players.length})</span>
        <h2 class="big-heading">مين اللي برا السالفة؟</h2>
        ${voted ? '<div class="callout">✅ تم تسجيل صوتك! بانتظار تصويت باقي اللاعبين…</div>' : `
          <div class="option-grid">
            ${state.players.filter(p => p.id !== state.youId).map(p => `<button class="option-btn" data-vote="${p.id}">${esc(p.name)}</button>`).join('')}
          </div>
        `}
        <div class="chips">${state.players.map(p => `<span class="chip ${g.votedIds.includes(p.id) ? 'done' : ''}">${g.votedIds.includes(p.id) ? '🗳' : '⏳'} ${esc(p.name)}</span>`).join('')}</div>
      `;
      st.querySelectorAll('[data-vote]').forEach(b => b.addEventListener('click', () => { sfxPop(); socket.emit('bara:vote', b.dataset.vote); }));
    } else if (g.phase === 'guess') {
      const imp = playerById(g.impostorId);
      st.innerHTML = `
        <span class="eyebrow">انكشفت الهوية!</span>
        <div class="secret-box secret-impostor">
          <div class="muted">اللي كان برا السالفة هو:</div>
          <div class="secret-word">${esc(imp ? imp.name : '')}</div>
          <p class="muted" style="margin:0;">${g.correctVoters.length} لاعب صوّتوا صح (+10 نقاط لكل واحد!)</p>
        </div>
        ${isImp ? `
          <h3 style="margin:4px 0;">فرصتك الأخيرة! خمّن الكلمة (+20 نقطة):</h3>
          <div class="option-grid">
            ${g.guessOptions.map(w => `<button class="option-btn" data-guess="${esc(w)}">${esc(w)}</button>`).join('')}
          </div>
        ` : `<div class="callout">بانتظار <strong>${esc(imp ? imp.name : '')}</strong> يخمن الكلمة السرية…</div>`}
      `;
      st.querySelectorAll('[data-guess]').forEach(b => b.addEventListener('click', () => { sfxPop(); socket.emit('bara:guess', b.dataset.guess); }));
    } else {
      const imp = playerById(g.impostorId);
      st.innerHTML = `
        <div style="font-size:48px;">${g.guessCorrect ? '🎉' : '😂'}</div>
        <h2 class="big-heading">${g.guessCorrect ? `${esc(imp?.name)} خمّن الكلمة صح! (+20 نقطة)` : `${esc(imp?.name)} ما عرف الكلمة!`}</h2>
        <div class="callout">الكلمة السرية كانت: <strong style="font-size:18px;">${esc(g.word)}</strong> • تخمينه: <strong>${esc(g.impostorGuess || '-')}</strong></div>
        ${isHost() ? `<div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;"><button class="btn btn-coral btn-lg" id="baraAgain">جولة جديدة ↻</button><button class="btn" id="baraLobby">تغيير اللعبة</button></div>` : '<div class="muted">بانتظار قائد الغرفة للجولة القادمة…</div>'}
      `;
      const a = document.getElementById('baraAgain');
      if (a) a.addEventListener('click', () => socket.emit('game:start', { gameId: 'bara', options: { cat: selectedBaraCat } }));
      const l = document.getElementById('baraLobby');
      if (l) l.addEventListener('click', () => socket.emit('game:lobby'));
    }
  }

  function renderSpy(st, g) {
    const readyDone = g.readyIds.includes(state.youId);
    if (g.phase === 'reveal') {
      st.innerHTML = `
        <span class="eyebrow">توزيع الأدوار السري</span>
        <div class="secret-box ${g.isSpy ? 'secret-impostor' : 'secret-safe'}">
          <div style="font-size:46px;">${g.isSpy ? '🕶️' : '📍'}</div>
          ${g.isSpy ? `
            <div class="secret-word">أنت الجاسوس!</div>
            <p class="muted" style="margin:0;">حاول تعرف المكان من أسئلتهم قبل ما يكشفونك!</p>
          ` : `
            <div class="muted">المكان السري:</div>
            <div class="secret-word">${esc(g.location)}</div>
            <div class="callout" style="margin-top:8px;">دورك: <strong>${esc(g.myRole)}</strong></div>
          `}
        </div>
        <button class="btn ${readyDone ? 'btn-green' : 'btn-blue'} btn-lg" id="spyReady" ${readyDone ? 'disabled' : ''}>${readyDone ? '✅ جاهز — بانتظار الباقين' : 'فهمت — جاهز!'}</button>
        <div class="chips">${state.players.map(p => `<span class="chip ${g.readyIds.includes(p.id) ? 'done' : ''}">${g.readyIds.includes(p.id) ? '✅' : '⏳'} ${esc(p.name)}</span>`).join('')}</div>
      `;
      const b = document.getElementById('spyReady');
      if (b && !readyDone) b.addEventListener('click', () => { sfxPop(); socket.emit('spy:ready'); });
    } else if (g.phase === 'play') {
      st.innerHTML = `
        <div class="timer-pill" id="spyTimer">--:--</div>
        <div class="callout">${g.isSpy ? '🕶️ أنت الجاسوس — اضغط بالأسفل إذا عرفت المكان!' : `📍 المكان: <strong>${esc(g.location)}</strong> • دورك: <strong>${esc(g.myRole)}</strong>`}</div>
        <p class="muted" style="margin:0;">يبدأ السؤال: <strong>${esc(g.starterName)}</strong></p>
        ${g.isSpy ? `
          <div style="width:100%;">
            <div class="field-label" style="text-align:center;">خمّن المكان الآن (إذا صح تاخذ +25 نقطة!):</div>
            <div class="option-grid">
              ${g.allLocations.slice(0, 16).map(loc => `<button class="option-btn" data-spyloc="${esc(loc)}">${esc(loc)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${isHost() ? '<button class="btn btn-coral btn-lg" id="spyOpenVote">إيقاف والتصويت على الجاسوس 🗳</button>' : ''}
      `;
      startClock(g.endsAt, 'spyTimer');
      st.querySelectorAll('[data-spyloc]').forEach(b => b.addEventListener('click', () => { sfxPop(); socket.emit('spy:guessLoc', b.dataset.spyloc); }));
      const ov = document.getElementById('spyOpenVote');
      if (ov) ov.addEventListener('click', () => socket.emit('spy:openVote'));
    } else if (g.phase === 'vote') {
      const voted = g.votedIds.includes(state.youId);
      st.innerHTML = `
        <span class="eyebrow">التصويت على الجاسوس (${g.votedIds.length}/${state.players.length})</span>
        <h2 class="big-heading">مين تعتقدون إنه الجاسوس؟</h2>
        ${voted ? '<div class="callout">✅ تم تسجيل صوتك! بانتظار البقية…</div>' : `
          <div class="option-grid">
            ${state.players.filter(p => p.id !== state.youId).map(p => `<button class="option-btn" data-svote="${p.id}">${esc(p.name)}</button>`).join('')}
          </div>
        `}
      `;
      st.querySelectorAll('[data-svote]').forEach(b => b.addEventListener('click', () => { sfxPop(); socket.emit('spy:vote', b.dataset.svote); }));
    } else {
      const spy = playerById(g.spyId);
      st.innerHTML = `
        <div style="font-size:48px;">${g.spyWon ? '😈' : '🎉'}</div>
        <h2 class="big-heading">${esc(g.outcomeText)}</h2>
        <div class="callout">الجاسوس: <strong>${esc(spy?.name || '')}</strong> • المكان السري: <strong>${esc(g.location)}</strong></div>
        ${isHost() ? `<div style="display:flex; gap:10px;"><button class="btn btn-coral btn-lg" id="spyAgain">جولة جديدة ↻</button><button class="btn" id="spyLobby">الغرفة</button></div>` : ''}
      `;
      const a = document.getElementById('spyAgain');
      if (a) a.addEventListener('click', () => socket.emit('game:start', { gameId: 'spy' }));
      const l = document.getElementById('spyLobby');
      if (l) l.addEventListener('click', () => socket.emit('game:lobby'));
    }
  }

  function renderTrivia(st, g) {
    if (g.phase === 'question') {
      const answered = g.myAnswer !== null && g.myAnswer !== undefined;
      st.innerHTML = `
        <div class="section-row" style="width:100%;">
          <span class="eyebrow">سؤال ${g.qIdx + 1}/${g.totalQ} • ${esc(g.question.cat)}</span>
          <div class="timer-pill" id="trTimer">--</div>
        </div>
        <h2 class="big-heading">${esc(g.question.q)}</h2>
        <div class="option-grid">
          ${g.question.opts.map((o, i) => `
            <button class="option-btn ${answered && g.myAnswer === i ? 'selected' : ''}" data-ans="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>
          `).join('')}
        </div>
        <div class="muted">${answered ? `✅ أُرسلت إجابتك! (${g.answeredIds.length}/${state.players.length})` : `جاوبوا بسرعة! الأسرع ياخذ نقاط أكثر (${g.answeredIds.length}/${state.players.length})`}</div>
      `;
      startClock(g.endsAt, 'trTimer');
      st.querySelectorAll('[data-ans]').forEach(b => b.addEventListener('click', () => { sfxPop(); socket.emit('trivia:answer', Number(b.dataset.ans)); }));
    } else if (g.phase === 'reveal') {
      const myRes = g.roundResults.find(r => r.id === state.youId);
      if (myRes?.ok) sfxOk();
      st.innerHTML = `
        <span class="eyebrow">نتيجة السؤال ${g.qIdx + 1}/${g.totalQ}</span>
        <h2 class="big-heading">${esc(g.question.q)}</h2>
        <div class="callout" style="background:var(--green-soft);">الإجابة الصحيحة: <strong>${esc(g.question.opts[g.correctIdx])}</strong></div>
        <div style="width:100%; display:grid; gap:6px;">
          ${g.roundResults.map(r => `
            <div class="score-row">
              <strong>${r.ok ? '✅' : '❌'} ${esc(r.name)}</strong>
              <span class="score-pill">${r.ok ? `+${r.gain}` : '0'}</span>
            </div>
          `).join('')}
        </div>
        ${isHost() ? `<button class="btn btn-coral btn-lg" id="trNext">${g.qIdx + 1 < g.totalQ ? 'السؤال التالي ←' : 'عرض البطل! 🏆'}</button>` : '<span class="muted">بانتظار القائد…</span>'}
      `;
      const n = document.getElementById('trNext');
      if (n) n.addEventListener('click', () => socket.emit('trivia:next'));
    } else {
      const sorted = [...state.players].sort((a, b) => (g.sessionScores[b.id] || 0) - (g.sessionScores[a.id] || 0));
      sfxOk();
      st.innerHTML = `
        <div style="font-size:52px;">🏆</div>
        <h2 class="big-heading">بطل الجولة: ${esc(sorted[0]?.name || '')}!</h2>
        <div style="width:100%; display:grid; gap:8px;">
          ${sorted.map((p, i) => `
            <div class="score-row">
              <strong>#${i + 1}</strong>
              <div class="avatar" style="background:${p.color}">${esc(p.name.charAt(0))}</div>
              <strong>${esc(p.name)}</strong>
              <span class="score-pill">${g.sessionScores[p.id] || 0} نقطة</span>
            </div>
          `).join('')}
        </div>
        ${isHost() ? `<div style="display:flex; gap:10px;"><button class="btn btn-coral btn-lg" id="trAgain">جولة جديدة ↻</button><button class="btn" id="trLobby">الغرفة</button></div>` : ''}
      `;
      const a = document.getElementById('trAgain');
      if (a) a.addEventListener('click', () => socket.emit('game:start', { gameId: 'trivia' }));
      const l = document.getElementById('trLobby');
      if (l) l.addEventListener('click', () => socket.emit('game:lobby'));
    }
  }

  function renderTaboo(st, g) {
    const giver = playerById(g.giverId);
    const teamLabel = g.activeTeam === 0 ? '🔵 الفريق الأزرق' : '🟠 الفريق البرتقالي';
    const header = `
      <div class="team-scores">
        <div class="team-box blue ${g.activeTeam === 0 ? 'turn' : ''}">🔵 الأزرق<div style="font-size:28px;">${g.scores[0]}</div></div>
        <div class="team-box coral ${g.activeTeam === 1 ? 'turn' : ''}">🟠 البرتقالي<div style="font-size:28px;">${g.scores[1]}</div></div>
      </div>
    `;

    if (g.phase === 'ready') {
      st.innerHTML = `
        ${header}
        <span class="eyebrow">الجولة ${g.roundNum}/${g.roundsTotal} • ${teamLabel}</span>
        <h2 class="big-heading">الشارح: ${esc(giver?.name || '')}</h2>
        <p class="muted" style="margin:0;">${g.isGiver ? 'أنت الشارح! اضغط ابدأ وبتشوف البطاقة والكلمات الممنوعة.' : 'استعدوا لتخمين الكلمات أو مراقبة الشارح!'}</p>
        ${(g.isGiver || isHost()) ? '<button class="btn btn-coral btn-lg" id="tbBegin">ابدأ 60 ثانية ⏱</button>' : ''}
      `;
      const b = document.getElementById('tbBegin');
      if (b) b.addEventListener('click', () => { sfxPop(); socket.emit('taboo:beginTurn'); });
    } else if (g.phase === 'playing') {
      st.innerHTML = `
        ${header}
        <div class="timer-pill" id="tbTimer">--</div>
        ${g.card ? `
          <div class="taboo-card">
            <div class="taboo-head">${esc(g.card.word)}</div>
            <ul class="taboo-bad">${g.card.bad.map(w => `<li>🚫 ${esc(w)}</li>`).join('')}</ul>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; width:100%; max-width:400px;">
            <button class="btn btn-rose" id="tbBad">غلطة -1</button>
            ${(g.isGiver || isHost()) ? '<button class="btn" id="tbSkip">تخطّي</button>' : '<span></span>'}
            ${(g.isGiver || isHost()) ? '<button class="btn btn-green" id="tbOk">صح +1</button>' : '<span></span>'}
          </div>
        ` : `<div class="secret-box"><div style="font-size:48px;">🗣️</div><h3 style="margin:6px 0;">${esc(giver?.name || '')} يشرح الآن!</h3><p class="muted" style="margin:0;">خمّن الكلمة بصوت عالٍ (أو بالمايك مع أصحابك)!</p></div>`}
      `;
      startClock(g.endsAt, 'tbTimer');
      const ok = document.getElementById('tbOk');
      if (ok) ok.addEventListener('click', () => { sfxOk(); socket.emit('taboo:action', 'ok'); });
      const bad = document.getElementById('tbBad');
      if (bad) bad.addEventListener('click', () => { sfxBad(); socket.emit('taboo:action', 'bad'); });
      const sk = document.getElementById('tbSkip');
      if (sk) sk.addEventListener('click', () => { sfxPop(); socket.emit('taboo:action', 'skip'); });
    } else {
      const winner = g.scores[0] === g.scores[1] ? 'تعادل مثير! 🤝' : g.scores[0] > g.scores[1] ? '🔵 الفريق الأزرق فاز!' : '🟠 الفريق البرتقالي فاز!';
      sfxOk();
      st.innerHTML = `
        <div style="font-size:50px;">🏆</div>
        <h2 class="big-heading">${winner}</h2>
        ${header}
        ${isHost() ? `<div style="display:flex; gap:10px;"><button class="btn btn-coral btn-lg" id="tbAgain">جولة جديدة ↻</button><button class="btn" id="tbLobby">الغرفة</button></div>` : ''}
      `;
      const a = document.getElementById('tbAgain');
      if (a) a.addEventListener('click', () => socket.emit('game:start', { gameId: 'taboo' }));
      const l = document.getElementById('tbLobby');
      if (l) l.addEventListener('click', () => socket.emit('game:lobby'));
    }
  }

  function renderInsan(st, g) {
    const newKey = g.letter + '_' + g.usedCount;
    if (g.phase === 'writing' && insanKey !== newKey) {
      insanKey = newKey;
      insanDraft = g.mySubmission ? g.mySubmission.slice() : g.cats.map(() => '');
    }

    if (g.phase === 'writing') {
      st.innerHTML = `
        <div class="section-row" style="width:100%;">
          <span class="eyebrow">الحرف المطلوب</span>
          <div class="timer-pill" id="inTimer">--:--</div>
        </div>
        <div class="letter-circle">${esc(g.letter)}</div>
        <div class="insan-form">
          ${g.cats.map((c, i) => `
            <div class="insan-row">
              <strong>${esc(c)}</strong>
              <input class="input" data-in-idx="${i}" value="${esc(insanDraft[i] || '')}" placeholder="يبدأ بحرف ${esc(g.letter)}…" maxlength="26" autocomplete="off" />
            </div>
          `).join('')}
        </div>
        <button class="btn btn-coral btn-lg btn-block" id="inStopBtn">✋ وقف! (خلصت)</button>
      `;
      startClock(g.endsAt, 'inTimer');
      st.querySelectorAll('[data-in-idx]').forEach(inp => {
        inp.addEventListener('input', () => {
          insanDraft[Number(inp.dataset.inIdx)] = inp.value;
          clearTimeout(draftTimeout);
          draftTimeout = setTimeout(() => socket.emit('insan:draft', insanDraft), 180);
        });
      });
      document.getElementById('inStopBtn').addEventListener('click', () => {
        sfxPop();
        socket.emit('insan:stop', insanDraft);
      });
    } else {
      st.innerHTML = `
        <span class="eyebrow">حرف «${esc(g.letter)}» • أوقفها: ${esc(g.stopperName || '')}</span>
        <div class="table-wrap">
          <table class="score-table">
            <thead>
              <tr>
                <th>اللاعب</th>
                ${g.cats.map(c => `<th>${esc(c)}</th>`).join('')}
                <th>نقاط الجولة</th>
              </tr>
            </thead>
            <tbody>
              ${state.players.map(p => {
                const sub = g.allSubmissions?.[p.id] || [];
                const pts = g.roundPts?.[p.id] || 0;
                return `
                  <tr>
                    <td><strong>${esc(p.name)}</strong></td>
                    ${g.cats.map((_, ci) => `<td>${esc(sub[ci] || '—')}</td>`).join('')}
                    <td>
                      <strong>${pts}</strong>
                      ${isHost() && g.phase === 'review' ? `
                        <button class="btn btn-sm" style="min-height:26px; padding:2px 7px;" data-adj="${p.id}" data-d="5">+5</button>
                        <button class="btn btn-sm" style="min-height:26px; padding:2px 7px;" data-adj="${p.id}" data-d="-5">-5</button>
                      ` : ''}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <p class="muted" style="font-size:12.5px; margin:0;">الحساب التلقائي: +10 للكلمة المميزة، +5 للمكررة. القائد يقدر يعدّل لو فيه كلمة غلط!</p>
        ${isHost() ? (g.phase === 'review'
          ? '<button class="btn btn-green btn-lg" id="inCommit">اعتماد وإضافة النقاط ✅</button>'
          : '<div style="display:flex; gap:10px;"><button class="btn btn-coral btn-lg" id="inAgain">حرف جديد ↻</button><button class="btn" id="inLobby">الغرفة</button></div>'
        ) : '<span class="muted">بانتظار قائد الغرفة…</span>'}
      `;
      st.querySelectorAll('[data-adj]').forEach(b => b.addEventListener('click', () => {
        sfxPop();
        socket.emit('insan:adjust', { playerId: b.dataset.adj, delta: Number(b.dataset.d) });
      }));
      const c = document.getElementById('inCommit');
      if (c) c.addEventListener('click', () => { sfxOk(); socket.emit('insan:commit'); });
      const a = document.getElementById('inAgain');
      if (a) a.addEventListener('click', () => socket.emit('game:start', { gameId: 'insan' }));
      const l = document.getElementById('inLobby');
      if (l) l.addEventListener('click', () => socket.emit('game:lobby'));
    }
  }

  function renderWyr(st, g) {
    const total = Object.keys(g.votes).length;
    if (g.mode === 'wyr') {
      const aCount = Object.values(g.votes).filter(v => v === 'a').length;
      const bCount = Object.values(g.votes).filter(v => v === 'b').length;
      const pctA = total ? Math.round((aCount / total) * 100) : 0;
      const pctB = total ? Math.round((bCount / total) * 100) : 0;
      st.innerHTML = `
        <div class="chips">
          <button class="btn btn-sm ${isHost() ? 'btn-blue' : ''}" id="mWyr" ${isHost() ? '' : 'disabled'}>⚖️ لو خيّروك</button>
          <button class="btn btn-sm" id="mMost" ${isHost() ? '' : 'disabled'}>👆 مين فينا؟</button>
        </div>
        <h2 class="big-heading">لو خيّروك… وش تختارون؟</h2>
        <div class="option-grid">
          <button class="wyr-btn a ${g.myVote === 'a' ? 'picked' : ''}" id="wVoteA">
            <span>${esc(g.pair[0])}</span>
            <div class="bar-bg"><div class="bar-fill" style="width:${pctA}%"></div></div>
            <small>${aCount} أصوات (${pctA}%)</small>
          </button>
          <button class="wyr-btn b ${g.myVote === 'b' ? 'picked' : ''}" id="wVoteB">
            <span>${esc(g.pair[1])}</span>
            <div class="bar-bg"><div class="bar-fill" style="width:${pctB}%"></div></div>
            <small>${bCount} أصوات (${pctB}%)</small>
          </button>
        </div>
        ${isHost() ? '<button class="btn btn-coral btn-lg" id="wNext">سؤال جديد ←</button>' : `<span class="muted">${total}/${state.players.length} صوّتوا</span>`}
      `;
      document.getElementById('wVoteA').addEventListener('click', () => { sfxPop(); socket.emit('wyr:vote', 'a'); });
      document.getElementById('wVoteB').addEventListener('click', () => { sfxPop(); socket.emit('wyr:vote', 'b'); });
    } else {
      st.innerHTML = `
        <div class="chips">
          <button class="btn btn-sm" id="mWyr" ${isHost() ? '' : 'disabled'}>⚖️ لو خيّروك</button>
          <button class="btn btn-sm ${isHost() ? 'btn-coral' : ''}" id="mMost" ${isHost() ? '' : 'disabled'}>👆 مين فينا؟</button>
        </div>
        <div class="secret-box"><div style="font-size:36px;">👀</div><h2 class="big-heading">${esc(g.question)}</h2></div>
        <div class="option-grid">
          ${state.players.map(p => {
            const cnt = Object.values(g.votes).filter(v => v === p.id).length;
            return `<button class="option-btn ${g.myVote === p.id ? 'selected' : ''}" data-mv="${p.id}">${esc(p.name)} (${cnt})</button>`;
          }).join('')}
        </div>
        ${isHost() ? '<button class="btn btn-coral btn-lg" id="wNext">سؤال جديد ←</button>' : `<span class="muted">${total}/${state.players.length} صوّتوا</span>`}
      `;
      st.querySelectorAll('[data-mv]').forEach(b => b.addEventListener('click', () => { sfxPop(); socket.emit('wyr:vote', b.dataset.mv); }));
    }
    const mw = document.getElementById('mWyr');
    if (mw && isHost()) mw.addEventListener('click', () => socket.emit('wyr:next', { mode: 'wyr' }));
    const mm = document.getElementById('mMost');
    if (mm && isHost()) mm.addEventListener('click', () => socket.emit('wyr:next', { mode: 'most' }));
    const wn = document.getElementById('wNext');
    if (wn) wn.addEventListener('click', () => socket.emit('wyr:next', { mode: g.mode }));
  }

  /* =====================================================================
     UI BUTTON BINDINGS
     ===================================================================== */
  document.getElementById('createRoomBtn').addEventListener('click', () => {
    const name = els.nameInput.value.trim();
    if (!name) return showError('اكتب اسمك أولاً!');
    savedName = name;
    localStorage.setItem('lamma_name', name);
    els.entryError.classList.add('hidden');
    sfxPop();
    socket.emit('room:create', { name, token: getToken() }, res => {
      if (!res?.ok) return showError(res?.error || 'تعذّر إنشاء الغرفة.');
      toast(`تم إنشاء الغرفة! الكود: ${res.code}`);
    });
  });

  document.getElementById('toggleJoinBtn').addEventListener('click', () => {
    els.joinForm.classList.toggle('hidden');
    els.codeInput.focus();
  });

  els.joinForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = els.nameInput.value.trim();
    const code = els.codeInput.value.trim();
    if (!name) return showError('اكتب اسمك أولاً!');
    if (!code) return showError('اكتب كود الغرفة!');
    savedName = name;
    localStorage.setItem('lamma_name', name);
    els.entryError.classList.add('hidden');
    sfxPop();
    socket.emit('room:join', { code, name, token: getToken() }, res => {
      if (!res?.ok) return showError(res?.error || 'تعذّر الدخول للغرفة.');
    });
  });

  document.getElementById('copyInviteBtn').addEventListener('click', () => state && copyInvite(state.code));
  els.roomChip.addEventListener('click', () => state && copyInvite(state.code));
  document.getElementById('leaveRoomBtn').addEventListener('click', () => {
    sessionStorage.removeItem('lamma_room');
    window.location.href = '/';
  });
  document.getElementById('resetScoresBtn').addEventListener('click', () => socket.emit('scores:reset'));
  els.backLobbyBtn.addEventListener('click', () => socket.emit('game:lobby'));

  document.getElementById('openMiniScoresBtn').addEventListener('click', () => {
    if (!state) return;
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    els.scoresModalBody.innerHTML = sorted.map((p, i) => `
      <div class="score-row">
        <span style="width:24px; text-align:center;">${i === 0 && p.score > 0 ? '🥇' : i === 1 && p.score > 0 ? '🥈' : i === 2 && p.score > 0 ? '🥉' : i + 1}</span>
        <div class="avatar" style="background:${p.color}">${esc(p.name.charAt(0))}</div>
        <strong>${esc(p.name)}</strong>
        <span class="score-pill">${p.score}</span>
      </div>
    `).join('');
    els.scoresModal.classList.remove('hidden');
  });
  document.getElementById('closeScoresBtn').addEventListener('click', () => els.scoresModal.classList.add('hidden'));
  els.scoresModal.addEventListener('click', e => { if (e.target === els.scoresModal) els.scoresModal.classList.add('hidden'); });

  els.soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    localStorage.setItem('lamma_sound', soundOn ? '1' : '0');
    els.soundBtn.textContent = soundOn ? '🔊' : '🔇';
    if (soundOn) sfxPop();
  });

  els.themeBtn.addEventListener('click', () => {
    isDark = !isDark;
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
    localStorage.setItem('lamma_theme', isDark ? 'dark' : 'light');
    els.themeBtn.textContent = isDark ? '☀️' : '🌙';
    sfxPop();
  });

  els.reactionBar.querySelectorAll('[data-emoji]').forEach(btn => {
    btn.addEventListener('click', () => socket.emit('room:react', btn.dataset.emoji));
  });
})();
