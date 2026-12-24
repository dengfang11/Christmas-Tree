/* =========================================================
   鼠标 / 手指：移动时视角跟着轻轻偏；点树点灯，点礼物拆开，点愿望星再显示那句话。
   灯全亮之后，点夜空是放烟花。
   改这里可以调：点到哪里算点什么。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, THREE = window.THREE;
  if (!S) { return; }

  var canvas = document.getElementById('scene');
  var ndc = { x: 0, y: 0 };
  var seen = false;                       // 指针有没有在页面上动过

  /* 鼠标、触控和摄像头共用一条短星尾。重复利用固定数量的点，静止时自然消失。 */
  var trailSize = 48, tip = 0, prev = null, lastMove = -1;
  var coords = new THREE.BufferAttribute(new Float32Array(trailSize * 3), 3);
  var colors = new THREE.BufferAttribute(new Float32Array(trailSize * 3), 3);
  var life = new Float32Array(trailSize);
  var trail = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    map: S.tex.glow, size: 0.13, vertexColors: true, transparent: true,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  }));
  trail.geometry.setAttribute('position', coords);
  trail.geometry.setAttribute('color', colors);
  trail.frustumCulled = trail.visible = false;
  trail.renderOrder = 5;
  S.scene.add(trail);

  function trace(x, y, camera) {
    var st = S.state;
    if (S.reduce || st.scrollTarget >= X.config.gesture.firstScreen) { return; }
    var center = S.project(S.tree.position);
    var radius = st.orbRadius * window.innerHeight / (2 * S.halfHAt(0));
    if (!st.scatter && !camera && Math.hypot(x - center.x, y - center.y) > radius * 1.22) { prev = null; return; }
    var nx = x * 2 / window.innerWidth - 1, ny = 1 - y * 2 / window.innerHeight;
    st.hand.set(nx, ny, 1);
    var end = S.skyPoint(nx, ny, 6);
    if (prev && st.time - lastMove < 0.18) {
      var steps = Math.min(8, Math.floor(prev.distanceTo(end) * 48));
      if (!steps) { return; }
      for (var i = 0; i < steps; i++) {
        var t = (i + 1) / steps;
        coords.setXYZ(tip, X.util.lerp(prev.x, end.x, t) + (Math.random() - 0.5) * 0.06,
          X.util.lerp(prev.y, end.y, t) + (Math.random() - 0.5) * 0.06, X.util.lerp(prev.z, end.z, t));
        life[tip] = 0.7 + Math.random() * 0.3;
        tip = (tip + 1) % trailSize;
      }
      trail.visible = true;
    }
    prev = end;
    lastMove = st.time;
  }
  X.pointer = { trace: trace };

  S.addUpdater(function (dt) {
    var st = S.state;
    if (st.time - lastMove > 0.12) { st.hand.z = Math.max(0, st.hand.z - dt * 4); }
    if (!trail.visible) { return; }
    var live = false;
    for (var i = 0; i < trailSize; i++) {
      var k = life[i] = Math.max(0, life[i] - dt * 2.3);
      if (k > 0) {
        live = true;
        coords.setY(i, coords.getY(i) + dt * 0.24 * (i % 3 - 1));
      }
      colors.setXYZ(i, k * k, k * 0.72, k * (i % 3 ? 0.4 : 1.4));
    }
    trail.visible = live;
    coords.needsUpdate = colors.needsUpdate = true;
  });

  function toNdc(e) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    S.setPointer(ndc.x, ndc.y);
    seen = true;
  }

  window.addEventListener('pointermove', function (e) {
    toNdc(e);
    if (!X.gestures || !X.gestures.camera.on) { trace(e.clientX, e.clientY, false); }
  }, { passive: true });

  /* 手指离开屏幕后没有"悬停"这回事，别让高亮停在原地 */
  function lift(e) {
    if (e.pointerType === 'touch') { seen = false; }
  }
  window.addEventListener('pointerup', lift, { passive: true });
  window.addEventListener('pointercancel', lift, { passive: true });

  window.addEventListener('click', function (e) {
    toNdc(e);
    if (e.target.closest && e.target.closest('button, input, a, .card-wrap, .wish-form')) { return; }
    var hit = S.pick(ndc.x, ndc.y);
    if (!hit) {
      if (S.state.allLit) { X.fireworks.at(ndc.x, ndc.y); }
      return;
    }
    if (hit.kind === 'tree') { X.lights.lightNext(hit.point); }
    else if (hit.kind === 'gift') { X.gifts.open(hit.index); }
    else if (hit.kind === 'wish') {
      for (var i = 0; i < X.labels.all.length; i++) {
        var it = X.labels.all[i];
        if (it.kind === 'wish' && it.index === hit.index) { X.labels.showFor(it, 4600); }
      }
    }
  });

  /* 每帧：悬停检测 + 标签跟随 */
  S.onFrame = function () {
    var hit = seen ? S.pick(ndc.x, ndc.y) : null;
    var cursor = hit ? 'pointer' : '';
    if (canvas.style.cursor !== cursor) { canvas.style.cursor = cursor; }
    var camOn = !!(X.gestures && X.gestures.camera.on);        // 开着摄像头时，礼物的高亮交给手形光标
    if (!camOn) {
      var over = hit && hit.kind === 'gift' && !X.gifts.list[hit.index].open ? hit.index : -1;
      X.gifts.setTarget(over);
    }
    X.labels.pin(hit);
    X.labels.update(performance.now());
  };
})();
