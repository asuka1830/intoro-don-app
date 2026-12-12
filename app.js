// =========================================================
// 1. Supabase 接続設定
// =========================================================
const SUPABASE_URL = 'https://utgjevcsnbkwlbiycrjj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV0Z2pldmNzbmJrd2xiaXljcmpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNjA4NzUsImV4cCI6MjExMTYzNjg3NX0.v9jSkZCFgBxcmp6VnydquTPplX6ZsT_QTXQ19jS8cmY';

// 未接続時の動作確認用フォールバック曲（Supabase接続時は自動でDB曲に差し替わります）
const FALLBACK_SONGS = [
  { id: 'f1', source: 'youtube', genre: 'vocaloid', title: 'メルト', artist: 'ryo (supercell)', sub_info: '初音ミク', year: 2007, youtube_id: 'o1jAMSQyVPc', start_sec: 0, difficulty: 'classic' },
  { id: 'f2', source: 'youtube', genre: 'vocaloid', title: '千本桜', artist: '黒うさP', sub_info: '初音ミク', year: 2011, youtube_id: 'shs0rAiwsGQ', start_sec: 0, difficulty: 'classic' },
  { id: 'f3', source: 'youtube', genre: 'vocaloid', title: 'マトリョシカ', artist: 'ハチ', sub_info: '初音ミク・GUMI', year: 2010, youtube_id: 'HOz-9FzIDf0', start_sec: 0, difficulty: 'classic' },
  { id: 'f4', source: 'youtube', genre: 'vocaloid', title: '六兆年と一夜物語', artist: 'kemu', sub_info: 'IA', year: 2012, youtube_id: 'Om3MTou2kPg', start_sec: 0, difficulty: 'classic' },
  { id: 'f5', source: 'youtube', genre: 'vocaloid', title: 'シャルル', artist: 'バルーン', sub_info: 'v flower', year: 2016, youtube_id: 'TA5OFS_xX0c', start_sec: 0, difficulty: 'classic' },
  { id: 'f6', source: 'youtube', genre: 'vocaloid', title: '砂の惑星', artist: 'ハチ', sub_info: '初音ミク', year: 2017, youtube_id: 'AS4q9yaWJkI', start_sec: 0, difficulty: 'classic' },
  { id: 'f7', source: 'youtube', genre: 'vocaloid', title: 'ヴァンパイア', artist: 'DECO*27', sub_info: '初音ミク', year: 2021, youtube_id: 'e1xCOsgWG0M', start_sec: 0, difficulty: 'classic' },
  { id: 'f8', source: 'youtube', genre: 'vocaloid', title: '神っぽいな', artist: 'ピノキオピー', sub_info: '初音ミク', year: 2021, youtube_id: 'EHBFKhLsuig', start_sec: 0, difficulty: 'classic' },
  { id: 'f9', source: 'youtube', genre: 'anison', title: '残酷な天使のテーゼ', artist: '高橋洋子', sub_info: '新世紀エヴァンゲリオン', year: 1995, youtube_id: 'o6wtDPVkKqI', start_sec: 0, difficulty: 'classic' },
  { id: 'f10', source: 'youtube', genre: 'anison', title: 'アイドル', artist: 'YOASOBI', sub_info: '【推しの子】', year: 2023, youtube_id: 'ZRtdQ81jPUQ', start_sec: 0, difficulty: 'classic' }
];

// =========================================================
// 2. アプリ状態管理
// =========================================================
const state = {
  mode: 'db', // 'db' | 'itunes'
  soundOn: true,
  dbSongs: [],
  itunesRawSongs: [],
  itunesFilteredSongs: [],

  // 設定値
  selectedGenre: 'all',
  selectedArtists: new Set(), // 空なら「すべて」（ラウドロック選択時のみ有効）
  selectedEras: new Set(['1980-2006', '2007-2011', '2012-2015', '2016-2019', '2020-2026']),
  selectedDiff: 'all',
  questionCount: 10,
  basePlaySec: 5,
  autoShowChoices: true,

  // クイズ進行
  questions: [],
  currentIndex: 0,
  score: 0,
  history: [],
  currentChoices: [],
  answered: false,
  hasPlayedCurrent: false,
  currentPlayLimitSec: 5,
  isListeningFull: false,

  // 再生制御
  ytReady: false,
  ytPlayer: null,
  playTimer: null,
  progressRaf: null,
  playStartedAt: 0,
  pendingYtSong: null
};

const $ = (id) => document.getElementById(id);
const audioEl = $('itunes-audio');

// =========================================================
// 3. 効果音（Web Audio API・外部ファイル不要）
// =========================================================
let audioCtx = null;

function ensureAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

function playSe(type) {
  if (!state.soundOn) return;
  ensureAudioCtx();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  if (type === 'correct') {
    [880, 1174.66].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      gain.gain.setValueAtTime(0.18, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.35);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.36);
    });
  } else if (type === 'wrong') {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(120, now + 0.32);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }
}

// =========================================================
// 4. YouTube IFrame API 初期化
// =========================================================
window.onYouTubeIframeAPIReady = function () {
  state.ytReady = true;
};

// キャッシュ等でAPIが先に読み込み済みだった場合の保険
if (window.YT && window.YT.Player) {
  state.ytReady = true;
}


function initYtPlayer() {
  if (state.ytPlayer || !window.YT || !window.YT.Player) return;
  state.ytPlayer = new YT.Player('yt-player', {
    width: '100%',
    height: '100%',
    playerVars: {
      playsinline: 1,
      rel: 0,
      modestbranding: 1,
      controls: 1,
      disablekb: 1
    },
    events: {
      onReady: () => {
        if (state.pendingYtSong) {
          const song = state.pendingYtSong;
          state.pendingYtSong = null;
          startYtPlayback(song, state.currentPlayLimitSec);
        }
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.PLAYING) {
          $('yt-eq').classList.add('playing');
          if (!state.isListeningFull) {
            $('yt-cover-text').textContent = `再生中...（${state.currentPlayLimitSec}秒）`;
            startPlaybackTimer(state.currentPlayLimitSec);
          }
        } else if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) {
          $('yt-eq').classList.remove('playing');
        }
      },
      onError: () => {
        stopAllPlayback();
        $('yt-cover-text').textContent = 'この動画は埋め込み再生不可でした（スキップしてください）';
      }
    }
  });
}

// =========================================================
// 5. Supabase データ読み込み（1000件超え対応）
// =========================================================
async function loadDbSongs() {
  const banner = $('db-status-banner');
  const isConfigured =
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('YOUR_SUPABASE') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');

  if (!isConfigured) {
    state.dbSongs = FALLBACK_SONGS;
    banner.className = 'status-banner warn';
    banner.textContent = `Supabase未設定のためテスト曲（${FALLBACK_SONGS.length}曲）で動作中`;
    rebuildGenreChips();
    updateArtistFilterUI();
    updateDbMatchCount();
    return;
  }

  try {
    const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const allRows = [];
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await client
        .from('quiz_songs')
        .select('id, genre, title, artist, sub_info, year, youtube_id, start_sec, difficulty')
        .eq('is_active', true)
        .range(from, from + pageSize - 1);

      if (error) throw error;
      if (!data || data.length === 0) break;

      allRows.push(...data);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    if (allRows.length === 0) {
      state.dbSongs = FALLBACK_SONGS;
      banner.className = 'status-banner warn';
      banner.textContent = 'DBに曲が未登録のため、サンプル曲（10曲）を表示しています。';
    } else {
      state.dbSongs = allRows.map((row) => ({
        ...row,
        source: 'youtube',
        start_sec: Number(row.start_sec) || 0
      }));
      banner.className = 'status-banner ok';
      banner.textContent = `Supabase接続OK：${state.dbSongs.length.toLocaleString()} 曲を読み込みました`;
    }
  } catch (err) {
    console.error(err);
    state.dbSongs = FALLBACK_SONGS;
    banner.className = 'status-banner error';
    banner.textContent = `DB読み込みエラー（サンプル曲で代用中）：${err.message}`;
  }

  rebuildGenreChips();
  updateArtistFilterUI();
  updateDbMatchCount();
}

function rebuildGenreChips() {
  const labelMap = { vocaloid: 'ボカロ', anison: 'アニソン', loudrock: 'ラウドロック', jpop: 'J-POP' };
  const genres = Array.from(new Set(state.dbSongs.map((s) => s.genre).filter(Boolean)));
  const container = $('db-genre-chips');
  container.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.className = `chip ${state.selectedGenre === 'all' ? 'active' : ''}`;
  allBtn.dataset.genre = 'all';
  allBtn.textContent = 'すべて';
  container.appendChild(allBtn);

  genres.forEach((g) => {
    const btn = document.createElement('button');
    btn.className = `chip ${state.selectedGenre === g ? 'active' : ''}`;
    btn.dataset.genre = g;
    btn.textContent = labelMap[g] || g;
    container.appendChild(btn);
  });
}

// ラウドロック選択時のみ表示されるアーティスト絞り込みUI
function updateArtistFilterUI() {
  const section = $('db-artist-section');
  const container = $('db-artist-chips');
  if (!section || !container) return;

  if (state.selectedGenre !== 'loudrock') {
    section.classList.add('hidden');
    state.selectedArtists.clear();
    return;
  }

  const counts = {};
  state.dbSongs
    .filter((s) => s.genre === 'loudrock')
    .forEach((s) => {
      const name = String(s.artist || '').trim();
      if (name) counts[name] = (counts[name] || 0) + 1;
    });

  const sortedArtists = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  container.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.className = `chip ${state.selectedArtists.size === 0 ? 'active' : ''}`;
  allBtn.dataset.artist = '__all__';
  allBtn.textContent = 'すべて';
  container.appendChild(allBtn);

  sortedArtists.forEach(([artist, cnt]) => {
    const btn = document.createElement('button');
    btn.className = `chip ${state.selectedArtists.has(artist) ? 'active' : ''}`;
    btn.dataset.artist = artist;
    btn.textContent = `${artist} (${cnt})`;
    container.appendChild(btn);
  });

  section.classList.remove('hidden');
}

function getFilteredDbSongs() {
  return state.dbSongs.filter((song) => {
    if (state.selectedGenre !== 'all' && song.genre !== state.selectedGenre) return false;
    if (
      state.selectedGenre === 'loudrock' &&
      state.selectedArtists.size > 0 &&
      !state.selectedArtists.has(String(song.artist || '').trim())
    ) {
      return false;
    }
    if (state.selectedDiff !== 'all' && song.difficulty !== state.selectedDiff) return false;

    if (state.selectedEras.size > 0) {
      const y = Number(song.year) || 0;
      let eraMatch = false;
      for (const range of state.selectedEras) {
        const [minY, maxY] = range.split('-').map(Number);
        if (y >= minY && y <= maxY) {
          eraMatch = true;
          break;
        }
      }
      // 年代全選択時は、1979年以前や年未設定(0)の曲もすべて含める
      if (!eraMatch && !(state.selectedEras.size === 5 && (y === 0 || y < 1980))) {
        return false;
      }
    }
    return true;
  });
}

function updateDbMatchCount() {
  const list = getFilteredDbSongs();
  $('db-match-count').textContent = `${list.length} 曲`;
  updateStartButton();
}

// =========================================================
// 6. iTunes Search API（/api/itunes 経由 ＋ フォールバック）
// =========================================================
async function searchItunes(term) {
  const statusEl = $('itunes-status');
  const trimmed = term.trim();
  if (!trimmed) {
    statusEl.textContent = '検索キーワードを入力してください。';
    return;
  }

  statusEl.textContent = `「${trimmed}」を検索中...`;
  $('btn-itunes-search').disabled = true;

  try {
    let data;
    try {
      const res = await fetch(`/api/itunes?term=${encodeURIComponent(trimmed)}&limit=150`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
    } catch {
      const directUrl =
        `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}` +
        `&country=JP&media=music&entity=song&lang=ja_jp&limit=150`;
      const res = await fetch(directUrl);
      data = await res.json();
    }

    const raw = (data.results || [])
      .filter((item) => item.previewUrl && item.trackName && item.artistName)
      .map((item) => ({
        id: `it_${item.trackId}`,
        source: 'itunes',
        genre: trimmed,
        title: item.trackName,
        artist: item.artistName,
        sub_info: item.collectionName || '',
        year: item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : 0,
        preview_url: item.previewUrl,
        artwork_url: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb')
      }));

    state.itunesRawSongs = raw;
    applyItunesFilters();
  } catch (err) {
    console.error(err);
    statusEl.textContent = '検索に失敗しました。電波状況を確認して再試行してください。';
    state.itunesRawSongs = [];
    state.itunesFilteredSongs = [];
    updateStartButton();
  } finally {
    $('btn-itunes-search').disabled = false;
  }
}

function normalizeTitleKey(title) {
  return title
    .toLowerCase()
    .replace(/[\(（\[【].*?[\)）\]】]/g, '')
    .replace(/\s+/g, '')
    .trim();
}

function applyItunesFilters() {
  const excludeJunk = $('chk-clean-filter').checked;
  const minY = Number($('itunes-year-min').value) || 0;
  const maxY = Number($('itunes-year-max').value) || 9999;

  const junkRegex = /off\s*vocal|instrumental|カラオケ|karaoke|tv\s*size|tvサイズ|short\s*ver|remix|オルゴール|ピアノ|piano\s*ver|piano\s*cover|covered\s*by|8bit/i;
  const seen = new Set();

  const filtered = [];
  for (const song of state.itunesRawSongs) {
    if (excludeJunk && junkRegex.test(song.title)) continue;
    if (song.year && (song.year < minY || song.year > maxY)) continue;

    const key = normalizeTitleKey(song.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    filtered.push(song);
  }

  state.itunesFilteredSongs = filtered;
  const statusEl = $('itunes-status');
  if (filtered.length >= 4) {
    statusEl.textContent = `ヒット：${filtered.length} 曲（4択クイズOK！スタートできます）`;
  } else if (state.itunesRawSongs.length > 0) {
    statusEl.textContent = `絞り込み後 ${filtered.length} 曲です（最低4曲必要。年代や除外設定を緩めてください）`;
  } else {
    statusEl.textContent = '該当する試聴曲が見つかりませんでした。別のキーワードを試してください。';
  }
  updateStartButton();
}

function updateStartButton() {
  const pool = state.mode === 'db' ? getFilteredDbSongs() : state.itunesFilteredSongs;
  const btn = $('btn-start-quiz');
  if (pool.length >= 4) {
    btn.disabled = false;
    const count = Math.min(state.questionCount, pool.length);
    btn.textContent = `クイズをスタート！（全 ${count} 問）`;
  } else {
    btn.disabled = true;
    btn.textContent = '4曲以上そろうとスタートできます';
  }
}

// =========================================================
// 7. クイズ進行・4択生成
// =========================================================
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function startQuiz() {
  ensureAudioCtx();
  const pool = state.mode === 'db' ? getFilteredDbSongs() : state.itunesFilteredSongs;
  if (pool.length < 4) return;

  const picked = shuffle(pool).slice(0, Math.min(state.questionCount, pool.length));
  state.questions = picked;
  state.currentIndex = 0;
  state.score = 0;
  state.history = [];

  showScreen('quiz');
  loadCurrentQuestion();
}

function buildChoices(correctSong) {
  const allPool = state.mode === 'db' ? state.dbSongs : state.itunesFilteredSongs;
  const candidates = allPool.filter((s) => s.id !== correctSong.id && s.title !== correctSong.title);

  // ラウドロックで特定バンド縛り中は、同バンド内の曲から優先してダミーを作成
  let baseList = candidates;
  if (state.mode === 'db' && state.selectedGenre === 'loudrock' && state.selectedArtists.size > 0) {
    const sameArtist = candidates.filter((s) => state.selectedArtists.has(String(s.artist || '').trim()));
    if (sameArtist.length >= 3) {
      baseList = sameArtist;
    }
  }

  if (baseList === candidates) {
    const sameGenre = candidates.filter((s) => s.genre === correctSong.genre);
    baseList = sameGenre.length >= 3 ? sameGenre : candidates;
  }

  const scored = baseList.map((s) => ({
    song: s,
    dist: Math.abs((Number(s.year) || 2015) - (Number(correctSong.year) || 2015)) + Math.random() * 4
  }));
  scored.sort((a, b) => a.dist - b.dist);

  const dummies = shuffle(scored.slice(0, 10)).slice(0, 3).map((x) => x.song);
  return shuffle([correctSong, ...dummies]);
}

function loadCurrentQuestion() {
  stopAllPlayback();

  const song = state.questions[state.currentIndex];
  state.answered = false;
  state.hasPlayedCurrent = false;
  state.isListeningFull = false;
  state.currentPlayLimitSec = state.basePlaySec;
  state.currentChoices = buildChoices(song);

  $('quiz-progress').textContent = `Q ${state.currentIndex + 1} / ${state.questions.length}`;
  $('quiz-score').textContent = `正解 ${state.score}`;
  $('quiz-source-badge').textContent = song.source === 'youtube' ? '🎬 YouTube' : '🎵 iTunes';

  $('play-progress-bar').style.width = '0%';
  $('btn-play').textContent = '▶ イントロ再生';
  $('btn-extend').disabled = true;
  $('btn-skip').disabled = false;

  $('answer-panel').classList.add('hidden');
  $('choices-grid').classList.add('hidden');
  $('choices-gate').classList.add('hidden');

  if (song.source === 'youtube') {
    $('yt-stage').classList.remove('hidden');
    $('itunes-stage').classList.add('hidden');
    $('yt-cover').classList.remove('hidden');
    $('yt-eq').classList.remove('playing');
    $('yt-cover-text').textContent = '再生ボタンを押してイントロを流す';
    if (state.ytReady && !state.ytPlayer) initYtPlayer();
  } else {
    $('yt-stage').classList.add('hidden');
    $('itunes-stage').classList.remove('hidden');
    $('itunes-cover').classList.remove('hidden');
    $('itunes-eq').classList.remove('playing');
    $('itunes-artwork').src = song.artwork_url || '';
    $('itunes-artwork').classList.add('blurred');
    $('itunes-cover-text').textContent = '再生ボタンを押して曲を流す';
  }

  renderChoices();
}

function renderChoices() {
  const grid = $('choices-grid');
  grid.innerHTML = '';
  const labels = ['A', 'B', 'C', 'D'];

  state.currentChoices.forEach((song, idx) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.dataset.songId = String(song.id);
    btn.innerHTML = `
      <span class="choice-label">${labels[idx]}</span>
      <span class="choice-body">
        <span class="choice-title">${escapeHtml(song.title)}</span>
        <span class="choice-sub">${escapeHtml(song.artist)}</span>
      </span>
    `;
    btn.addEventListener('click', () => handleAnswer(song));
    grid.appendChild(btn);
  });
}

function revealChoicesArea() {
  if (state.answered) return;
  $('choices-gate').classList.add('hidden');
  $('choices-grid').classList.remove('hidden');
}

// =========================================================
// 8. 再生エンジン（YouTube / HTML5 Audio 共通制御）
// =========================================================
function playCurrentSong(limitSec, isFull = false) {
  const song = state.questions[state.currentIndex];
  if (!song) return;

  stopAllPlayback();
  state.currentPlayLimitSec = limitSec;
  state.isListeningFull = isFull;
  state.hasPlayedCurrent = true;
  $('btn-extend').disabled = state.answered;
  $('btn-play').textContent = '↻ もう1回聴く';

  if (song.source === 'youtube') {
    startYtPlayback(song, limitSec);
  } else {
    startItunesPlayback(song, limitSec, isFull);
  }
}

function startYtPlayback(song, limitSec) {
  if (!state.ytPlayer || typeof state.ytPlayer.loadVideoById !== 'function') {
    state.pendingYtSong = song;
    $('yt-cover-text').textContent = 'プレイヤー準備中...';
    if (state.ytReady) initYtPlayer();
    return;
  }

  if (!state.isListeningFull) {
    $('yt-cover-text').textContent = '読み込み中...';
  }
  state.ytPlayer.loadVideoById({
    videoId: song.youtube_id,
    startSeconds: song.start_sec || 0
  });
}

function startItunesPlayback(song, limitSec, isFull) {
  audioEl.src = song.preview_url;
  audioEl.currentTime = 0;

  if (!isFull) {
    $('itunes-cover-text').textContent = '読み込み中...';
  }

  audioEl.play().then(() => {
    $('itunes-eq').classList.add('playing');
    if (!isFull) {
      $('itunes-cover-text').textContent = `再生中...（${limitSec}秒）`;
      startPlaybackTimer(limitSec);
    }
  }).catch(() => {
    $('itunes-cover-text').textContent = '再生できませんでした（もう一度タップ）';
  });
}

function startPlaybackTimer(durationSec) {
  clearTimers();
  const durationMs = durationSec * 1000;
  state.playStartedAt = performance.now();

  const tick = () => {
    const elapsed = performance.now() - state.playStartedAt;
    const pct = Math.min(100, (elapsed / durationMs) * 100);
    $('play-progress-bar').style.width = `${pct}%`;

    if (elapsed < durationMs) {
      state.progressRaf = requestAnimationFrame(tick);
    }
  };
  state.progressRaf = requestAnimationFrame(tick);

  state.playTimer = setTimeout(() => {
    pausePlayback();
    $('play-progress-bar').style.width = '100%';
    $('yt-cover-text').textContent = '再生終了！答えを選んでください';
    $('itunes-cover-text').textContent = '再生終了！答えを選んでください';

    if (!state.answered) {
      if (state.autoShowChoices) {
        revealChoicesArea();
      } else {
        $('choices-gate').classList.remove('hidden');
      }
    }
  }, durationMs);
}

function clearTimers() {
  if (state.playTimer) {
    clearTimeout(state.playTimer);
    state.playTimer = null;
  }
  if (state.progressRaf) {
    cancelAnimationFrame(state.progressRaf);
    state.progressRaf = null;
  }
}

function pausePlayback() {
  clearTimers();
  $('yt-eq').classList.remove('playing');
  $('itunes-eq').classList.remove('playing');

  try {
    if (state.ytPlayer && typeof state.ytPlayer.pauseVideo === 'function') {
      state.ytPlayer.pauseVideo();
    }
  } catch {}

  audioEl.pause();
}

function stopAllPlayback() {
  pausePlayback();
  $('play-progress-bar').style.width = '0%';
}

// =========================================================
// 9. 回答判定・正解発表・リザルト
// =========================================================
function handleAnswer(selectedSong) {
  if (state.answered) return;
  state.answered = true;
  pausePlayback();

  const correctSong = state.questions[state.currentIndex];
  const isCorrect = selectedSong && selectedSong.id === correctSong.id;
  const isSkip = !selectedSong;

  if (isCorrect) {
    state.score += 1;
    playSe('correct');
  } else if (!isSkip) {
    playSe('wrong');
  }

  state.history.push({ song: correctSong, isCorrect, isSkip });
  $('quiz-score').textContent = `正解 ${state.score}`;

  // 4択の色付け
  $('choices-grid').classList.remove('hidden');
  $('choices-gate').classList.add('hidden');
  document.querySelectorAll('#choices-grid .choice-btn').forEach((btn) => {
    btn.disabled = true;
    const id = btn.dataset.songId;
    if (id === String(correctSong.id)) {
      btn.classList.add('correct');
    } else if (selectedSong && id === String(selectedSong.id)) {
      btn.classList.add('wrong');
    } else {
      btn.classList.add('dimmed');
    }
  });

  // メディアカバー解除（MVや鮮明ジャケットを公開）
  if (correctSong.source === 'youtube') {
    $('yt-cover').classList.add('hidden');
  } else {
    $('itunes-cover').classList.add('hidden');
    $('itunes-artwork').classList.remove('blurred');
  }

  // 正解パネル表示
  const verdict = $('answer-verdict');
  if (isCorrect) {
    verdict.textContent = '⭕ 正解！';
    verdict.className = 'verdict correct';
  } else if (isSkip) {
    verdict.textContent = '⏭ スキップ（正解発表）';
    verdict.className = 'verdict skip';
  } else {
    verdict.textContent = '❌ 残念！';
    verdict.className = 'verdict wrong';
  }

  $('answer-title').textContent = correctSong.title;
  $('answer-artist').textContent = `${correctSong.artist}${correctSong.year ? `（${correctSong.year}年）` : ''}`;
  $('answer-sub').textContent = correctSong.sub_info || '';
  $('btn-next').textContent =
    state.currentIndex + 1 >= state.questions.length ? '結果を見る 🏆' : '次の問題へ →';
  $('btn-extend').disabled = true;
  $('btn-skip').disabled = true;
  $('answer-panel').classList.remove('hidden');
}

function showResult() {
  stopAllPlayback();
  showScreen('result');

  const total = state.questions.length;
  const rate = total > 0 ? state.score / total : 0;
  $('result-score').textContent = state.score;
  $('result-total').textContent = `/ ${total}`;

  let comment = 'ナイスチャレンジ！もう1回いきますか？';
  if (rate === 1) comment = '全問正解！イントロマスター確定です🔥';
  else if (rate >= 0.8) comment = 'すごい！かなりのガチ勢ですね✨';
  else if (rate >= 0.5) comment = 'いい調子！飲み会が盛り上がりますね🍻';
  $('result-comment').textContent = comment;

  const list = $('result-history');
  list.innerHTML = '';
  state.history.forEach((item, idx) => {
    const li = document.createElement('li');
    li.className = 'history-item';
    const mark = item.isCorrect ? '⭕' : item.isSkip ? '⏭' : '❌';
    li.innerHTML = `
      <span class="history-mark">${mark}</span>
      <div class="history-info">
        <div class="history-title">${idx + 1}. ${escapeHtml(item.song.title)}</div>
        <div class="history-sub">${escapeHtml(item.song.artist)}${item.song.year ? ` / ${item.song.year}年` : ''}</div>
      </div>
    `;
    list.appendChild(li);
  });
}

// =========================================================
// 10. 画面遷移・イベント登録
// =========================================================
function showScreen(name) {
  ['setup', 'quiz', 'result'].forEach((s) => {
    $(`screen-${s}`).classList.toggle('active', s === name);
  });
  $('btn-home').classList.toggle('hidden', name === 'setup');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function bindEvents() {
  // モードタブ切替
  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.mode = tab.dataset.mode;
      document.querySelectorAll('.mode-tab').forEach((t) => t.classList.toggle('active', t === tab));
      $('panel-db').classList.toggle('active', state.mode === 'db');
      $('panel-itunes').classList.toggle('active', state.mode === 'itunes');
      updateStartButton();
    });
  });

  // DBジャンル選択（動的生成のため委譲）
  $('db-genre-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.selectedGenre = btn.dataset.genre;
    state.selectedArtists.clear();
    $('db-genre-chips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === btn));
    updateArtistFilterUI();
    updateDbMatchCount();
  });

  // DBアーティスト選択（ラウドロック専用・複数選択）
  const artistChipsEl = $('db-artist-chips');
  if (artistChipsEl) {
    artistChipsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const artist = btn.dataset.artist;
      if (artist === '__all__') {
        state.selectedArtists.clear();
      } else if (state.selectedArtists.has(artist)) {
        state.selectedArtists.delete(artist);
      } else {
        state.selectedArtists.add(artist);
      }
      updateArtistFilterUI();
      updateDbMatchCount();
    });
  }

  // DB年代（複数選択）
  $('db-era-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const era = btn.dataset.era;
    if (state.selectedEras.has(era)) {
      if (state.selectedEras.size > 1) {
        state.selectedEras.delete(era);
        btn.classList.remove('active');
      }
    } else {
      state.selectedEras.add(era);
      btn.classList.add('active');
    }
    updateDbMatchCount();
  });

  // DB難易度
  $('db-diff-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.selectedDiff = btn.dataset.diff;
    $('db-diff-chips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === btn));
    updateDbMatchCount();
  });

  // iTunes検索
  $('btn-itunes-search').addEventListener('click', () => searchItunes($('itunes-keyword').value));
  $('itunes-keyword').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchItunes($('itunes-keyword').value);
  });

  $('itunes-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    $('itunes-presets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === btn));
    const term = btn.dataset.term;
    $('itunes-keyword').value = term;
    searchItunes(term);
  });

  $('chk-clean-filter').addEventListener('change', applyItunesFilters);
  $('itunes-year-min').addEventListener('change', applyItunesFilters);
  $('itunes-year-max').addEventListener('change', applyItunesFilters);

  // 問題数・再生秒数
  $('q-count-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.questionCount = Number(btn.dataset.val);
    $('q-count-chips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === btn));
    updateStartButton();
  });

  $('play-sec-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.basePlaySec = Number(btn.dataset.val);
    $('play-sec-chips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === btn));
  });

  $('chk-auto-choices').addEventListener('change', (e) => {
    state.autoShowChoices = e.target.checked;
  });

  // スタート・ヘッダー操作
  $('btn-start-quiz').addEventListener('click', startQuiz);

  $('btn-sound-toggle').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    $('btn-sound-toggle').textContent = state.soundOn ? '🔊' : '🔇';
  });

  $('btn-home').addEventListener('click', () => {
    stopAllPlayback();
    showScreen('setup');
  });

  // クイズ内コントロール
  $('btn-play').addEventListener('click', () => {
    ensureAudioCtx();
    playCurrentSong(state.currentPlayLimitSec, false);
  });

  $('btn-extend').addEventListener('click', () => {
    if (state.answered) return;
    const nextSec = Math.min(state.currentPlayLimitSec + 3, 25);
    playCurrentSong(nextSec, false);
  });

  $('btn-skip').addEventListener('click', () => handleAnswer(null));
  $('btn-show-choices').addEventListener('click', revealChoicesArea);

  $('btn-listen-more').addEventListener('click', () => {
    const song = state.questions[state.currentIndex];
    if (!song) return;
    if (song.source === 'youtube') {
      state.isListeningFull = true;
      clearTimers();
      if (state.ytPlayer && typeof state.ytPlayer.playVideo === 'function') {
        state.ytPlayer.playVideo();
      }
    } else {
      playCurrentSong(30, true);
    }
  });

  $('btn-next').addEventListener('click', () => {
    if (state.currentIndex + 1 >= state.questions.length) {
      showResult();
    } else {
      state.currentIndex += 1;
      loadCurrentQuestion();
    }
  });

  // リザルト操作
  $('btn-retry').addEventListener('click', startQuiz);
  $('btn-back-setup').addEventListener('click', () => {
    stopAllPlayback();
    showScreen('setup');
  });

  audioEl.addEventListener('ended', () => {
    $('itunes-eq').classList.remove('playing');
  });
}

// 起動
bindEvents();
loadDbSongs();
