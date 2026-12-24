/* =========================================================
   互动：点树点灯、开礼物、挂愿望、放烟花，以及浮在 3D 上的文字标签。
   依赖 scene.js 暴露的 window.XmasScene。
   改这里可以调：提示文案、标签样式、愿望星的显示时长。
   ========================================================= */
(function () {
  'use strict';

  var S = window.XmasScene;
  if (!S || !S.ready) { return; }

  var THREE = window.THREE;
  var canvas = document.getElementById('scene');
  var layer = document.getElementById('labels');
  var status = document.getElementById('status');
  var toast = document.getElementById('toast');
  var wishCount = document.getElementById('wish-count');
  var ndc = { x: 0, y: 0 };
  var labels = [];

  /* ---------- 浮在 3D 上的文字标签 ---------- */
  function addLabel(text, anchor, kind) {
    var el = document.createElement('div');
    el.className = 'label ' + kind;
    el.textContent = text;              // 愿望是用户输入，只用 textContent，绝不拼 HTML
    layer.appendChild(el);
    var item = { el: el, anchor: anchor, kind: kind, index: -1, pinned: false, until: 0, on: false, w: el.offsetWidth };
    labels.push(item);
    return item;
  }

  function showFor(item, ms) {
    item.until = performance.now() + ms;
    window.setTimeout(S.redraw, ms + 200);     // 减少动态效果时没有帧循环，靠这个把标签收起来
  }

  function updateLabels(now) {
    for (var i = 0; i < labels.length; i++) {
      var it = labels[i];
      var on = it.pinned || now < it.until;
      if (on) {
        var p = S.project(it.anchor);
        if (p.behind) {
          on = false;
        } else {
          var half = it.w / 2 + 10;            // 标签别被屏幕左右边缘切掉
          var x = Math.max(half, Math.min(window.innerWidth - half, p.x));
          it.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) translate(-50%,-135%)';
        }
      }
      if (on !== it.on) {
        it.on = on;
        it.el.classList.toggle('on', on);
      }
    }
  }

  /* ---------- 提示文字 ---------- */
  function renderStatus() {
    var s = S.state;
    if (s.allLit) {
      status.textContent = s.total + ' 盏灯全亮了 · 点一下夜空，放一场烟花';
    } else {
      status.textContent = '点一点圣诞树，把 ' + s.total + ' 盏灯一盏盏点亮 · 已点亮 ' + s.lit + ' / ' + s.total;
    }
  }

  function say(text) {
    toast.textContent = text;
    toast.classList.add('on');
    window.clearTimeout(say.timer);
    say.timer = window.setTimeout(function () { toast.classList.remove('on'); }, 3400);
  }

  S.onChange = function (type) {
    renderStatus();
    if (type === 'allLit') { say('圣诞快乐！'); }
  };

  /* ---------- 礼物 ---------- */
  function openGift(i) {
    if (!S.openGift(i)) { return false; }
    var gift = S.gifts[i];
    var anchor = gift.group.getWorldPosition(new THREE.Vector3());
    anchor.y += gift.h + 0.95;
    var item = addLabel(gift.text, anchor, 'gift');
    item.index = i;
    showFor(item, 5200);
    return true;
  }

  function openNextGift() {
    for (var i = 0; i < S.gifts.length; i++) {
      if (!S.gifts[i].open) { return openGift(i); }
    }
    return false;
  }

  /* ---------- 愿望 ---------- */
  function addWish(text) {
    var ws = S.addWish();
    ws.text = text;
    var item = addLabel(text, ws.anchor, 'wish');
    item.index = S.wishStars.length - 1;
    showFor(item, 4600);
    wishCount.textContent = '夜空里已经有 ' + S.wishStars.length + ' 颗愿望星';
    return ws;
  }

  /* ---------- 指针 ---------- */
  function toNdc(e) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    S.setPointer(ndc.x, ndc.y);
  }

  window.addEventListener('pointermove', toNdc, { passive: true });

  window.addEventListener('click', function (e) {
    toNdc(e);
    if (e.target.closest && e.target.closest('button, input, a, .card-wrap, .wish-form')) { return; }
    var hit = S.pick(ndc.x, ndc.y);
    if (!hit) {
      if (S.state.allLit) { S.firework(ndc.x, ndc.y); }
      return;
    }
    if (hit.kind === 'tree') { S.lightNext(hit.point); }
    else if (hit.kind === 'gift') { openGift(hit.index); }
    else if (hit.kind === 'wish') {
      for (var i = 0; i < labels.length; i++) {
        if (labels[i].kind === 'wish' && labels[i].index === hit.index) { showFor(labels[i], 4600); }
      }
    }
  });

  /* 每帧：悬停检测 + 标签跟随 */
  S.onFrame = function () {
    var now = performance.now();
    var hit = S.pick(ndc.x, ndc.y);
    var cursor = hit ? 'pointer' : '';
    if (canvas.style.cursor !== cursor) { canvas.style.cursor = cursor; }
    for (var i = 0; i < labels.length; i++) {
      var it = labels[i];
      it.pinned = !!hit && hit.kind === it.kind && hit.index === it.index;
    }
    updateLabels(now);
  };

  renderStatus();

  window.XmasUI = {
    lightOne: function () { return S.lightNext(null); },
    openNextGift: openNextGift,
    addWish: addWish,
    say: say
  };
})();
