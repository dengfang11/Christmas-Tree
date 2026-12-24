/* =========================================================
   界面：贺卡的倾斜与翻面、滚动运镜、许愿表单、首屏的小按钮、状态文字和提示。
   改这里可以调：卡片倾斜幅度、翻面时长、愿望字数上限、状态文案。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(pointer: fine)').matches;

  var card = document.getElementById('card');
  var wrap = document.getElementById('card-wrap');
  var front = document.getElementById('face-front');
  var back = document.getElementById('face-back');
  var flipBtn = document.getElementById('flip-btn');
  var openBtn = document.getElementById('open-btn');
  var letter = document.getElementById('letter');
  var form = document.getElementById('wish-form');
  var input = document.getElementById('wish-input');
  var status = document.getElementById('status');
  var toast = document.getElementById('toast');
  var wishCount = document.getElementById('wish-count');

  /* ---------- 翻面 ---------- */
  function setFlipped(on) {
    card.classList.toggle('is-flipped', on);
    flipBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    flipBtn.textContent = on ? '翻回封面' : '翻到背面';
    front.setAttribute('aria-hidden', on ? 'true' : 'false');
    back.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  function toggle() { setFlipped(!card.classList.contains('is-flipped')); }

  flipBtn.addEventListener('click', toggle);
  card.addEventListener('click', function () {
    var picked = window.getSelection ? String(window.getSelection()) : '';
    if (picked.trim()) { return; }          // 正在选中文字时不翻面
    toggle();
  });
  openBtn.addEventListener('click', function () {
    letter.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    window.setTimeout(function () { setFlipped(true); }, reduce ? 0 : 900);
  });

  /* ---------- 卡片随鼠标立体倾斜（只在需要时跑动画循环） ---------- */
  var tcx = 0, tcy = 0, cx = 0, cy = 0, tilting = false;
  var lastTilt = [9, 9];

  function tiltLoop() {
    cx += (tcx - cx) * 0.12;
    cy += (tcy - cy) * 0.12;
    var rx = -cy * 13, ry = cx * 15;
    if (Math.abs(lastTilt[0] - rx) > 0.02 || Math.abs(lastTilt[1] - ry) > 0.02) {
      lastTilt[0] = rx;
      lastTilt[1] = ry;
      card.style.setProperty('--rx', rx.toFixed(3));
      card.style.setProperty('--ry', ry.toFixed(3));
      card.style.setProperty('--gx', (50 + cx * 50).toFixed(2) + '%');
      card.style.setProperty('--gy', (50 + cy * 50).toFixed(2) + '%');
    }
    if (Math.abs(tcx - cx) > 0.001 || Math.abs(tcy - cy) > 0.001) {
      requestAnimationFrame(tiltLoop);
    } else {
      tilting = false;
    }
  }
  function kick() {
    if (!tilting) { tilting = true; requestAnimationFrame(tiltLoop); }
  }

  if (fine && !reduce) {
    wrap.addEventListener('pointermove', function (e) {
      var r = wrap.getBoundingClientRect();
      tcx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      tcy = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    });
    wrap.addEventListener('pointerleave', function () { tcx = 0; tcy = 0; kick(); });
  }

  /* ---------- 滚动运镜：把进度交给 3D 场景，卡片从景深里推上来 ---------- */
  function onScroll() {
    var vh = window.innerHeight;
    var r = wrap.getBoundingClientRect();
    var c = (r.top + r.height / 2) / vh;
    if (S) { S.setScroll(window.scrollY / Math.max(1, vh), c); }
    var p = Math.max(0, Math.min(1, (1 - c) / 0.5));
    card.style.setProperty('--card-p', p.toFixed(3));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ---------- 状态文字和提示 ---------- */
  /* 改这里：点灯进度和全亮之后的提示文案 */
  function renderStatus() {
    if (!S || !status) { return; }
    var s = S.state;
    if (s.allLit) {
      status.textContent = s.total + ' 盏灯全亮了 · 点一下夜空，放一场烟花';
    } else if (s.scatter) {
      status.textContent = (S.reduce ? '轻点礼物，拆开祝福' : '划过星云，牵动星光') + ' · 已点亮 ' + s.lit + ' / ' + s.total;
    } else if (!s.wide) {
      status.textContent = '轻点圣诞树 · 已点亮 ' + s.lit + ' / ' + s.total;
    } else {
      status.textContent = '点一点圣诞树，把 ' + s.total + ' 盏灯一盏盏点亮 · 已点亮 ' + s.lit + ' / ' + s.total;
    }
  }

  function say(text) {
    if (!toast) { return; }
    toast.textContent = text;
    toast.classList.add('on');
    window.clearTimeout(say.timer);
    say.timer = window.setTimeout(function () { toast.classList.remove('on'); }, 3400);
  }

  if (S) {
    window.addEventListener('resize', renderStatus);
    S.onChange = function (type) {
      renderStatus();
      if (type === 'allLit') { say('圣诞快乐！'); }
    };
  }

  /* ---------- 许愿 ---------- */
  if (form && X.wishes && X.labels) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = input.value.replace(/\s+/g, ' ').trim();
      if (!text) { input.focus(); return; }
      var ws = X.wishes.add();
      ws.text = text.slice(0, 24);                     // 改这里：愿望字数上限
      var item = X.labels.add(ws.text, ws.anchor, 'wish');
      item.index = X.wishes.list.length - 1;
      X.labels.showFor(item, 4600);
      wishCount.textContent = '夜空里已经有 ' + X.wishes.list.length + ' 颗愿望星';
      input.value = '';
    });
  }

  /* ---------- 首屏的小按钮 ---------- */
  var lightBtn = document.getElementById('light-btn');
  var giftBtn = document.getElementById('gift-btn');
  if (lightBtn && X.lights) { lightBtn.addEventListener('click', function () { X.lights.lightNext(null); }); }
  if (giftBtn && X.gifts) { giftBtn.addEventListener('click', function () { X.gifts.openNext(); }); }

  X.ui = { say: say, renderStatus: renderStatus };
  renderStatus();
})();
