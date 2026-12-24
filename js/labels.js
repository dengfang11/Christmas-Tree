/* =========================================================
   文字标签：浮在 3D 画面上的小字（礼物里的话、许下的愿望）。
   每条标签跟着一个世界坐标走；礼物在空中动，标签也跟着动。
   改这里可以调：标签显示多久。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage;
  if (!S) { return; }

  var layer = document.getElementById('labels');
  var labels = [];

  /* anchor 是一个 THREE.Vector3（世界坐标），标签会一直跟着它 */
  function add(text, anchor, kind) {
    var el = document.createElement('div');
    el.className = 'label ' + kind;
    el.textContent = text;              // 愿望是用户输入，只用 textContent，绝不拼 HTML
    layer.appendChild(el);
    var item = { el: el, anchor: anchor, kind: kind, index: -1, pinned: false, until: 0, on: false, w: el.offsetWidth, h: el.offsetHeight };
    labels.push(item);
    return item;
  }

  /* 显示 ms 毫秒后自动收起 */
  function showFor(item, ms) {
    item.until = performance.now() + ms;
    window.setTimeout(S.redraw, ms + 200);     // 减少动态效果时没有帧循环，靠这个把标签收起来
  }

  /* 鼠标正指着哪样东西（pick 的结果），它的标签就一直显示 */
  function pin(hit) {
    for (var i = 0; i < labels.length; i++) {
      var it = labels[i];
      it.pinned = !!hit && hit.kind === it.kind && hit.index === it.index;
    }
  }

  function update(now) {
    for (var i = 0; i < labels.length; i++) {
      var it = labels[i];
      var on = it.pinned || now < it.until;
      if (on) {
        var p = S.project(it.anchor);
        if (p.behind) {
          on = false;
        } else {
          var half = it.w / 2 + 10;            // 标签别被屏幕的边缘切掉（上下左右都算）
          var x = Math.max(half, Math.min(window.innerWidth - half, p.x));
          var y = Math.max(it.h * 1.35 + 8, Math.min(window.innerHeight - 8 + it.h * 0.35, p.y));
          it.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-135%)';
        }
      }
      if (on !== it.on) {
        it.on = on;
        it.el.classList.toggle('on', on);
      }
    }
  }

  X.labels = { all: labels, add: add, showFor: showFor, pin: pin, update: update };
})();
