/* Cheese 汉语 — HSK study dashboard (PWA). Data: data/*.json built by pipeline/build.py */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const today = () => new Date().toLocaleDateString('sv');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const isHan = c => /[\u4e00-\u9fff]/.test(c);
const DAY = 864e5;

/* ---------------- data ---------------- */
let W = [], WM = {}, C = {}, G = [], R = [], META = {}, RADIX = {}, CMP = [], DICT = [], RIMG = {};
const TOPICS = { gia_dinh: '👪 Gia đình', con_nguoi: '🧑 Con người & nghề', hoc_tap: '🎓 Học tập', thoi_gian: '⏰ Thời gian', so_luong: '🔢 Số, lượng, tiền', an_uong: '🍜 Ăn uống', mua_sam: '🛍️ Mua sắm', giao_thong: '🚇 Giao thông & du lịch', dia_diem: '📍 Địa điểm & phương hướng', thoi_tiet: '🌦️ Thời tiết & thiên nhiên', suc_khoe: '🩺 Cơ thể & sức khỏe', so_thich: '⚽ Sở thích & giải trí', cong_viec: '💼 Công việc', nha_cua: '🏠 Nhà cửa & đồ vật', dong_vat: '🐼 Động – thực vật', le_tet: '🧧 Lễ tết & văn hóa', cam_xuc: '💗 Cảm xúc & thái độ', cong_nghe: '📱 Liên lạc & công nghệ', giao_tiep: '👋 Giao tiếp', hanh_dong: '🏃 Hành động hằng ngày', tinh_chat: '🎨 Tính chất & so sánh', ngu_phap: '🧩 Hư từ (ngữ pháp)' };
const POS = { n: 'Danh từ', v: 'Động từ', adj: 'Tính từ', adv: 'Phó từ', m: 'Lượng từ', pron: 'Đại từ', num: 'Số từ', prep: 'Giới từ', conj: 'Liên từ', part: 'Trợ từ', int: 'Thán từ', aux: 'Động từ năng nguyện', struct: 'Cấu trúc', phrase: 'Cụm từ', pn: 'Tên riêng' };
const LEVELS = ['Chưa học', 'Mới học', 'Đang nhớ', 'Khá', 'Vững', 'Thành thạo'];

/* ---------------- state ---------------- */
const KEY = 'cheese.v1';
const DEF = { srs: {}, log: {}, gram: {}, focus: [], wr: {}, dict: {}, sess: null, cfg: { newPerDay: 10, maxReview: 60, curLesson: 18, hsk4: true, rate: 0.85, voice: '' }, ts: 0 };
let S = load();
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? { ...DEF, ...s, cfg: { ...DEF.cfg, ...s.cfg } } : structuredClone(DEF); } catch { return structuredClone(DEF); } }
let dirty = false;
function save() { S.ts = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); dirty = true; }

/* ---------------- pinyin & tones ---------------- */
const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
const BASE = {}; for (const [b, m] of Object.entries(MARKS)) [...m].forEach((c, i) => BASE[c] = [b, i + 1]);
const toneOf = s => { for (const c of s.normalize('NFC')) if (BASE[c]) return BASE[c][1]; return 5; };
const plain = s => [...s.normalize('NFC')].map(c => BASE[c] ? BASE[c][0] : c).join('');
const toneless = s => plain(s).toLowerCase().replace(/ü/g, 'v').replace(/[^a-z]/g, '');
function retone(syl, t) {
  const p = plain(syl); if (t === 5) return p;
  let i = p.search(/[ae]/); if (i < 0) i = p.indexOf('ou'); if (i < 0) { for (let k = p.length - 1; k >= 0; k--) if ('iouü'.includes(p[k])) { i = k; break; } }
  if (i < 0) return p; return p.slice(0, i) + MARKS[p[i]][t - 1] + p.slice(i + 1);
}
const syls = w => (w.w.includes('…') || !w.syl) ? [w.py] : w.syl;
const pyHTML = w => `<span class="pyc" data-act="peek">${syls(w).map(s => `<span class="t${toneOf(s)}">${esc(s)}</span>`).join('')}</span>`;

/* ---------------- speech ---------------- */
let VOICE = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter(v => /^(zh[-_]CN|cmn)/i.test(v.lang));
  VOICE = vs.find(v => v.name === S.cfg.voice) || vs.find(v => /Tingting|Ting-Ting|Yu-shu|Lili|Meijia/i.test(v.name) && /CN/i.test(v.lang)) || vs[0] || null;
  return vs;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function say(text, rate) {
  if (!('speechSynthesis' in window)) return toast('Thiết bị không hỗ trợ đọc');
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/…/g, '，'));
  u.lang = 'zh-CN'; if (VOICE) u.voice = VOICE; u.rate = rate || S.cfg.rate; speechSynthesis.speak(u);
}
function lcs(a, b) { const d = Array(b.length + 1).fill(0); for (let i = 1; i <= a.length; i++) { let p = 0; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = a[i - 1] === b[j - 1] ? p + 1 : Math.max(d[j], d[j - 1]); p = t; } } return d[b.length]; }
const hanOnly = s => [...s].filter(isHan).join('');

/* ---------------- SRS (FSRS-inspired) ---------------- */
const lvl = c => !c ? 0 : c.s < 1 ? 1 : c.s < 4 ? 2 : c.s < 14 ? 3 : c.s < 45 ? 4 : 5;
const level = w => lvl(S.srs[w]);
function grade(w, g) {
  const now = Date.now(); let c = S.srs[w];
  if (!c) c = { s: [0.15, 1, 3, 7][g - 1], d: 7.5 - g, r: 1, l: g === 1 ? 1 : 0 };
  else {
    const el = Math.max(0, (now - c.t) / DAY), Rt = Math.exp(Math.log(0.9) * el / c.s);
    c.r++;
    if (g === 1) { c.l++; c.s = Math.max(0.1, c.s * 0.3); }
    else { const f = { 2: 0.5, 3: 1.5, 4: 2.5 }[g] * (1 + (1 - Rt) * 1.5) * (11 - c.d) / 7; c.s = Math.min(400, c.s * (1 + f)); }
    c.d = Math.min(10, Math.max(1, c.d + (3 - g) * 0.7));
  }
  c.due = now + (g === 1 ? 10 * 60e3 : c.s * DAY); c.t = now; c.g = g; S.srs[w] = c;
  const L = logToday(); L.rev = (L.rev || 0) + 1; save();
}
function penalize(w) { const c = S.srs[w]; if (!c) return; c.s = Math.max(0.1, c.s * 0.7); c.d = Math.min(10, c.d + 0.5); c.due = Math.min(c.due, Date.now() + c.s * DAY); c.t = Date.now(); save(); }
function logToday() { return S.log[today()] || (S.log[today()] = { sec: 0, rev: 0, nw: 0 }); }

/* ---------------- activity timer ---------------- */
let lastAct = Date.now();
['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, () => lastAct = Date.now(), { passive: true }));
setInterval(() => {
  if (document.visibilityState === 'visible' && Date.now() - lastAct < 90e3) {
    logToday().sec++; if (logToday().sec % 15 === 0) save();
    const t = $('#sessTimer'); if (t) t.textContent = fmtMin(logToday().sec);
  }
}, 1000);
const fmtMin = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function streak() {
  let n = 0; const d = new Date(); if ((S.log[today()]?.sec || 0) < 600) d.setDate(d.getDate() - 1);
  for (; ;) { const k = d.toLocaleDateString('sv'); if ((S.log[k]?.sec || 0) >= 600) { n++; d.setDate(d.getDate() - 1); } else break; }
  return n;
}

/* ---------------- helpers on words ---------------- */
const inScope = w => w.hsk && w.hsk <= 3 || w.src.includes('tb') || w.src.includes('ho') || (S.cfg.hsk4 && w.hsk === 4);
function prio(w) {
  if (S.focus.includes(w.w)) return 0;
  const les = Math.min(...(w.les.length ? w.les : [99]), ...(w.hl && w.hl.length ? w.hl : [99]));
  if (les <= S.cfg.curLesson) return 1 + les / 100;
  if (w.src.includes('ho') || w.src.includes('tb')) return 1.5;
  if (w.hsk && w.hsk <= 3) return 2 + w.hsk / 10;
  return 3 + (w.hsk || 5) / 10;
}
function charsOf(w) { return [...w.w].filter(isHan); }
function related(w) {
  const cs = charsOf(w), rads = new Set(cs.map(c => C[c]?.rad).filter(Boolean)), phons = new Set(cs.map(c => C[c]?.phon).filter(Boolean));
  const same = [], rad = [], phon = [], topic = [];
  for (const x of W) {
    if (x === w) continue; const xc = charsOf(x);
    if (xc.some(c => cs.includes(c))) same.push(x);
    else if (xc.some(c => phons.has(C[c]?.phon) || phons.has(c))) phon.push(x);
    else if (xc.length === 1 && rads.has(C[xc[0]]?.rad)) rad.push(x);
    if (x.topic === w.topic && x.topic !== 'ngu_phap') topic.push(x);
  }
  const byLv = a => a.sort((a, b) => (a.hsk || 9) - (b.hsk || 9));
  return { same: byLv(same).slice(0, 14), phon: byLv(phon).slice(0, 10), rad: byLv(rad).slice(0, 12), topic: byLv(topic).slice(0, 12) };
}
function distractors(w, n = 3) {
  const pool = W.filter(x => x !== w && x.w.length === w.w.length && x.vi !== w.vi && inScope(x));
  const near = pool.filter(x => x.topic === w.topic || x.pos === w.pos || charsOf(x).some(c => w.w.includes(c)));
  const out = pick(near, n); if (out.length < n) out.push(...pick(pool.filter(x => !out.includes(x)), n - out.length)); return out;
}
const radInfo = r => RADIX[r] || null;

/* ---------------- UI infra ---------------- */
const view = $('#view');
let TAB = 'today';
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.add('hidden'), 2200); }
function modal(html) { $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden'); $('#modal .sheet').scrollTop = 0; }
function closeModal() { $('#modal').classList.add('hidden'); $('#modalBody').innerHTML = ''; }
$('#modalClose').onclick = closeModal; $('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); };
$('#btnSettings').onclick = () => openSettings();
$('#btnPy').onclick = () => ACT.togglePy();
function go(tab) { TAB = tab; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); speechSynthesis?.cancel(); RENDER[tab](); scrollTo(0, 0); }
const ACT = {};
document.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a, e); } });
ACT.say = a => say(a.dataset.t, a.dataset.r ? +a.dataset.r : undefined);
ACT.word = a => openWord(WM[a.dataset.w]);
ACT.unblur = a => a.classList.toggle('blur');
ACT.peek = (a, e) => { if (document.body.classList.contains('nopy')) { e.stopPropagation(); a.classList.toggle('peeked'); } else if (a.closest('[data-act="word"]')) ACT.word(a.closest('[data-act="word"]')); };
function applyPy() { document.body.classList.toggle('nopy', !!S.cfg.hidePy); const b = $('#btnPy'); if (b) { b.textContent = S.cfg.hidePy ? 'pīn' : 'pīn'; b.classList.toggle('off', !!S.cfg.hidePy); b.title = S.cfg.hidePy ? 'Đang ẩn pinyin – bấm để hiện' : 'Bấm để ẩn pinyin'; } }
ACT.togglePy = () => { S.cfg.hidePy = !S.cfg.hidePy; save(); applyPy(); toast(S.cfg.hidePy ? '🙈 Đã ẩn pinyin – chạm vào chỗ mờ để xem' : '👀 Hiện pinyin'); };
const sayBtn = (t, label = '🔊', r) => `<button class="btn sm ghost" data-act="say" data-t="${esc(t)}"${r ? ` data-r="${r}"` : ''}>${label}</button>`;
const chipW = x => `<span class="chip han" data-act="word" data-w="${esc(x.w)}">${esc(x.w)} <span class="tiny muted">${esc(x.vi.split(/[,;，]/)[0])}</span></span>`;
const relCell = x => `<button class="rcell" data-act="word" data-w="${esc(x.w)}"><span class="han rh">${esc(x.w)}</span><span class="rp pyx">${pyHTML(x)}</span><span class="rv">${esc(x.vi.split(/[,;，(]/)[0])}</span></button>`;
const relGrid = (title, list) => list.length ? `<div class="relsec"><div class="reltitle">${title}</div><div class="relgrid">${list.map(relCell).join('')}</div></div>` : '';
const cleanEn = s => (s || '').replace(/;?\s*CL:[^;]*/g, '').replace(/\[[^\]]*\]/g, '').replace(/\s*;\s*$/, '').trim();
let STROKES = null;
const strokeBundle = () => STROKES || (STROKES = fetch('data/strokes.json').then(r => r.ok ? r.json() : null).catch(() => null));
const loader = (ch, ok, err) => strokeBundle().then(b => b ? (b[ch] ? ok(b[ch]) : err()) : fetch(`data/strokes/${encodeURIComponent(ch)}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).then(ok)).catch(err);
const GRID = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cg stroke='%23d8b4b4' stroke-dasharray='3 3' stroke-width='.6'%3E%3Cline x1='0' y1='0' x2='100' y2='100'/%3E%3Cline x1='100' y1='0' x2='0' y2='100'/%3E%3Cline x1='50' y1='0' x2='50' y2='100'/%3E%3Cline x1='0' y1='50' x2='100' y2='50'/%3E%3C/g%3E%3C/svg%3E")`;
function writerBox(id, size) { return `<div class="box" id="${id}" style="width:${size}px;height:${size}px;background-image:${GRID};background-size:cover"></div>`; }
function animChars(container, chars, size = 96) {
  container.innerHTML = chars.map((c, i) => writerBox(`an${i}`, size)).join('');
  chars.forEach((c, i) => {
    const el = $(`#an${i}`, container);
    const hw = HanziWriter.create(el, c, { width: size, height: size, padding: 6, charDataLoader: loader, strokeAnimationSpeed: 1.1, delayBetweenStrokes: 180, showOutline: true, radicalColor: '#c8102e', onLoadCharDataError: () => { el.innerHTML = `<div class="mid center" style="line-height:${size}px">${c}</div>`; } });
    el.onclick = () => hw.animateCharacter();
    setTimeout(() => hw.animateCharacter(), 300 + i * 1400);
  });
}
function imgHTML(w, cls = 'wimg') { return w.img?.length ? `<img class="${cls}" loading="lazy" src="img/${w.img[0].f}" alt="${esc(w.w)}">` : ''; }
function decompHTML(w) {
  return `<div class="decomp">${charsOf(w).map(c => {
    const x = C[c] || {}; const ri = radInfo(x.rad);
    return `<div class="dc"><div class="row"><span class="mid">${c}</span><div class="grow"><b>${esc(x.hv || '')}</b> · ${esc(x.py || '')}<div class="small muted">${esc(x.vi || x.en || '')}</div></div></div>
    <div class="small">Bộ: <b class="han">${esc(x.rad || '?')}</b> ${esc(x.radVi || '')}${ri?.top50 ? ` <span class="chip tiny">Top ${ri.rank}</span>` : ''}${x.parts ? ` · <span class="han">${esc(x.parts)}</span>` : ''}${x.phon ? ` · âm gợi <b class="han">${esc(x.phon)}</b>` : ''}</div>
    ${x.story ? `<div class="small" style="margin-top:4px">💡 ${esc(x.story)}</div>` : ''}</div>`;
  }).join('')}</div>`;
}
function exHTML(w, hidePy) {
  if (!w.ex) return '';
  return `<div class="ex"><div class="zh">${esc(w.ex)} ${sayBtn(w.ex)}</div><div class="small pyline" data-act="peek">${esc(w.exPy)}</div><div class="small muted">${esc(w.exVi)}</div></div>`;
}
function mwHTML(w) {
  const m = (w.en || '').match(/CL:([^;]+)/); if (!m) return '';
  const mws = m[1].split(',').map(x => { const t = x.match(/(?:[^|\[]+\|)?([^\[|]+)\[([^\]]+)\]/); return t ? t[1].trim() : null; }).filter(Boolean).slice(0, 2);
  return mws.length ? `<span class="chip tiny" title="Lượng từ đi kèm">Lượng từ: <b class="han">${mws.map(esc).join(' / ')}</b></span>` : '';
}
function srcTags(w) {
  const t = [];
  if (w.hsk) t.push(`HSK${w.hsk === 7 ? '7-9' : w.hsk}`);
  if (w.pos) t.push(POS[w.pos] || w.pos);
  return t.map(x => `<span class="chip tiny">${esc(x)}</span>`).join('');
}
function fullCard(w, opts = {}) {
  const rel = related(w);
  return `<div class="center"><div class="big">${esc(w.w)}</div>
   <div class="py">${pyHTML(w)} ${sayBtn(w.w)} ${sayBtn(w.w, '🐢', 0.5)}</div>
   <div><b>${esc(w.hv)}</b> — ${esc(w.vi)}</div>${cleanEn(w.en) ? `<div class="small muted">🇬🇧 ${esc(cleanEn(w.en))}</div>` : ''}
   <div style="margin:6px 0">${srcTags(w)}${mwHTML(w)}</div>${imgHTML(w)}</div>
   <div id="anim" class="writer" style="margin:10px 0"></div>
   ${decompHTML(w)}
   ${w.tip ? `<div class="tip" style="margin-top:8px">🧠 ${esc(w.tip)}</div>` : ''}
   ${exHTML(w)}
   ${w.coll?.length ? `<div class="small">Cụm hay dùng: ${w.coll.map(c => `<span class="chip han" data-act="say" data-t="${esc(c)}">${esc(c)}</span>`).join('')}</div>` : ''}
   <div class="rel" style="margin-top:10px">
    ${relGrid('🔤 Cùng chữ', rel.same)}
    ${relGrid('🎵 Cùng âm gốc (hình thanh)', rel.phon)}
    ${relGrid('部 Cùng bộ', rel.rad)}
    ${!opts.short ? relGrid('🏷️ Cùng chủ đề ' + esc(TOPICS[w.topic] || ''), rel.topic) : ''}
   </div>`;
}
function openWord(w) {
  if (!w) return; const c = S.srs[w.w];
  modal(fullCard(w) + `<div class="card small" style="margin-top:10px">Mức nhớ: <span class="dot m${level(w.w)}"></span> ${LEVELS[level(w.w)]}${c ? ` · ôn ${c.r} lần · quên ${c.l} lần · lần tới: ${new Date(c.due).toLocaleDateString('vi')}` : ''}
   <div class="row" style="margin-top:8px"><button class="btn sm" data-act="focus" data-w="${esc(w.w)}">${S.focus.includes(w.w) ? '✓ Đã thêm vào hàng học' : '➕ Học từ này sớm'}</button></div></div>`);
  animChars($('#anim'), charsOf(w), 90);
}
ACT.focus = a => { const w = a.dataset.w; if (!S.focus.includes(w)) S.focus.push(w); save(); a.textContent = '✓ Đã thêm vào hàng học'; };


/* ---------------- cute bits ---------------- */
const MASCOT = (mood = 'smile') => `<svg class="mascot" viewBox="0 0 100 100" aria-hidden="true">
 <path d="M10 70 L50 18 L92 62 L92 86 Q92 90 88 90 L14 90 Q10 90 10 86 Z" fill="#ffd166" stroke="#f4b942" stroke-width="3" stroke-linejoin="round"/>
 <path d="M10 70 L92 62" stroke="#f4b942" stroke-width="3"/>
 <circle cx="30" cy="80" r="5" fill="#f4b942"/><circle cx="76" cy="76" r="4" fill="#f4b942"/><circle cx="62" cy="40" r="4" fill="#f4b942"/>
 <circle cx="38" cy="66" r="3.6" fill="#4a3b2f"/><circle cx="64" cy="64" r="3.6" fill="#4a3b2f"/>
 <circle cx="39.3" cy="64.8" r="1.2" fill="#fff"/><circle cx="65.3" cy="62.8" r="1.2" fill="#fff"/>
 <ellipse cx="30" cy="74" rx="5" ry="3" fill="#ff8fab" opacity=".7"/><ellipse cx="72" cy="72" rx="5" ry="3" fill="#ff8fab" opacity=".7"/>
 ${mood === 'wow' ? '<ellipse cx="51" cy="73" rx="4" ry="5" fill="#4a3b2f"/>' : '<path d="M45 71 Q51 77 57 70" stroke="#4a3b2f" stroke-width="2.6" fill="none" stroke-linecap="round"/>'}
 <text x="74" y="30" font-size="16" fill="#f06292" font-family="PingFang SC">汉</text></svg>`;
function greet() {
  const h = new Date().getHours(), n = streak(), sec = logToday().sec;
  const hi = h < 11 ? '早上好! Chào buổi sáng ☀️' : h < 14 ? '中午好! Trưa vui nha 🍜' : h < 18 ? '下午好! Chiều nay học chút nhé 🌸' : '晚上好! Tối thư giãn với 汉语 🌙';
  const sub = sec >= 1800 ? 'Hôm nay xong 30 phút rồi, giỏi quá! 太棒了 🎉' : n >= 3 ? `Chuỗi ${n} ngày liền 🔥 – đừng để đứt nha!` : sec > 0 ? `Còn ${Math.max(1, 30 - Math.floor(sec / 60))} phút nữa là đủ mục tiêu 💪` : 'Mỗi ngày 30 phút, HSK4 trong tầm tay 🧀';
  return `<div class="hero">${MASCOT(sec >= 1800 ? 'wow' : 'smile')}<div><div class="hi">${hi}</div><div class="sub">${sub}</div></div></div>`;
}
function confetti() {
  const c = document.createElement('div'); c.className = 'confetti';
  c.innerHTML = [...Array(28)].map(() => `<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * .8}s;animation-duration:${1.8 + Math.random() * 1.4}s">${['🧀', '🌸', '⭐', '🎉', '💖', '汉'][Math.random() * 6 | 0]}</i>`).join('');
  document.body.appendChild(c); setTimeout(() => c.remove(), 3500);
}
const CHEER = ['太棒了! Tuyệt quá!', '很好! Giỏi lắm!', '加油! Cố lên!', '对了! Đúng rồi!', '真厉害! Đỉnh ghê!'];
const cheer = () => toast(CHEER[Math.random() * CHEER.length | 0]);

/* ================= TODAY ================= */
const STAGES = [
  { k: 'review', n: 'Ôn tập SRS', m: 9, i: '🔁' }, { k: 'new', n: 'Từ mới', m: 9, i: '🌱' }, { k: 'write', n: 'Luyện viết', m: 6, i: '✍️' },
  { k: 'practice', n: 'Đọc, dịch & ngữ pháp', m: 6, i: '📖' }];
function buildSession() {
  const now = Date.now();
  const due = Object.entries(S.srs).filter(([w, c]) => c.due <= now + 3600e3 && WM[w]).sort((a, b) => a[1].due - b[1].due).slice(0, S.cfg.maxReview).map(([w]) => w);
  const cand = W.filter(w => inScope(w) && !S.srs[w.w]).sort((a, b) => prio(a) - prio(b)).slice(0, 80);
  const nl = [];
  if (cand.length) {
    const seed = cand[0]; const scored = cand.map((x, i) => [x, i - (x.topic === seed.topic ? 25 : 0) - (charsOf(x).some(c => seed.w.includes(c)) ? 30 : 0) - (Math.min(...x.les, 99) === Math.min(...seed.les, 99) ? 15 : 0)]);
    scored.sort((a, b) => a[1] - b[1]); nl.push(...scored.slice(0, S.cfg.newPerDay).map(x => x[0].w));
  }
  const weak = Object.entries(S.srs).filter(([w, c]) => c.g <= 2 && WM[w]).sort((a, b) => b[1].t - a[1].t).map(([w]) => w);
  const wl = [...new Set([...nl, ...weak].flatMap(w => charsOf(WM[w])).filter(c => (S.wr[c]?.ok || 0) < 3))].slice(0, 6);
  const practicePool = [...new Set([...nl, ...due.slice(0, 20)])];
  const pq = [];
  const types = ['read', 'tone', 'mean', 'order', 'read', 'listen'];
  shuffle(practicePool).slice(0, 12).forEach((w, i) => { const t = types[i % types.length]; if ((t === 'order' || t === 'read') && !WM[w].ex) pq.push({ t: 'mean', w }); else pq.push({ t, w }); });
  const gl = G.filter(g => (g.lesson || 99) <= S.cfg.curLesson || g.level <= 3).filter(g => !S.gram[g.id]?.ok).sort((a, b) => (S.gram[a.id]?.t || 0) - (S.gram[b.id]?.t || 0)).slice(0, 3);
  gl.forEach(g => pq.splice(Math.random() * pq.length | 0, 0, { t: 'gram', g: g.id }));
    return { date: today(), stage: 0, rq: due, ri: 0, rep: {}, nl, ni: 0, nq: null, wl, wi: 0, wround: 0, pq, pi: 0, startSec: logToday().sec, stat: { rev: 0, ok: 0, nw: 0, wr: 0, pr: 0, prOk: 0 } };
}
function sess() { if (!S.sess || S.sess.date !== today()) { S.sess = buildSession(); save(); } return S.sess; }

function renderToday() {
  const s = sess(); const L = logToday(); const now = Date.now();
  const dueN = Object.values(S.srs).filter(c => c.due <= now).length;
  const known = Object.values(S.srs).filter(c => c.s >= 4).length;
  const hskBar = [1, 2, 3, 4].map(l => { const ws = W.filter(w => w.hsk === l); const k = ws.filter(w => level(w.w) >= 3).length; return `<div class="small row"><span style="width:52px">HSK${l}</span><div class="bar grow"><i style="width:${(100 * k / ws.length).toFixed(1)}%"></i></div><span class="tiny muted" style="width:70px;text-align:right">${k}/${ws.length}</span></div>`; }).join('');
  const days = [...Array(56)].map((_, i) => { const d = new Date(now - (55 - i) * DAY).toLocaleDateString('sv'); const m = (S.log[d]?.sec || 0) / 60; return `<i title="${d}: ${m.toFixed(0)}′" class="${m >= 30 ? 'l3' : m >= 15 ? 'l2' : m > 0 ? 'l1' : ''}"></i>`; }).join('');
  const untouched = W.filter(w => inScope(w) && !S.srs[w.w]).length;
  view.innerHTML = greet() + `
   <div class="stats"><div class="stat"><b>🔥 ${streak()}</b><span>ngày liên tiếp</span></div><div class="stat"><b>⏱ ${Math.floor(L.sec / 60)}′</b><span>hôm nay / 30′</span></div>
   <div class="stat"><b>🔁 ${dueN}</b><span>từ cần ôn</span></div><div class="stat"><b>🌟 ${known}</b><span>từ nhớ vững</span></div></div>
   <div class="card" style="margin-top:12px"><div class="row"><h2 class="grow" style="margin:0">🧀 Phiên học hôm nay</h2><span class="muted small">⏱ <span id="sessTimer">${fmtMin(L.sec)}</span></span></div>
    <div class="bar" style="margin:8px 0"><i style="width:${Math.min(100, L.sec / 18)}%"></i></div>
    <div class="steps">${STAGES.map((st, i) => `<button class="step ${i === s.stage ? 'on' : ''} ${i < s.stage ? 'done' : ''}" data-act="stage" data-i="${i}"><b>${st.i} ${st.n}</b>${st.m}′ · ${stageCount(s, st.k)}</button>`).join('')}</div>
    <div id="stage"></div></div>
   <div class="grid g2">
    <div class="card"><h3>⚡ Sàng lọc nhanh</h3><div class="small muted">Bạn đã học tới HSK3 – còn <b>${untouched}</b> từ trong phạm vi chưa có trong SRS. Lướt nhanh: “Đã thuộc” sẽ được hệ thống kiểm tra lại sau 1 tuần, “Chưa chắc” vào hàng học.</div><button class="btn" style="margin-top:8px" data-act="triage">Bắt đầu 20 từ</button></div>
    <div class="card"><h3>🎯 Tiến độ theo HSK 3.0</h3>${hskBar}<div class="tiny muted" style="margin-top:6px">Tính các từ ở mức “Khá” trở lên.</div></div>
    <div class="card"><h3>📆 8 tuần gần nhất</h3><div class="heat">${days}</div><div class="tiny muted" style="margin-top:6px">Xanh đậm = ≥30′. Mục tiêu: không bỏ 2 ngày liền.</div></div>
   </div>`;
  renderStage();
}
function stageCount(s, k) { return { review: `${Math.min(s.ri, s.rq.length)}/${s.rq.length}`, new: `${s.ni}/${s.nl.length}`, write: `${s.wi}/${s.wl.length}`, practice: `${s.pi}/${s.pq.length}` }[k]; }
ACT.stage = a => { S.sess.stage = +a.dataset.i; save(); renderToday(); };
function nextStage() { const s = S.sess; s.stage = Math.min(STAGES.length, s.stage + 1); save(); renderToday(); $('#stage')?.scrollIntoView({ block: 'nearest' }); }
function renderStage() {
  const s = S.sess, el = $('#stage'); if (!el) return;
  if (s.stage >= STAGES.length) return stageDone(el);
  ({ review: stReview, new: stNew, write: stWrite, practice: stPractice })[STAGES[s.stage].k](el, s);
}
const skipBtn = `<button class="btn sm ghost" data-act="next">Bỏ qua chặng →</button>`;
ACT.next = () => nextStage();

/* --- 1. review --- */
function stReview(el, s) {
  const w = WM[s.rq[s.ri]];
  if (!w) { el.innerHTML = `<div class="flash"><div class="mid">✅</div><div>${s.rq.length ? 'Đã ôn xong các từ đến hạn!' : 'Hôm nay chưa có từ đến hạn – học từ mới nhé.'}</div><div><button class="btn pri" data-act="next">Tiếp: Từ mới →</button></div></div>`; return; }
  const c = S.srs[w.w]; const prod = c && lvl(c) >= 2 && (w.w.charCodeAt(0) + s.ri) % 3 === 0;
  el.innerHTML = `<div class="flash" id="fc">
    ${prod ? `<div class="muted small">Nhớ lại chữ Hán & pinyin:</div><div class="mid" style="font-family:inherit;font-size:28px">${esc(w.vi)}</div><div class="small muted">${esc(w.hv)}</div>${imgHTML(w)}`
      : `<div class="muted small">Đọc to, nhớ pinyin + nghĩa trước khi lật:</div><div class="big">${esc(w.w)}</div>`}
    <div id="back" class="hide"></div>
    <div><button class="btn pri" id="reveal" data-act="reveal">Lật thẻ (Space)</button></div></div>
    <div id="gr" class="grades hide">${['Quên', 'Khó', 'Nhớ', 'Dễ'].map((t, i) => `<button class="btn g${i + 1}" data-act="grade" data-g="${i + 1}">${t}<small>${['10 phút', ivl(w, 2), ivl(w, 3), ivl(w, 4)][i]}</small></button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><span class="tiny muted grow">${s.ri + 1}/${s.rq.length} · phím 1–4 để chấm</span>${skipBtn}</div>`;
}
function ivl(w, g) { const c = S.srs[w.w]; if (!c) return ''; const t = structuredClone(c); const el = Math.max(0, (Date.now() - t.t) / DAY), Rt = Math.exp(Math.log(0.9) * el / t.s); const f = { 2: 0.5, 3: 1.5, 4: 2.5 }[g] * (1 + (1 - Rt) * 1.5) * (11 - t.d) / 7; const d = Math.min(400, t.s * (1 + f)); return d < 1 ? `${Math.round(d * 24)} giờ` : `${Math.round(d)} ngày`; }
ACT.reveal = () => {
  const s = S.sess, w = WM[s.rq[s.ri]]; const b = $('#back'); if (!b || !b.classList.contains('hide')) return;
  b.innerHTML = `<div class="big">${esc(w.w)}</div><div class="py">${pyHTML(w)} ${sayBtn(w.w)}</div><div><b>${esc(w.hv)}</b> — ${esc(w.vi)}</div>${imgHTML(w)}${w.tip ? `<div class="tip">🧠 ${esc(w.tip)}</div>` : ''}${exHTML(w)}<div class="small"><a href="#" data-act="word" data-w="${esc(w.w)}">Xem chi tiết, bộ thủ & từ liên quan →</a></div>`;
  b.classList.remove('hide'); $('#reveal').classList.add('hide'); $('#gr').classList.remove('hide'); say(w.w);
};
ACT.grade = a => {
  const s = S.sess, w = s.rq[s.ri], g = +a.dataset.g; grade(w, g); s.stat.rev++; if (g > 1) s.stat.ok++;
  if (g === 1 && (s.rep[w] || 0) < 2) { s.rep[w] = (s.rep[w] || 0) + 1; s.rq.push(w); }
  s.ri++; save(); renderToday();
};

/* --- 2. new words --- */
function stNew(el, s) {
  if (!s.nl.length) { el.innerHTML = `<div class="flash"><div>Không còn từ mới trong phạm vi. 🎉 Bật HSK4 trong Cài đặt để học tiếp.</div><div><button class="btn pri" data-act="next">Tiếp →</button></div></div>`; return; }
  if (s.ni < s.nl.length) {
    const w = WM[s.nl[s.ni]];
    el.innerHTML = `<div class="tiny muted">Từ mới ${s.ni + 1}/${s.nl.length} · nhóm theo chủ đề/chữ chung để dễ liên tưởng</div>${fullCard(w, { short: true })}
     <div class="row" style="margin-top:10px"><button class="btn" data-act="newknown">Mình biết rồi</button><span class="grow"></span><button class="btn pri" data-act="newnext">Đã hiểu → Tiếp</button></div>`;
    animChars($('#anim'), charsOf(w), 90); say(w.w); return;
  }
  if (!s.nq) { s.nq = shuffle(s.nl.filter(w => !S.srs[w])); s.nqi = 0; save(); }
  const w = WM[s.nq[s.nqi]];
  if (!w) { el.innerHTML = `<div class="flash"><div class="mid">🌱</div><div>Xong ${s.nl.length} từ mới. Ngày mai hệ thống sẽ hỏi lại đúng lúc bạn sắp quên.</div><div><button class="btn pri" data-act="next">Tiếp: Luyện viết →</button></div></div>`; return; }
  const opts = shuffle([w, ...distractors(w)]);
  el.innerHTML = `<div class="tiny muted">Kiểm tra ngay (retrieval practice) · ${s.nqi + 1}/${s.nq.length}</div>
   <div class="flash" style="min-height:160px"><div style="font-size:24px"><b>${esc(w.vi)}</b></div><div class="muted small">${esc(w.hv)}</div>${imgHTML(w)}</div>
   <div class="opts">${opts.map(o => `<button class="opt han" data-act="nq" data-w="${esc(o.w)}">${esc(o.w)}</button>`).join('')}</div>`;
}
ACT.newnext = () => { S.sess.ni++; save(); renderToday(); };
ACT.newknown = () => { const s = S.sess; grade(s.nl[s.ni], 4); s.ni++; save(); renderToday(); };
ACT.nq = a => {
  const s = S.sess, w = s.nq[s.nqi], ok = a.dataset.w === w;
  document.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (b.dataset.w === w) b.classList.add('ok'); else if (b === a) b.classList.add('no'); });
  if (!S.srs[w] || S.srs[w].r === undefined) { }
  if (ok) { cheer(); if (!S.srs[w]) { grade(w, 3); s.stat.nw++; logToday().nw++; } }
  else { if (!S.srs[w]) { grade(w, 1); s.stat.nw++; logToday().nw++; } s.nq.push(w); }
  say(w); setTimeout(() => { s.nqi++; save(); renderToday(); }, ok ? 700 : 1600);
};

/* --- 3. writing --- */
let HW = null;
function stWrite(el, s) {
  const ch = s.wl[s.wi];
  if (!ch) { el.innerHTML = `<div class="flash"><div class="mid">✍️</div><div>Xong phần viết!</div><div><button class="btn pri" data-act="next">Tiếp: Dịch & ngữ cảnh →</button></div></div>`; return; }
  const x = C[ch] || {}; const ws = W.filter(w => w.w.includes(ch) && inScope(w)).slice(0, 5); const blind = s.wround === 1;
  el.innerHTML = `<div class="tiny muted">Chữ ${s.wi + 1}/${s.wl.length} · Vòng ${blind ? '2: viết mù (không có mẫu)' : '1: tô theo mẫu, đúng thứ tự nét'}</div>
   <div class="row" style="align-items:flex-start;gap:16px;margin-top:6px"><div class="writer">${writerBox('wbox', Math.min(300, innerWidth - 60))}</div>
   <div class="grow" style="min-width:200px"><div class="py">${esc(x.py || '')} ${sayBtn(ch)}</div><div><b>${esc(x.hv || '')}</b> — ${esc(x.vi || '')}</div>
   <div class="small">Bộ <b class="han">${esc(x.rad || '')}</b> ${esc(x.radVi || '')} ${x.parts ? '· <span class="han">' + esc(x.parts) + '</span>' : ''}</div>${x.story ? `<div class="tip small" style="margin-top:6px">💡 ${esc(x.story)}</div>` : ''}
   <div class="small" style="margin-top:6px">${ws.map(chipW).join('')}</div>
   <div class="row" style="margin-top:8px"><button class="btn sm" data-act="wanim">▶︎ Xem thứ tự nét</button><button class="btn sm" data-act="wretry">↺ Viết lại</button><button class="btn sm ghost" data-act="wskip">Chữ tiếp →</button></div><div id="wmsg" class="small" style="margin-top:6px"></div></div></div>
   <div class="row" style="margin-top:6px"><span class="grow"></span>${skipBtn}</div>`;
  const size = Math.min(300, innerWidth - 60);
  HW = HanziWriter.create('wbox', ch, { width: size, height: size, padding: 12, charDataLoader: loader, showCharacter: false, showOutline: !blind, showHintAfterMisses: blind ? 3 : 1, highlightOnComplete: true, drawingWidth: 26, onLoadCharDataError: () => { $('#wmsg').textContent = 'Chưa có dữ liệu nét cho chữ này.'; } });
  startQuiz(ch);
}
function startQuiz(ch) {
  const s = S.sess;
  HW.quiz({ onComplete: sum => {
    const m = sum.totalMistakes; S.wr[ch] = S.wr[ch] || { ok: 0, m: 0 }; S.wr[ch].m += m; if (s.wround === 1 && m <= 2) S.wr[ch].ok++; S.wr[ch].t = Date.now();
    $('#wmsg').innerHTML = m === 0 ? '🎉 Hoàn hảo!' : `Sai ${m} nét. ${m > 2 ? 'Xem lại thứ tự nét rồi viết lại nhé.' : 'Tốt!'}`;
    say(ch); setTimeout(() => { if (s.wround === 0) { s.wround = 1; } else { s.wround = 0; s.wi++; s.stat.wr++; } save(); renderToday(); }, 1300);
  } });
}
ACT.wanim = () => HW && HW.animateCharacter({ onComplete: () => startQuiz(S.sess.wl[S.sess.wi]) });
ACT.wretry = () => HW && startQuiz(S.sess.wl[S.sess.wi]);
ACT.wskip = () => { const s = S.sess; s.wround = 0; s.wi++; save(); renderToday(); };

/* --- 4. practice (interleaved) --- */
function stPractice(el, s) {
  const it = s.pq[s.pi];
  if (!it) { el.innerHTML = `<div class="flash"><div class="mid">🧩</div><div>Đúng ${s.stat.prOk}/${s.stat.pr}.</div><div><button class="btn pri" data-act="next">Hoàn thành phiên 🎉</button></div></div>`; return; }
  const head = `<div class="tiny muted">Bài ${s.pi + 1}/${s.pq.length} · trộn dạng bài (interleaving)</div>`;
  if (it.t === 'gram') {
    const g = G.find(x => x.id === it.g);
    el.innerHTML = head + `<div class="card gcard" style="margin-top:6px"><div class="small muted">Ngữ pháp HSK${g.level}${g.lesson ? ' · bài ' + g.lesson : ''}</div><h3 class="han">${esc(g.title)} <span class="muted small">${esc(g.title_vi)}</span></h3>
     <div style="font-size:18px">${esc(g.quiz.q)}</div><div id="ga" class="hide"><div class="ex"><div class="zh">${esc(g.quiz.a)} ${sayBtn(g.quiz.a)}</div></div><div class="form">${esc(g.form)}</div><div class="small">${esc(g.explain)}</div></div>
     <div class="row" style="margin-top:8px"><button class="btn" id="gshow" data-act="gshow">Xem đáp án</button><span class="grow"></span><button class="btn hide g1" id="gno" data-act="gres" data-ok="0">Chưa đúng</button><button class="btn hide g3" id="gyes" data-act="gres" data-ok="1">Mình làm đúng</button></div></div>`;
    return;
  }
  const w = WM[it.w];
  if (it.t === 'order') {
    const toks = tokens(w); it.tk = it.tk || shuffle(toks.map((t, i) => i)); it.ans = it.ans || [];
    el.innerHTML = head + `<div class="flash" style="min-height:120px"><div class="muted small">Sắp xếp thành câu tiếng Trung:</div><div style="font-size:20px"><b>${esc(w.exVi)}</b></div></div>
     <div class="tiles" id="ansT">${it.ans.map(i => `<button class="tile" data-act="untile" data-i="${i}">${esc(toks[i])}</button>`).join('')}</div>
     <div class="tiles" style="border:0">${it.tk.filter(i => !it.ans.includes(i)).map(i => `<button class="tile" data-act="tile" data-i="${i}">${esc(toks[i])}</button>`).join('')}</div><div id="fb" class="center"></div>`;
    if (it.ans.length === toks.length) checkOrder(w, toks, it);
    return;
  }
  let q, opts;
  if (it.t === 'listen') { q = `<div class="muted small">Nghe và chọn chữ đúng</div><div><button class="btn pri" data-act="say" data-t="${esc(w.w)}">🔊 Nghe</button> ${sayBtn(w.w, '🐢', 0.5)}</div>`; opts = shuffle([w, ...distractors(w)]).map(o => ({ v: o.w, l: o.w, han: 1 })); setTimeout(() => say(w.w), 250); }
  else if (it.t === 'tone') {
    const sy = syls(w); const right = sy.join(''); const set = new Set([right]); let guard = 0;
    while (set.size < 4 && guard++ < 40) { const k = Math.random() * sy.length | 0; const t = 1 + (Math.random() * 4 | 0); set.add(sy.map((x, i) => i === k ? retone(x, t) : x).join('')); }
    q = `<div class="muted small">Chọn pinyin đúng (thanh điệu!)</div><div class="big">${esc(w.w)}</div>`; opts = shuffle([...set]).map(v => ({ v, l: v, ok: v === right }));
    it.right = right;
  } else if (it.t === 'read') {
    const others = pick(W.filter(x => x.ex && x !== w && x.exVi && inScope(x)), 3);
    q = `<div class="muted small">Đọc hiểu: câu này nghĩa là gì? (không có pinyin)</div><div class="han" style="font-size:28px;line-height:1.5">${esc(w.ex)}</div>`;
    opts = shuffle([w, ...others]).map(o => ({ v: o.w, l: o.exVi })); it.right = w.w;
  } else { q = `<div class="muted small">Chữ nào nghĩa là:</div><div style="font-size:24px"><b>${esc(w.vi)}</b></div>`; opts = shuffle([w, ...distractors(w)]).map(o => ({ v: o.w, l: o.w, han: 1 })); }
  el.innerHTML = head + `<div class="flash" style="min-height:150px">${q}</div><div class="opts">${opts.map(o => `<button class="opt ${o.han ? 'han' : ''}" data-act="pans" data-v="${esc(o.v)}">${esc(o.l)}</button>`).join('')}</div><div id="fb"></div>`;
}
function tokens(w) {
  const s = w.ex.replace(/[。！？!?，,、]/g, ''); const i = s.indexOf(w.w); const chunk = t => t.match(/.{1,2}/gu) || [];
  return i < 0 ? chunk(s) : [...chunk(s.slice(0, i)), w.w, ...chunk(s.slice(i + w.w.length))];
}
ACT.tile = a => { const it = S.sess.pq[S.sess.pi]; it.ans.push(+a.dataset.i); renderStage(); };
ACT.untile = a => { const it = S.sess.pq[S.sess.pi]; if (it.done) return; it.ans = it.ans.filter(i => i !== +a.dataset.i); renderStage(); };
function checkOrder(w, toks, it) {
  if (it.done) return; it.done = 1; const s = S.sess; const ok = it.ans.map(i => toks[i]).join('') === toks.join('');
  s.stat.pr++; if (ok) s.stat.prOk++; else penalize(w.w);
  $('#fb').innerHTML = `<div class="ex" style="text-align:left"><div class="zh">${ok ? '✅' : '❌'} ${esc(w.ex)} ${sayBtn(w.ex)}</div><div class="small">${esc(w.exPy)}</div></div><button class="btn pri" data-act="pnext">Tiếp →</button>`; say(w.ex);
}
ACT.pans = a => {
  const s = S.sess, it = s.pq[s.pi], w = WM[it.w]; const right = it.t === 'tone' ? it.right : w.w;
  const isRead = it.t === 'read'; const ok = a.dataset.v === right;
  document.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (b.dataset.v === right) b.classList.add('ok'); else if (b === a) b.classList.add('no'); });
  s.stat.pr++; if (ok) { s.stat.prOk++; cheer(); } else penalize(w.w);
  $('#fb').innerHTML = isRead ? `<div class="ex" style="margin-top:10px"><div class="zh">${esc(w.ex)} ${sayBtn(w.ex)}</div><div class="small">${esc(w.exPy)}</div><div class="small muted">${esc(w.exVi)}</div><div class="small">Từ khoá: <b class="han">${esc(w.w)}</b> ${pyHTML(w)} — ${esc(w.vi)}</div></div><div class="center"><button class="btn pri" data-act="pnext">Tiếp →</button></div>` : `<div class="center" style="margin-top:10px"><div><b class="han" style="font-size:22px">${esc(w.w)}</b> ${pyHTML(w)} — ${esc(w.vi)}</div><button class="btn pri" style="margin-top:8px" data-act="pnext">Tiếp →</button></div>`; if (!isRead) say(w.w); save();
};
ACT.pnext = () => { S.sess.pi++; save(); renderToday(); };
ACT.gshow = () => { $('#ga').classList.remove('hide'); $('#gshow').classList.add('hide'); $('#gno').classList.remove('hide'); $('#gyes').classList.remove('hide'); };
ACT.gres = a => { const s = S.sess, it = s.pq[s.pi]; const ok = a.dataset.ok === '1'; S.gram[it.g] = { ...(S.gram[it.g] || {}), t: Date.now(), n: (S.gram[it.g]?.n || 0) + (ok ? 1 : 0) }; if ((S.gram[it.g].n || 0) >= 2) S.gram[it.g].ok = 1; s.stat.pr++; if (ok) s.stat.prOk++; s.pi++; save(); renderToday(); };

function stageDone(el) {
  const s = S.sess, L = logToday(); const mins = Math.round((L.sec - s.startSec) / 60);
  if (!s.cele) { s.cele = 1; save(); confetti(); }
  el.innerHTML = `<div class="flash">${MASCOT('wow').replace('class="mascot"', 'class="mascot happy"')}<h3>Hoàn thành phiên hôm nay! 太棒了 🎉</h3>
   <div class="small">Ôn ${s.stat.rev} thẻ (nhớ ${s.stat.ok}) · ${s.stat.nw} từ mới · viết ${s.stat.wr} chữ · luyện tập đúng ${s.stat.prOk}/${s.stat.pr} · ${mins}′</div>
   <div class="tip small">Mẹo “hiệu ứng ngủ”: trước khi ngủ lướt lại 2 phút các từ mới hôm nay – não củng cố trí nhớ trong giấc ngủ.</div>
   <div class="row" style="justify-content:center"><button class="btn" data-act="more" data-k="review">+ Ôn thêm 20 thẻ</button><button class="btn" data-act="more" data-k="new">+ 5 từ mới</button><button class="btn" data-act="more" data-k="write">+ Viết thêm</button></div></div>`;
}
ACT.more = a => {
  const s = S.sess, k = a.dataset.k, now = Date.now();
  if (k === 'review') { s.rq.push(...Object.entries(S.srs).filter(([w]) => WM[w]).sort((x, y) => (x[1].due - now) / x[1].s - (y[1].due - now) / y[1].s).slice(0, 20).map(([w]) => w)); s.stage = 0; }
  if (k === 'new') { const cand = W.filter(w => inScope(w) && !S.srs[w.w] && !s.nl.includes(w.w)).sort((a, b) => prio(a) - prio(b)).slice(0, 5).map(w => w.w); s.nl.push(...cand); s.nq = null; s.stage = 1; }
  if (k === 'write') { const cs = Object.keys(S.srs).flatMap(w => WM[w] ? charsOf(WM[w]) : []).filter(c => (S.wr[c]?.ok || 0) < 2); s.wl.push(...pick([...new Set(cs)], 5)); s.stage = 2; }
  save(); renderToday();
};

/* --- triage --- */
let TRI = null;
ACT.triage = () => { TRI = { list: W.filter(w => inScope(w) && !S.srs[w.w]).sort((a, b) => prio(a) - prio(b)).slice(0, 20).map(w => w.w), i: 0, k: 0 }; triage(); };
function triage() {
  const w = WM[TRI.list[TRI.i]];
  if (!w) { modal(`<div class="flash"><div class="mid">⚡</div><div>Đã sàng lọc ${TRI.list.length} từ (${TRI.k} từ đã thuộc).</div><button class="btn pri" data-act="triage">20 từ nữa</button></div>`); S.sess = null; return; }
  modal(`<div class="tiny muted">${TRI.i + 1}/${TRI.list.length} · Thành thật: chỉ chọn “Đã thuộc” nếu bạn nói ngay được pinyin + nghĩa</div>
   <div class="flash"><div class="big">${esc(w.w)}</div><div id="trb" class="blur" data-act="unblur"><div class="py">${pyHTML(w)}</div><div>${esc(w.vi)}</div></div></div>
   <div class="grades" style="grid-template-columns:repeat(3,1fr)"><button class="btn g1" data-act="tri" data-g="0">Chưa biết</button><button class="btn g2" data-act="tri" data-g="2">Chưa chắc</button><button class="btn g4" data-act="tri" data-g="4">Đã thuộc</button></div>`);
}
ACT.tri = a => { const g = +a.dataset.g, w = TRI.list[TRI.i]; if (g === 4) { grade(w, 4); TRI.k++; } else if (g === 2) { S.focus.push(w); save(); } TRI.i++; triage(); };

/* ================= VOCAB ================= */
let VS = { q: '', scope: 'all', by: 'topic', hide: false };
function vocabList() {
  const q = VS.q.trim().toLowerCase(), qt = toneless(q);
  return W.filter(w => {
    if (VS.scope === 'tb' && !w.src.includes('tb')) return false;
    if (VS.scope === 'ho' && !w.src.includes('ho')) return false;
    if (/^h\d$/.test(VS.scope) && w.hsk !== +VS.scope[1]) return false;
    if (VS.scope === 'focus' && !S.focus.includes(w.w)) return false;
    if (VS.scope === 'all' && !inScope(w)) return false;
    if (!q) return true;
    return w.w.includes(q) || (qt && toneless(w.py).startsWith(qt)) || w.vi.toLowerCase().includes(q) || w.hv.includes(q);
  });
}
function groups(list) {
  const G = new Map(); const add = (k, label, w, sort) => { if (!G.has(k)) G.set(k, { label, ws: [], sort }); G.get(k).ws.push(w); };
  for (const w of list) {
    if (VS.by === 'topic') add(w.topic, TOPICS[w.topic] || 'Khác', w, Object.keys(TOPICS).indexOf(w.topic));
    else if (VS.by === 'pos') add(w.pos, POS[w.pos] || 'Khác', w, Object.keys(POS).indexOf(w.pos));
    else if (VS.by === 'az') { const k = toneless(w.py)[0]?.toUpperCase() || '#'; add(k, k, w, k.charCodeAt(0)); }
    else if (VS.by === 'lv') { const l = level(w.w); const lap = (S.srs[w.w]?.l || 0) >= 2; add(lap ? 'lap' : l, lap ? '⚠️ Hay quên (≥2 lần)' : `<span class="dot m${l}"></span> ${LEVELS[l]}`, w, lap ? -1 : l); }
    else if (VS.by === 'lesson') { const ks = [...w.les.map(l => 'tb' + l), ...(w.hl || []).map(l => 'ho' + l)]; if (!ks.length) ks.push('none'); for (const k of new Set(ks)) add(k, k === 'none' ? 'Ngoài giáo trình' : (k.startsWith('tb') ? '📘 Giáo trình bài ' : '📄 Tài liệu thầy bài ') + k.slice(2), w, k === 'none' ? 999 : +k.slice(2) + (k.startsWith('ho') ? 0.5 : 0)); }
    else if (VS.by === 'rad') { for (const r of new Set(charsOf(w).map(c => C[c]?.rad).filter(Boolean))) { const ri = radInfo(r); add(r, `<span class="han" style="font-size:20px">${esc(r)}</span> ${esc(C[charsOf(w).find(c => C[c]?.rad === r)]?.radVi || ri?.vi || '')}${ri?.top50 ? ' <span class="chip tiny">Top ' + ri.rank + '</span>' : ''}`, w, 0); } }
  }
  let arr = [...G.entries()];
  if (VS.by === 'rad') arr.sort((a, b) => b[1].ws.length - a[1].ws.length); else arr.sort((a, b) => a[1].sort - b[1].sort);
  arr.forEach(([, g]) => g.ws.sort((a, b) => VS.by === 'az' ? toneless(a.py).localeCompare(toneless(b.py)) || toneOf(a.py) - toneOf(b.py) : prio(a) - prio(b)));
  return arr;
}
const wrow = w => `<div class="wrow" data-act="word" data-w="${esc(w.w)}"><div class="h">${esc(w.w)}</div><div class="m"><div>${pyHTML(w)} <span class="tiny muted">${esc(w.hv)}</span></div><div class="${VS.hide ? 'blur' : ''}">${esc(w.vi)}</div></div><div class="right"><span class="dot m${level(w.w)}"></span><div class="tiny muted">${w.hsk ? 'HSK' + w.hsk : ''}</div></div></div>`;
function renderVocab() {
  const scopes = [['all', 'Phạm vi học'], ['tb', '📘 Giáo trình'], ['ho', '📄 Tài liệu thầy'], ['h1', 'HSK1'], ['h2', 'HSK2'], ['h3', 'HSK3'], ['h4', 'HSK4'], ['focus', '⭐ Hàng học']];
  const bys = [['rad', 'Bộ thủ'], ['topic', 'Chủ đề'], ['pos', 'Từ loại'], ['az', 'Pinyin A–Z'], ['lv', 'Mức ghi nhớ'], ['lesson', 'Bài học']];
  view.innerHTML = `<div class="card"><input type="search" id="vq" placeholder="Tìm chữ Hán, pinyin (không dấu), nghĩa, Hán Việt…" value="${esc(VS.q)}">
   <div style="margin-top:8px">${scopes.map(([k, l]) => `<span class="chip ${VS.scope === k ? 'on' : ''}" data-act="vscope" data-k="${k}">${l}</span>`).join('')}</div>
   <div class="row" style="margin-top:6px"><span class="small muted">Sắp xếp theo:</span>${bys.map(([k, l]) => `<span class="chip ${VS.by === k ? 'on' : ''}" data-act="vby" data-k="${k}">${l}</span>`).join('')}</div>
   <label class="small row" style="margin-top:6px"><input type="checkbox" id="vhide" ${VS.hide ? 'checked' : ''}> Che nghĩa để tự kiểm tra (chạm để hiện)</label></div><div id="vg"></div>`;
  $('#vq').oninput = e => { VS.q = e.target.value; clearTimeout(VS.t); VS.t = setTimeout(drawGroups, 200); };
  $('#vhide').onchange = e => { VS.hide = e.target.checked; drawGroups(); };
  drawGroups();
}
function drawGroups() {
  const list = vocabList(), gs = groups(list); const el = $('#vg');
  el.innerHTML = `<div class="small muted" style="margin:0 4px 6px">${list.length} từ · ${gs.length} nhóm</div>` + gs.map(([k, g], i) => `<details class="grp" data-i="${i}" ${gs.length <= 2 || (VS.q && i < 3) ? 'open' : ''}><summary>${g.label}<span class="cnt">${g.ws.length} · ${g.ws.filter(w => level(w.w) >= 3).length} vững</span></summary><div class="list"></div></details>`).join('');
  el.querySelectorAll('details').forEach(d => { const fill = () => { const L = d.querySelector('.list'); if (!L.children.length) L.innerHTML = gs[+d.dataset.i][1].ws.map(wrow).join(''); }; if (d.open) fill(); d.addEventListener('toggle', fill); });
  el.onclick = e => { const b = e.target.closest('.blur'); if (b) { e.stopPropagation(); b.classList.remove('blur'); } };
}
ACT.vscope = a => { VS.scope = a.dataset.k; renderVocab(); };
ACT.vby = a => { VS.by = a.dataset.k; renderVocab(); };

/* ================= GRAMMAR ================= */
let GS = { lv: 0, q: '', les: 0, view: 'list' };
const exRow = e => `<div class="ex"><div class="zh">${esc(e.zh)} ${sayBtn(e.zh)}</div><div class="small pyline" data-act="peek">${esc(e.py)}</div><div class="small muted">${esc(e.vi)}</div></div>`;
function renderGrammar() {
  const q = GS.q.toLowerCase();
  const okN = G.filter(g => S.gram[g.id]?.ok).length;
  const head = `<div class="card"><div class="row"><h2 class="grow" style="margin:0">🧩 Ngữ pháp HSK 1–3</h2><span class="small muted">${okN}/${G.length} đã nắm</span></div>
   <div class="seg" style="margin-top:10px">${[['list', '📚 Theo bài'], ['cmp', '⚖️ Phân biệt dễ nhầm'], ['drill', '🏋️ Luyện tập']].map(([k, l]) => `<button class="${GS.view === k ? 'on' : ''}" data-act="gview" data-k="${k}">${l}</button>`).join('')}</div>`;
  if (GS.view === 'cmp') { view.innerHTML = head + `<div class="small muted" style="margin-top:8px">${CMP.length} bảng so sánh các cấu trúc hay nhầm. Mỗi bảng có bài luyện riêng.</div></div>` + CMP.map(cmpCard).join(''); return; }
  if (GS.view === 'drill') { view.innerHTML = head + `</div><div id="gdrill"></div>`; drillMenu(); return; }
  const list = G.filter(g => (!GS.lv || g.level === GS.lv) && (!GS.les || g.lesson === GS.les) && (!q || (g.title + g.title_vi + g.form + g.explain + (g.detail || '') + g.ex.map(e => e.zh + e.vi).join('')).toLowerCase().includes(q)));
  const cats = [...new Set(list.map(g => g.cat))];
  const lessons = [...new Set(G.map(g => g.lesson).filter(Boolean))].sort((a, b) => a - b);
  view.innerHTML = head + `<input type="search" id="gq" placeholder="Tìm: 比, 了, bổ ngữ, so sánh…" value="${esc(GS.q)}" style="margin-top:10px">
   <div style="margin-top:8px">${[0, 1, 2, 3].map(l => `<span class="chip ${GS.lv === l ? 'on' : ''}" data-act="glv" data-l="${l}">${l ? 'HSK' + l : 'Tất cả'}</span>`).join('')}
   <select id="gles" style="width:auto;display:inline-block;margin-left:6px"><option value="0">Mọi bài giáo trình</option>${lessons.map(l => `<option value="${l}" ${GS.les === l ? 'selected' : ''}>Giáo trình bài ${l}</option>`).join('')}</select></div></div>
   ${cats.map(c => { const gs = list.filter(g => g.cat === c); return `<details class="grp" ${GS.q || GS.les || cats.length < 3 ? 'open' : ''}><summary>${esc(c)}<span class="cnt">${gs.length}</span></summary>${gs.map(gCard).join('')}</details>`; }).join('')}`;
  $('#gq').oninput = e => { GS.q = e.target.value; clearTimeout(GS.t); GS.t = setTimeout(() => { renderGrammar(); $('#gq').focus(); }, 300); };
  $('#gles').onchange = e => { GS.les = +e.target.value; renderGrammar(); };
}
ACT.gview = a => { GS.view = a.dataset.k; renderGrammar(); };
function gCard(g) {
  const ok = S.gram[g.id]?.ok; const cmps = CMP.filter(c => (c.related || []).includes(g.id));
  return `<div class="card gcard" style="margin:8px 0"><div class="row"><b class="han" style="font-size:18px">${esc(g.title)}</b><span class="grow">${esc(g.title_vi)}</span><span class="chip tiny">HSK${g.level}</span>${g.lesson ? `<span class="chip tiny">Bài ${g.lesson}</span>` : ''}</div>
   <div class="form">${esc(g.form)}</div><div class="small">${esc(g.explain)}</div>
   ${g.ex.map(exRow).join('')}
   <details class="more"><summary>📖 Xem chi tiết, lỗi hay gặp & bài tập</summary>
    ${g.visual ? VISUAL[g.visual]?.() || '' : ''}
    ${g.detail ? `<div class="small" style="margin:8px 0;white-space:pre-line">${esc(g.detail)}</div>` : ''}
    ${g.forms?.length ? `<div class="ftable">${g.forms.map(f => `<div class="han fcell">${esc(f.f)}</div><div class="small">${esc(f.note)}</div>`).join('')}</div>` : ''}
    ${g.mistakes?.length ? `<div class="reltitle" style="margin-top:10px">⚠️ Lỗi người Việt hay mắc</div>${g.mistakes.map(m => `<div class="mist"><div class="han bad">✗ ${esc(m.wrong.replace(/^\*/, ''))}</div><div class="han good">✓ ${esc(m.right)}</div><div class="tiny muted">${esc(m.why)}</div></div>`).join('')}` : ''}
    ${g.more_ex?.length ? `<div class="reltitle" style="margin-top:10px">➕ Thêm ví dụ</div>${g.more_ex.map(exRow).join('')}` : ''}
    ${cmps.length ? `<div class="small" style="margin-top:8px">⚖️ Xem bảng phân biệt: ${cmps.map(c => `<span class="chip" data-act="opencmp" data-id="${c.id}">${esc(c.title)}</span>`).join('')}</div>` : ''}
    ${g.drills?.length ? `<div class="center" style="margin-top:10px"><button class="btn pri" data-act="gdrill" data-id="${g.id}">🏋️ Làm ${g.drills.length} bài tập</button></div>` : ''}
   </details>
   <div class="right" style="margin-top:6px"><button class="btn sm ${ok ? 'g3' : ''}" data-act="gok" data-id="${g.id}">${ok ? '✓ Đã nắm' : 'Đánh dấu đã nắm'}</button></div></div>`;
}
function cmpCard(c) {
  return `<details class="grp cmp"><summary><span class="han">${esc(c.title)}</span> <span class="muted small" style="font-weight:600">${esc(c.title_vi || '')}</span><span class="cnt">HSK${c.level || ''}</span></summary>
   <div class="small" style="margin-bottom:8px">${esc(c.intro)}</div>
   ${/方位/.test(c.title) ? VISUAL.loc() : ''}${/趋向|来\/去/.test(c.title) ? VISUAL.dir() : ''}
   <div class="ctable">${c.rows.map(r => `<div class="crow"><div class="ck han">${esc(r.k)}</div><div><div class="han cform">${esc(r.form)}</div><div class="small">${esc(r.use)}</div>
    ${r.ex ? `<div class="ex" style="margin:6px 0"><div class="zh">${esc(r.ex.zh)} ${sayBtn(r.ex.zh)}</div><div class="small pyline" data-act="peek">${esc(r.ex.py)}</div><div class="small muted">${esc(r.ex.vi)}</div></div>` : ''}
    ${r.tip ? `<div class="tiny tipline">💡 ${esc(r.tip)}</div>` : ''}</div></div>`).join('')}</div>
   <div class="center" style="margin:10px 0"><button class="btn pri" data-act="cdrill" data-id="${c.id}">🏋️ Luyện ${c.drills.length} câu phân biệt</button></div></details>`;
}
ACT.opencmp = a => { const c = CMP.find(x => x.id === a.dataset.id); modal(cmpCard(c).replace('<details class="grp cmp">', '<details class="grp cmp" open>')); };

/* ---- visual aids ---- */
const VISUAL = {
  loc: () => `<div class="visual"><div class="reltitle">🧭 Sơ đồ phương vị (đặt SAU danh từ: 桌子上 = trên bàn)</div>
   <div class="locgrid">
    <div></div><div class="lc t">上边<small>shàngbian · trên</small></div><div></div>
    <div class="lc">左边<small>zuǒbian · trái</small></div>
    <div class="lbox"><div class="lin">里边<small>lǐbian · trong</small></div><div class="lout">外边 wàibian · ngoài</div><div class="lfront">前边 qiánbian · trước ⬇︎</div><div class="lback">后边 hòubian · sau ⬆︎</div></div>
    <div class="lc">右边<small>yòubian · phải</small></div>
    <div></div><div class="lc t">下边<small>xiàbian · dưới</small></div><div></div></div>
   <div class="compass"><span>北 běi<br>Bắc</span><span>西 xī Tây ✛ 东 dōng Đông</span><span>南 nán<br>Nam</span></div>
   <div class="tiny muted center">Thêm: 旁边 pángbiān bên cạnh · 中间 zhōngjiān ở giữa · 对面 duìmiàn đối diện. 边 = 面 (上面 = 上边).</div></div>`,
  dir: () => `<div class="visual"><div class="reltitle">🚶 Bổ ngữ xu hướng: 来 = lại gần người nói 🙋 · 去 = đi xa người nói</div>
   <div class="dirgrid">${[['上', 'shàng', 'lên', '⬆️'], ['下', 'xià', 'xuống', '⬇️'], ['进', 'jìn', 'vào', '➡️🚪'], ['出', 'chū', 'ra', '🚪➡️'], ['回', 'huí', 'về', '↩️'], ['过', 'guò', 'qua', '↔️'], ['起', 'qǐ', 'dậy/lên', '⤴️']].map(([c, p, v, i]) => `<div class="dcell"><div class="dicon">${i}</div><b class="han">${c}</b><span class="tiny">${p} · ${v}</span><div class="dpair han"><span class="lai">${c}来</span><span class="qu">${c}去</span></div></div>`).join('')}</div>
   <div class="dirdemo"><div>🙋 <b>Người nói ở trên lầu:</b> “你<b class="lai han">上来</b>吧！” (lên đây)</div><div>🙋 <b>Người nói ở dưới lầu:</b> “你<b class="qu han">上去</b>吧！” (lên đó)</div>
   <div class="tiny muted">Có tân ngữ chỉ nơi chốn: đặt giữa 2 phần → 走<b>进</b>教室<b>来</b> (không nói *走进来教室).</div></div></div>`,
};

/* ---- drills engine ---- */
let DR = null;
function drillMenu() {
  const el = $('#gdrill'); const weak = G.filter(g => g.drills?.length && !S.gram[g.id]?.ok);
  const cur = G.filter(g => g.drills?.length && (g.lesson || 99) <= S.cfg.curLesson);
  el.innerHTML = `<div class="grid g2">
   <div class="card"><h3>🎲 Trộn ngẫu nhiên</h3><div class="small muted">10 câu từ các điểm ngữ pháp chưa nắm vững.</div><button class="btn pri" style="margin-top:8px" data-act="drillmix" data-k="weak">Bắt đầu</button></div>
   <div class="card"><h3>📘 Theo giáo trình</h3><div class="small muted">10 câu trong các bài đã học (≤ bài ${S.cfg.curLesson}).</div><button class="btn pri" style="margin-top:8px" data-act="drillmix" data-k="cur">Bắt đầu</button></div>
   <div class="card"><h3>⚖️ Phân biệt dễ nhầm</h3><div class="small muted">10 câu từ các bảng 的地得, bổ ngữ, 了过着, phương vị…</div><button class="btn pri" style="margin-top:8px" data-act="drillmix" data-k="cmp">Bắt đầu</button></div>
   <div class="card"><h3>🧭 Phương vị & xu hướng</h3><div class="small muted">Luyện riêng 上下里外, 来/去, 进出回过起.</div><button class="btn pri" style="margin-top:8px" data-act="drillmix" data-k="space">Bắt đầu</button></div></div>
   <div class="small muted center">Còn ${weak.length} điểm chưa đánh dấu “đã nắm”. Trả lời đúng hết bài của 1 điểm 2 lần → tự đánh dấu.</div>`;
}
function startDrill(items, title) { DR = { items: shuffle(items).slice(0, 10), i: 0, ok: 0, title }; drawDrill(); }
ACT.gdrill = a => { const g = G.find(x => x.id === a.dataset.id); closeModal(); startDrillModal(g.drills.map(d => ({ ...d, gid: g.id })), g.title); };
ACT.cdrill = a => { const c = CMP.find(x => x.id === a.dataset.id); startDrillModal(c.drills.map(d => ({ ...d, cid: c.id })), c.title); };
function startDrillModal(items, title) { DR = { items: shuffle(items), i: 0, ok: 0, title, modal: true }; drawDrill(); }
ACT.drillmix = a => {
  const k = a.dataset.k; let pool = [];
  const fromG = gs => gs.flatMap(g => (g.drills || []).map(d => ({ ...d, gid: g.id })));
  if (k === 'weak') pool = fromG(G.filter(g => !S.gram[g.id]?.ok));
  if (k === 'cur') pool = fromG(G.filter(g => (g.lesson || 99) <= S.cfg.curLesson));
  if (k === 'cmp') pool = CMP.flatMap(c => c.drills.map(d => ({ ...d, cid: c.id })));
  if (k === 'space') pool = [...fromG(G.filter(g => g.visual)), ...CMP.filter(c => /方位|趋向/.test(c.title)).flatMap(c => c.drills.map(d => ({ ...d, cid: c.id })))];
  DR = { items: shuffle(pool).slice(0, 10), i: 0, ok: 0, title: a.closest('.card').querySelector('h3').textContent, modal: true }; drawDrill();
};
function drawDrill() {
  const d = DR.items[DR.i];
  const wrap = h => modal(`<div class="tiny muted">${esc(DR.title)} · câu ${Math.min(DR.i + 1, DR.items.length)}/${DR.items.length} · đúng ${DR.ok}</div><div class="bar" style="margin:6px 0 12px"><i style="width:${100 * DR.i / DR.items.length}%"></i></div>${h}`);
  if (!d) {
    if (DR.ok === DR.items.length) confetti();
    const gids = [...new Set(DR.items.map(x => x.gid).filter(Boolean))];
    gids.forEach(id => { const its = DR.items.filter(x => x.gid === id); if (its.every(x => x.res)) { S.gram[id] = { ...(S.gram[id] || {}), t: Date.now(), n: (S.gram[id]?.n || 0) + 1 }; if (S.gram[id].n >= 2) S.gram[id].ok = 1; } });
    save();
    return wrap(`<div class="flash">${MASCOT(DR.ok / DR.items.length >= .8 ? 'wow' : 'smile')}<h3>Đúng ${DR.ok}/${DR.items.length}</h3><div class="small">${DR.ok / DR.items.length >= .8 ? '太棒了! Nắm rất chắc 🎉' : 'Xem lại phần giải thích rồi luyện lại nhé 💪'}</div><button class="btn pri" data-act="drillagain">Luyện lại</button></div>`);
  }
  let body = '';
  if (d.t === 'choice') body = `<div class="dq han">${esc(d.q)}</div><div class="opts">${d.opts.map((o, i) => `<button class="opt han" data-act="dans" data-i="${i}">${esc(o)}</button>`).join('')}</div>`;
  else if (d.t === 'order') { d.pool = d.pool || shuffle(d.words.map((w, i) => i)); d.ans = d.ans || [];
    body = `<div class="small muted">Sắp xếp thành câu đúng${d.vi ? ': <b>' + esc(d.vi) + '</b>' : ''}</div><div class="tiles">${d.ans.map(i => `<button class="tile" data-act="dun" data-i="${i}">${esc(d.words[i])}</button>`).join('')}</div><div class="tiles" style="background:none">${d.pool.filter(i => !d.ans.includes(i)).map(i => `<button class="tile" data-act="dtile" data-i="${i}">${esc(d.words[i])}</button>`).join('')}</div>`; }
  else if (d.t === 'fix') body = `<div class="small muted">Câu sau có lỗi – hãy viết lại cho đúng:</div><div class="dq han bad">${esc(d.q.replace(/^\*/, ''))}</div><input type="text" id="dinp" lang="zh-CN" placeholder="Gõ câu đúng…" autocomplete="off"><div class="right" style="margin-top:8px"><button class="btn sm ghost" data-act="dreveal">Xem đáp án</button><button class="btn pri" data-act="dcheckt">Kiểm tra</button></div>`;
  else if (d.t === 'trans') body = `<div class="small muted">Dịch sang tiếng Trung:</div><div class="dq">${esc(d.q)}</div><input type="text" id="dinp" lang="zh-CN" placeholder="Gõ chữ Hán (bàn phím pinyin)…" autocomplete="off"><div class="right" style="margin-top:8px"><button class="btn sm ghost" data-act="dreveal">Xem đáp án</button><button class="btn pri" data-act="dcheckt">Kiểm tra</button></div>`;
  wrap(body + `<div id="dfbk" style="margin-top:10px"></div>`);
  if (d.t === 'order' && d.ans.length === d.words.length) { const ok = hanOnly(d.ans.map(i => d.words[i]).join('')) === hanOnly(d.a); drillResult(ok, d.a); }
}
const normZh = s => hanOnly(s.replace(/[，。！？、,.!?\s]/g, ''));
function drillResult(ok, ans, exp) {
  const d = DR.items[DR.i]; if (d.done) return; d.done = 1; d.res = ok; if (ok) { DR.ok++; cheer(); }
  $('#dfbk').innerHTML = `<div class="ex ${ok ? '' : 'wrong'}"><div class="zh">${ok ? '✅' : '❌'} ${esc(ans)} ${sayBtn(ans)}</div>${exp || d.exp ? `<div class="small">💡 ${esc(exp || d.exp)}</div>` : ''}</div><div class="center"><button class="btn pri" data-act="dnext">Tiếp →</button></div>`;
  document.querySelectorAll('#modalBody .opt,#modalBody .tile').forEach(b => b.disabled = true);
}
ACT.dans = a => { const d = DR.items[DR.i]; const ok = +a.dataset.i === d.a; document.querySelectorAll('#modalBody .opt').forEach((b, i) => { if (i === d.a) b.classList.add('ok'); else if (b === a) b.classList.add('no'); }); drillResult(ok, d.q.replace(/_{2,}|（\s*）|\(\s*\)/, d.opts[d.a])); };
ACT.dtile = a => { DR.items[DR.i].ans.push(+a.dataset.i); drawDrill(); };
ACT.dun = a => { const d = DR.items[DR.i]; if (d.done) return; d.ans = d.ans.filter(i => i !== +a.dataset.i); drawDrill(); };
ACT.dcheckt = () => { const d = DR.items[DR.i]; const v = normZh($('#dinp').value); const ok = [d.a, ...(d.alt || [])].some(x => normZh(x) === v); drillResult(ok, d.a); };
ACT.dreveal = () => drillResult(false, DR.items[DR.i].a);
ACT.dnext = () => { DR.i++; drawDrill(); };
ACT.drillagain = () => { DR.items.forEach(x => { delete x.done; delete x.res; delete x.ans; delete x.pool; }); DR = { ...DR, items: shuffle(DR.items), i: 0, ok: 0 }; drawDrill(); };
ACT.glv = a => { GS.lv = +a.dataset.l; renderGrammar(); };
ACT.gok = a => { const id = a.dataset.id; S.gram[id] = { ...(S.gram[id] || {}), ok: !S.gram[id]?.ok, t: Date.now() }; save(); a.outerHTML = `<button class="btn sm ${S.gram[id].ok ? 'g3' : ''}" data-act="gok" data-id="${id}">${S.gram[id].ok ? '✓ Đã nắm' : 'Đánh dấu đã nắm'}</button>`; };

/* ================= RADICALS ================= */
let RS = { top: true };
function radChars(r) { const ks = [r.r, ...(r.var || '').split(/[\s,、]+/)].filter(Boolean); return Object.keys(C).filter(c => ks.includes(C[c].rad)); }
function renderRadicals() {
  const list = RS.top ? R.filter(r => r.top50).sort((a, b) => a.rank - b.rank) : R;
  view.innerHTML = `<div class="card"><div class="row"><h2 class="grow" style="margin:0">Bộ thủ</h2>${['Top 50 phổ biến', 'Đủ 214 bộ'].map((l, i) => `<span class="chip ${RS.top === !i ? 'on' : ''}" data-act="rtop" data-v="${i ? 0 : 1}">${l}</span>`).join('')}</div>
   <div class="small muted" style="margin-top:6px">Bộ thủ = “mảnh ghép nghĩa”. Học 50 bộ đầu giúp đoán nghĩa ~70% chữ HSK. Số nhỏ = số chữ trong kho từ của bạn chứa bộ đó.</div></div>
   <div class="radgrid">${list.map(r => { const n = radChars(r).length; return `<div class="rad ${r.top50 ? 'top' : ''}" data-act="rad" data-n="${r.n}">${r.top50 ? `<span class="rk">${r.rank}</span>` : ''}<span class="mid">${esc(r.r)}</span>${r.var ? `<span class="tiny han">${esc(r.var)}</span>` : ''}<span class="tiny pyc" data-act="peek"><b>${esc(r.py)}</b></span><span class="tiny muted">${esc(r.hv)} · ${esc(r.vi)}</span><span class="tiny muted">${n} chữ</span></div>`; }).join('')}</div>`;
}
ACT.rtop = a => { RS.top = a.dataset.v === '1'; renderRadicals(); };
ACT.rad = a => {
  const r = R.find(x => x.n === +a.dataset.n); const cs = radChars(r); const ws = W.filter(w => charsOf(w).some(c => cs.includes(c)) && inScope(w)).sort((a, b) => (a.hsk || 9) - (b.hsk || 9)).slice(0, 36);
  const anc = RIMG[r.r] || [];
  modal(`<div class="center"><div class="big">${esc(r.r)} <span class="mid muted">${esc(r.var || '')}</span></div><div class="py">${esc(r.py)} · <b>${esc(r.hv)}</b> — ${esc(r.vi)}</div><div class="small muted">Bộ số ${r.n} · ${r.strokes} nét${r.top50 ? ' · Top ' + r.rank : ''}</div></div>
   ${anc.length ? `<div class="reltitle" style="margin-top:10px">🏺 Chữ cổ – nhìn ra hình gốc</div><div class="ancient">${anc.map(f => `<div class="anc"><div class="ancimg" style="background-image:url(&quot;${f.u}&quot;)"></div><span class="tiny">${esc(f.k)}</span></div>`).join('')}<div class="anc"><div class="ancnow han">${esc(r.r)}</div><span class="tiny">Hiện đại</span></div></div>` : ''}
   <div class="tip" style="margin:10px 0">💡 ${esc(r.tip)}</div><div id="anim" class="writer"></div>
   <div class="relsec"><div class="reltitle">🔤 Chữ trong kho từ của bạn (${cs.length})</div><div class="relgrid">${cs.map(c => `<button class="rcell" data-act="say" data-t="${c}"><span class="han rh">${c}</span><span class="rp pyc" data-act="peek">${esc(C[c].py || '')}</span><span class="rv">${esc(C[c].hv || '')}</span></button>`).join('')}</div></div>
   ${relGrid('📚 Từ vựng liên quan', ws)}
   <div class="tiny muted center" style="margin-top:8px">Chữ cổ: dữ liệu mở từ Dong Chinese (chinese-lexicon, ISC).</div>`);
  const anim = [r.r, ...(r.var || '').split(/\s+/)].filter(Boolean).slice(0, 2); animChars($('#anim'), anim, 90);
};
let SP = { mode: 'tone', item: null, score: [0, 0] };
function learnedPool() { const ks = Object.keys(S.srs).filter(w => WM[w]); return ks.length >= 20 ? ks.map(w => WM[w]) : W.filter(w => w.hsk && w.hsk <= 2); }
function renderSpeak() {
  const modes = [['tone', '🎵 Thanh điệu'], ['dict', '✍️ Nghe chép']];
  view.innerHTML = `<div class="card"><h2 style="margin:0 0 6px">Nghe – Viết</h2><div>${modes.map(([k, l]) => `<span class="chip ${SP.mode === k ? 'on' : ''}" data-act="spm" data-k="${k}">${l}</span>`).join('')}</div>
   <div class="small muted" style="margin-top:6px">Giọng đọc: ${esc(VOICE?.name || 'mặc định')}</div></div><div id="spv"></div>`;
  ({ tone: spTone, dict: spDict })[SP.mode]($('#spv'));
}
ACT.spm = a => { SP.mode = a.dataset.k; SP.item = null; renderSpeak(); };
function spTone(el) {
  const pool = learnedPool(); const w = SP.item || (SP.item = pick(pool.filter(x => x.w.length <= 2 && !x.w.includes('…')), 1)[0]);
  el.innerHTML = `<div class="card center"><div class="small muted">Nghe rồi chọn thanh điệu của từng âm tiết · đúng ${SP.score[0]}/${SP.score[1]}</div>
   <div style="margin:10px"><button class="btn pri" data-act="say" data-t="${esc(w.w)}">🔊 Nghe</button> ${sayBtn(w.w, '🐢', 0.5)}</div>
   ${syls(w).map((s, i) => `<div class="row" style="justify-content:center;margin:6px">Âm ${i + 1}: ${[1, 2, 3, 4, 5].map(t => `<button class="btn sm" data-act="tpick" data-i="${i}" data-t="${t}">${['ˉ 1', 'ˊ 2', 'ˇ 3', 'ˋ 4', '· nhẹ'][t - 1]}</button>`).join('')}</div>`).join('')}
   <div id="tfb" style="margin-top:8px"></div></div>`;
  SP.ans = []; setTimeout(() => say(w.w), 300);
}
ACT.tpick = a => {
  const w = SP.item, sy = syls(w); SP.ans[+a.dataset.i] = +a.dataset.t; a.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('g4', b === a));
  if (sy.every((_, i) => SP.ans[i])) {
    const ok = sy.every((s, i) => toneOf(s) === SP.ans[i]); SP.score[1]++; if (ok) SP.score[0]++;
    $('#tfb').innerHTML = `<div>${ok ? '✅' : '❌'} <b class="han" style="font-size:26px">${esc(w.w)}</b> ${pyHTML(w)} — ${esc(w.vi)}</div><button class="btn pri" style="margin-top:8px" data-act="tnext">Tiếp →</button>`;
  }
};
ACT.tnext = () => { SP.item = null; renderSpeak(); };
const DLV = ['', 'Cấp 1 · câu ngắn', 'Cấp 2 · câu đơn', 'Cấp 3 · có ngữ pháp', 'Cấp 4 · câu ghép', 'Cấp 5 · đoạn ngắn'];
function dictPool(lv) {
  if (lv === 0) return learnedPool().filter(w => w.ex).map(w => ({ zh: w.ex, py: w.exPy, vi: w.exVi, lv: 0 }));
  return DICT.filter(d => d.lv === lv);
}
function suggestLv() { const st = S.dict || {}; for (let l = 1; l <= 5; l++) { const x = st[l] || { n: 0, sum: 0 }; if (x.n < 5 || x.sum / x.n < 85) return l; } return 5; }
function spDict(el) {
  if (SP.lv === undefined) SP.lv = suggestLv();
  const it = SP.item || (SP.item = pick(dictPool(SP.lv), 1)[0]); const st = (S.dict || {})[SP.lv];
  el.innerHTML = `<div class="card"><div class="small muted">Nghe và gõ lại bằng chữ Hán. Điểm trung bình ≥85% sau 5 câu → nên lên cấp tiếp theo.</div>
   <div class="seg" style="margin:10px 0">${[0, 1, 2, 3, 4, 5].map(l => `<button class="${SP.lv === l ? 'on' : ''}" data-act="dlv" data-l="${l}">${l ? 'C' + l : '⭐ Từ đã học'}</button>`).join('')}</div>
   <div class="small"><b>${SP.lv ? DLV[SP.lv] : 'Câu ví dụ của các từ bạn đã học'}</b>${st ? ` · đã làm ${st.n} câu, TB ${Math.round(st.sum / st.n)}%` : ''}${it?.topic ? ` · chủ đề: ${esc(it.topic)}` : ''}</div>
   <div class="row" style="margin:10px 0"><button class="btn pri" data-act="say" data-t="${esc(it.zh)}">🔊 Nghe</button><button class="btn" data-act="say" data-t="${esc(it.zh)}" data-r="0.55">🐢 Chậm</button>${SP.lv >= 4 ? `<button class="btn" data-act="dseg">✂️ Nghe từng vế</button>` : ''}</div>
   <textarea id="dq" rows="${SP.lv >= 4 ? 3 : 2}" placeholder="Gõ câu bạn nghe được…" lang="zh-CN" autocomplete="off"></textarea><div class="row" style="margin-top:8px"><button class="btn" data-act="dhint">Gợi ý nghĩa</button><span class="grow"></span><button class="btn pri" data-act="dcheck">Kiểm tra</button></div><div id="dfb" style="margin-top:8px"></div></div>`;
  setTimeout(() => say(it.zh), 300);
}
ACT.dlv = a => { SP.lv = +a.dataset.l; SP.item = null; renderSpeak(); };
ACT.dseg = () => { const parts = SP.item.zh.split(/(?<=[，。！？；])/).filter(Boolean); let k = 0; const next = () => { if (k >= parts.length) return; const u = new SpeechSynthesisUtterance(parts[k++]); u.lang = 'zh-CN'; if (VOICE) u.voice = VOICE; u.rate = S.cfg.rate * 0.9; u.onend = () => setTimeout(next, 900); speechSynthesis.speak(u); }; speechSynthesis.cancel(); next(); };
ACT.dhint = () => { $('#dfb').innerHTML = `<div class="small muted">💡 ${esc(SP.item.vi)}</div>`; };
ACT.dcheck = () => {
  const it = SP.item, t = hanOnly(it.zh), a = hanOnly($('#dq').value); const pct = Math.round(100 * lcs([...t], [...a]) / Math.max(t.length, 1));
  if (SP.lv) { S.dict = S.dict || {}; const x = S.dict[SP.lv] || (S.dict[SP.lv] = { n: 0, sum: 0 }); x.n++; x.sum += pct; save(); }
  if (pct >= 90) cheer();
  const up = SP.lv && SP.lv < 5 && S.dict[SP.lv].n >= 5 && S.dict[SP.lv].sum / S.dict[SP.lv].n >= 85;
  $('#dfb').innerHTML = `<div class="ex"><div class="zh">${[...t].map(c => a.includes(c) ? c : `<span style="color:var(--bad);text-decoration:underline">${c}</span>`).join('')}</div><div class="small pyline" data-act="peek">${esc(it.py)}</div><div class="small muted">${esc(it.vi)}</div></div><b>${pct}%</b> <button class="btn pri sm" data-act="tnext">Câu khác →</button>${up ? ` <button class="btn sm g3" data-act="dlv" data-l="${SP.lv + 1}">⬆️ Lên cấp ${SP.lv + 1}</button>` : ''}`;
};
/* ================= SETTINGS & SYNC ================= */
function openSettings() {
  const vs = 'speechSynthesis' in window ? pickVoice() : [];
  modal(`<h2>Cài đặt</h2>
   <div class="card"><h3>Học tập</h3>
    <label class="small">Từ mới mỗi ngày: <b id="npdv">${S.cfg.newPerDay}</b><input type="range" min="3" max="25" value="${S.cfg.newPerDay}" id="npd" style="width:100%"></label>
    <label class="small">Bài giáo trình/tài liệu đang học tới: <input type="number" id="cl" min="1" max="60" value="${S.cfg.curLesson}"></label>
    <label class="small row" style="margin-top:6px"><input type="checkbox" id="h4" ${S.cfg.hsk4 ? 'checked' : ''}> Bao gồm từ HSK4 (học sau khi hết HSK1–3 & giáo trình)</label>
    <label class="small">Tốc độ đọc: <b id="rtv">${S.cfg.rate}</b><input type="range" min="0.5" max="1.2" step="0.05" value="${S.cfg.rate}" id="rt" style="width:100%"></label>
    <label class="small">Giọng đọc: <select id="vc"><option value="">Tự động</option>${vs.map(v => `<option ${v.name === S.cfg.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
    <div class="tiny muted">iPhone/iPad: Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói › Tiếng Trung để tải giọng “Tingting (Nâng cao)” cho phát âm hay hơn.</div>
    <button class="btn sm" style="margin-top:8px" data-act="newsess">↻ Tạo lại phiên hôm nay</button></div>
   <div class="card"><h3>Sao lưu (chuyển tiến độ sang máy khác bằng file)</h3><div class="row"><button class="btn sm" data-act="export">⬇︎ Xuất file</button><label class="btn sm">⬆︎ Nhập file<input type="file" id="imp" accept=".json" hidden></label><span class="grow"></span><button class="btn sm g1" data-act="reset">Xoá tiến độ</button></div></div>
   <div class="card tiny muted">Dữ liệu: ${META.words} từ · ${META.chars} chữ · ${META.grammar} điểm ngữ pháp · cập nhật ${esc(META.built)} · ${META.sources?.length || 0} file nguồn${META.auto ? ` · ${META.auto} từ mới tự động (chờ biên soạn kỹ)` : ''}</div>`);
  const bind = (id, k, f = v => v) => $('#' + id).onchange = e => { S.cfg[k] = f(e.target.type === 'checkbox' ? e.target.checked : e.target.value); save(); };
  $('#npd').oninput = e => $('#npdv').textContent = e.target.value; $('#rt').oninput = e => $('#rtv').textContent = e.target.value;
  bind('npd', 'newPerDay', Number); bind('cl', 'curLesson', Number); bind('h4', 'hsk4'); bind('rt', 'rate', Number); 
  $('#vc').onchange = e => { S.cfg.voice = e.target.value; save(); pickVoice(); say('你好，我们开始学习吧'); };
  $('#imp').onchange = async e => { const f = e.target.files[0]; if (!f) return; const d = JSON.parse(await f.text()); S = merge(S, d); save(); toast('Đã nhập'); closeModal(); go(TAB); };
}
ACT.newsess = () => { S.sess = null; save(); closeModal(); go('today'); };
ACT.export = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(payload())], { type: 'application/json' })); a.download = `cheese-hanyu-${today()}.json`; a.click(); };
ACT.reset = () => { if (confirm('Xoá toàn bộ tiến độ trên thiết bị này?')) { const cfg = S.cfg; S = structuredClone(DEF); S.cfg = cfg; save(); closeModal(); go('today'); } };
const payload = () => ({ v: 1, srs: S.srs, log: S.log, gram: S.gram, focus: S.focus, wr: S.wr, dict: S.dict, prefs: { newPerDay: S.cfg.newPerDay, curLesson: S.cfg.curLesson, hsk4: S.cfg.hsk4, rate: S.cfg.rate }, ts: S.ts });
function merge(a, b) {
  if (!b) return a; const out = { ...a };
  const byT = (x = {}, y = {}) => { const o = { ...x }; for (const [k, v] of Object.entries(y)) if (!o[k] || (v.t || 0) > (o[k].t || 0)) o[k] = v; return o; };
  out.srs = byT(a.srs, b.srs); out.gram = byT(a.gram, b.gram); out.wr = byT(a.wr, b.wr);
  out.log = { ...a.log }; for (const [d, v] of Object.entries(b.log || {})) { const o = out.log[d] || {}; out.log[d] = { sec: Math.max(o.sec || 0, v.sec || 0), rev: Math.max(o.rev || 0, v.rev || 0), nw: Math.max(o.nw || 0, v.nw || 0) }; }
  out.focus = [...new Set([...(a.focus || []), ...(b.focus || [])])].filter(w => !out.srs[w]);
  if (b.prefs && (b.ts || 0) > (a.ts || 0)) out.cfg = { ...a.cfg, ...b.prefs };
  return out;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

/* keyboard */
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select')) return;
  if (TAB === 'today' && S.sess && STAGES[S.sess.stage]?.k === 'review') {
    if (e.code === 'Space') { e.preventDefault(); ACT.reveal(); }
    const b = document.querySelector(`#gr:not(.hide) [data-g="${e.key}"]`); if (b) b.click();
  }
  if (e.key === 'Escape') closeModal();
});

const RENDER = { today: renderToday, vocab: renderVocab, grammar: renderGrammar, radicals: renderRadicals, speak: renderSpeak };

/* ---------------- boot ---------------- */
(async function boot() {
  view.innerHTML = `<div class="flash">${MASCOT()}<div class="muted">Đang tải dữ liệu… 加油!</div></div>`;
  const j = f => fetch('data/' + f, { cache: 'no-cache' }).then(r => r.json());
  [W, C, G, R, META, CMP, DICT] = await Promise.all([j('words.json'), j('chars.json'), j('grammar.json'), j('radicals.json'), j('meta.json'), j('compare.json'), j('dict.json')]);
  j('radimg.json').then(x => RIMG = x).catch(() => { });
  W.forEach(w => WM[w.w] = w);
  R.forEach(r => { RADIX[r.r] = r; (r.var || '').split(/[\s,、]+/).filter(Boolean).forEach(v => RADIX[v] = RADIX[v] || r); });
  applyPy(); go('today');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
