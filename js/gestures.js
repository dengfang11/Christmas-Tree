/* =========================================================
   手势互动（只在首屏生效）：
   摄像头：张开手掌让星星散开，握拳聚合，手左右移动带动旋转，
           捏住手指（拇指和食指捏在一起）拆开手边的礼物。
   鼠标 / 手指：在树上拖动是转动它，点一下是点灯、点礼物是拆开。
   键盘：空格散开 / 聚合，左右方向键转动。
   摄像头的画面只在本机识别（模型在 vendor/mediapipe 里），不上传。
   改这里可以调：手势判定、预览框里的小提示、手形光标。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, C = X.config, U = X.util;
  if (!S) { return; }
  var G = C.gesture;

  var zone = document.getElementById('drag-zone');
  var scatterBtn = document.getElementById('scatter-btn');
  var gestureBtn = document.getElementById('gesture-btn');
  var hintOff = document.getElementById('hint-off');
  var hintOn = document.getElementById('hint-on');
  var camBox = document.getElementById('cam');
  var video = document.getElementById('cam-video');
  var overlay = document.getElementById('cam-overlay');
  var note = document.getElementById('cam-note');
  var cursorEl = document.getElementById('hand-cursor');
  if (!zone || !scatterBtn || !gestureBtn || !hintOff || !hintOn || !camBox || !video || !overlay || !note || !cursorEl) { return; }

  function firstScreen() { return window.scrollY / Math.max(1, window.innerHeight) < G.firstScreen; }
  var active = firstScreen();

  /* ---------- 散开 / 聚合：按钮和提示 ---------- */
  function setHint() {
    hintOff.hidden = cam.on;
    hintOn.hidden = !cam.on;
    if (window.matchMedia('(pointer: coarse)').matches) {
      hintOff.textContent = '左右拖动旋转 · 轻点礼物拆开';
    }
  }

  S.onScatter = function (on) {
    scatterBtn.textContent = on ? '聚合星尘' : '散开星尘';
    scatterBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    placeZone();
    X.ui.renderStatus();
  };

  scatterBtn.addEventListener('click', function () {
    if (active) { S.setScatter(!S.state.scatter); }
  });

  /* ---------- 拖动圣诞树转动 ---------- */
  var drag = null, swallow = false;

  zone.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) { return; }
    drag = { id: e.pointerId, x: e.clientX, moved: 0, t: performance.now(), v: 0, held: false };
    try { zone.setPointerCapture(e.pointerId); } catch (err) { /* 个别浏览器不支持 */ }
    zone.classList.add('is-drag');
    S.setSpinVel(0);
  });

  /* 拖动中的移动和松手都挂在 window 上：指针滑出树的范围、在别处松手，拖动都能正常结束，
     不会留下"没松手"的状态（那样鼠标只是从树上划过，也会把树带着转） */
  window.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) { return; }
    if (e.buttons & 1) { drag.held = true; }                                        // 按键状态可靠时才用它判断"松手"
    else if (e.pointerType !== 'touch' && drag.held) { endDrag(); return; }        // 鼠标键已经松开了，这次移动不算拖动
    var now = performance.now(), dx = e.clientX - drag.x;
    drag.x = e.clientX;
    drag.moved += Math.abs(dx);
    S.spinBy(dx * G.drag);
    drag.v = drag.v * 0.6 + (dx / Math.max(1, now - drag.t)) * 1000 * 0.4;      // 速度取个平滑值
    drag.t = now;
  });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.id)) { return; }
    var rested = performance.now() - drag.t > 80;       // 停住一会儿再松手：不算惯性
    S.setSpinVel(rested ? 0 : drag.v * G.drag);
    if (drag.moved > 6) {                               // 拖过就不算"点一下"，免得顺手点亮了灯
      swallow = true;
      window.setTimeout(function () { swallow = false; }, 400);
    }
    drag = null;
    zone.classList.remove('is-drag');
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  window.addEventListener('click', function (e) {
    if (!swallow) { return; }
    swallow = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  /* ---------- 键盘 ---------- */
  var keys = { left: false, right: false };
  function typing(e) {
    var t = e.target;
    return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable]'));
  }
  function keySpin() { S.driveSpin(keys.left === keys.right ? 0 : keys.left ? -1.6 : 1.6); }

  window.addEventListener('keydown', function (e) {
    if (!active || typing(e) || e.metaKey || e.ctrlKey || e.altKey) { return; }
    var onControl = e.target && e.target.closest && e.target.closest('button, a');
    if (e.code === 'Space') {
      if (onControl) { return; }                        // 焦点在按钮上：空格归按钮
      e.preventDefault();
      if (!e.repeat) { S.setScatter(!S.state.scatter); }
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      keys[e.code === 'ArrowLeft' ? 'left' : 'right'] = true;
      keySpin();
    }
  });

  window.addEventListener('keyup', function (e) {
    if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') { return; }
    keys[e.code === 'ArrowLeft' ? 'left' : 'right'] = false;
    keySpin();
  });

  window.addEventListener('blur', function () {
    keys.left = keys.right = false;
    if (!cam.on) { S.driveSpin(null); }
  });

  /* ---------- 手形光标：跟着手移动，靠近礼物时变色，捏住手指时变样 ---------- */
  var hand = { on: false, x: 0, y: 0 };

  function showCursor(on) {
    hand.on = on;
    cursorEl.hidden = !on;
    if (on) {
      cursorEl.classList.add('is-on');
    } else {
      cursorEl.classList.remove('is-on', 'is-near', 'is-pinch');
      X.gifts.setTarget(-1);
    }
  }

  function placeCursor() {
    X.pointer.trace(hand.x, hand.y, true);
    cursorEl.style.transform = 'translate(' + hand.x.toFixed(1) + 'px,' + hand.y.toFixed(1) + 'px)';
    var near = X.gifts.nearest(hand.x, hand.y);
    X.gifts.setTarget(near ? near.index : -1);
    cursorEl.classList.toggle('is-near', !!near);
    cursorEl.classList.toggle('is-pinch', cam.pinching);
  }

  /* 捏住手指：拆开手边的礼物；手边没有礼物就提示一下 */
  function pinch() {
    var near = X.gifts.nearest(hand.x, hand.y);
    if (near) { X.gifts.open(near.index); }
    else { X.ui.say('把手移到礼物上，再捏一下'); }
  }

  /* ---------- 摄像头手势 ---------- */
  var cam = {
    on: false, busy: false, stream: null, landmarker: null, loading: null,
    raf: 0, last: 0, gap: 45, want: '', hits: 0, handAt: 0, token: 0,
    pinching: false, pinchHits: 0
  };
  var BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

  /* 改这里：手势开关的文字 */
  function setCamUi() {
    gestureBtn.textContent = cam.on ? '关闭手势' : '摄像头手势';
    gestureBtn.setAttribute('aria-pressed', cam.on ? 'true' : 'false');
    gestureBtn.title = cam.busy ? '正在开启摄像头手势…' : cam.on ? '摄像头手势：开' : '摄像头手势：关';
    setHint();
  }

  /* 改这里：摄像头预览里的小提示（框很窄，保持在十个字以内） */
  function say(text) {
    if (note.textContent !== text) { note.textContent = text; }
  }

  function clearOverlay() {
    overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height);
  }

  function sizeOverlay() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    overlay.width = Math.max(1, Math.round(overlay.clientWidth * dpr));
    overlay.height = Math.max(1, Math.round(overlay.clientHeight * dpr));
  }

  /* 把手的骨架画在预览上（镜像的，和视频对齐） */
  function drawHand(lm) {
    var g = overlay.getContext('2d');
    var cw = overlay.width, ch = overlay.height;
    var vw = video.videoWidth || 320, vh = video.videoHeight || 240;
    var k = Math.max(cw / vw, ch / vh);                  // 和 object-fit: cover 一样的裁法
    var ox = (cw - vw * k) / 2, oy = (ch - vh * k) / 2;
    function PX(p) { return ox + (1 - p.x) * vw * k; }
    function PY(p) { return oy + p.y * vh * k; }
    g.clearRect(0, 0, cw, ch);
    g.lineWidth = Math.max(1, cw / 110);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(245,200,105,.9)';
    g.beginPath();
    for (var i = 0; i < BONES.length; i++) {
      var a = lm[BONES[i][0]], b = lm[BONES[i][1]];
      g.moveTo(PX(a), PY(a));
      g.lineTo(PX(b), PY(b));
    }
    g.stroke();
    g.fillStyle = '#FFF7E6';
    for (var j = 0; j < lm.length; j++) {
      g.beginPath();
      g.arc(PX(lm[j]), PY(lm[j]), Math.max(1, cw / 70), 0, Math.PI * 2);
      g.fill();
    }
  }

  /* 四根手指里有几根是伸直的（指尖比第二指节离手腕更远）。用手掌大小做归一化，手离镜头远近不影响判定 */
  function fingersOut(lm, k) {
    var palm = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y) || 1e-6, n = 0;
    [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]].forEach(function (f) {
      var tip = Math.hypot(lm[f[2]].x - lm[0].x, lm[f[2]].y - lm[0].y);
      var pip = Math.hypot(lm[f[1]].x - lm[0].x, lm[f[1]].y - lm[0].y);
      if (tip > pip + k * palm) { n++; }
    });
    return n;
  }

  /* 四根手指都伸直 → 张开；都蜷回去 → 握拳；半开半合不算 */
  function classify(lm) {
    var n = fingersOut(lm, 0.16);
    return n === 4 ? 'open' : n === 0 ? 'fist' : '';
  }

  function readHand(lm, now) {
    if (!lm) {
      clearOverlay();
      showCursor(false);
      if (now - cam.handAt > 700) {
        cam.want = '';
        cam.hits = 0;
        cam.pinching = false;
        cam.pinchHits = 0;
        S.driveSpin(null);
        say('把手放进画面里');
      }
      return;
    }
    cam.handAt = now;
    drawHand(lm);

    var g = classify(lm);
    if (g === cam.want) { cam.hits++; } else { cam.want = g; cam.hits = 1; }
    if (cam.hits >= G.hold) {
      if (g === 'open') { S.setScatter(true); }
      else if (g === 'fist') { S.setScatter(false); }
    }

    /* 手的位置 → 屏幕上的手形光标：拇指尖和食指尖的中点（镜像）；略微放大，手不用伸到画面边上 */
    var hx = 1 - (lm[4].x + lm[8].x) / 2, hy = (lm[4].y + lm[8].y) / 2;
    var tx = U.clamp(0.5 + (hx - 0.5) * 1.3, 0.02, 0.98) * window.innerWidth;
    var ty = U.clamp(0.5 + (hy - 0.5) * 1.3, 0.03, 0.97) * window.innerHeight;
    if (!hand.on) { hand.x = tx; hand.y = ty; showCursor(true); }
    hand.x += (tx - hand.x) * 0.45;
    hand.y += (ty - hand.y) * 0.45;

    /* 捏合：拇指尖和食指尖靠得足够近，并且至少有一根手指伸直（握拳不算捏） */
    var aspect = (video.videoWidth || 4) / (video.videoHeight || 3);       // 画面不是正方形，算距离时要把宽高比算上
    var palm = Math.hypot((lm[9].x - lm[0].x) * aspect, lm[9].y - lm[0].y) || 1e-6;
    var gap = Math.hypot((lm[4].x - lm[8].x) * aspect, lm[4].y - lm[8].y) / palm;
    var out = fingersOut(lm, 0.16);
    if (cam.pinching) {
      if (gap > G.pinchOff || out === 0) { cam.pinching = false; }
    } else if (gap < G.pinchOn && out >= 1) {
      cam.pinchHits++;
      if (cam.pinchHits >= G.hold) {
        cam.pinching = true;
        cam.pinchHits = 0;
        pinch();
      }
    } else {
      cam.pinchHits = 0;
    }
    placeCursor();

    if (S.state.scatter) {                              // 散开时，手左右移动带动星云旋转
      var x = 1 - (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;      // 镜像：手往右 → 数值变大
      var off = x - 0.5, dead = 0.1;
      S.driveSpin(Math.abs(off) < dead ? 0 : (off - (off > 0 ? dead : -dead)) * 3.4);
    } else {
      S.driveSpin(null);
    }

    say(cam.pinching ? '捏住 → 拆礼物' : g === 'open' ? '张开 → 散开' : g === 'fist' ? '握拳 → 聚合' : '张开散开 · 握拳聚合\n捏一下拆礼物');
  }

  function loop() {
    if (!cam.on) { return; }
    cam.raf = requestAnimationFrame(loop);
    var now = performance.now();
    if (video.readyState < 2 || now - cam.last < cam.gap) { return; }
    cam.last = now;
    var t0 = performance.now(), res = null;
    try { res = cam.landmarker.detectForVideo(video, now); } catch (err) { return; }
    var cost = performance.now() - t0;
    cam.gap = cost > 28 ? 110 : cost > 16 ? 70 : 45;     // 识别慢就降低频率，不和动画抢帧
    readHand(res && res.landmarks && res.landmarks[0], now);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('script')); };
      document.head.appendChild(s);
    });
  }

  /* 第一次用到时才加载模型；显卡加速不行就换 CPU */
  function loadLandmarker() {
    if (cam.landmarker) { return Promise.resolve(cam.landmarker); }
    if (cam.loading) { return cam.loading; }
    var base = new URL('vendor/mediapipe/', document.baseURI).href;
    var MP;
    cam.loading = Promise.resolve()
      .then(function () {
        MP = window.MediaPipeVision;
        if (!MP) { return loadScript(base + 'vision.iife.min.js').then(function () { MP = window.MediaPipeVision; }); }
      })
      .then(function () {
        if (!MP || !MP.HandLandmarker || !MP.FilesetResolver) { throw new Error('bundle'); }
        return MP.FilesetResolver.forVisionTasks(base.replace(/\/$/, ''));     // 这个路径下面直接放着 vision_wasm_internal.js / .wasm
      })
      .then(function (fileset) {
        var make = function (delegate) {
          return MP.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: delegate },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
          });
        };
        return make('GPU').catch(function () { return make('CPU'); });
      })
      .then(function (lm) { cam.landmarker = lm; cam.loading = null; return lm; })
      .catch(function (err) { cam.loading = null; throw err; });
    return cam.loading;
  }

  /* 改这里：摄像头打不开时的原因说明 */
  function why(err) {
    var name = err && err.name, msg = err && err.message;
    if (name === 'NotAllowedError' || name === 'SecurityError') { return '没有拿到摄像头权限'; }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') { return '没有找到摄像头'; }
    if (name === 'NotReadableError') { return '摄像头被别的程序占用了'; }
    if (msg === 'script' || msg === 'bundle') { return '手势模型文件不在（vendor/mediapipe）'; }
    if (/^file:$/i.test(location.protocol)) { return '双击打开时浏览器不让读取模型，请用本地服务或线上地址打开'; }
    return '手势模型加载失败';
  }

  function startCam() {
    if (cam.on || cam.busy) { return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { return; }
    cam.busy = true;
    var token = ++cam.token, stream = null;
    setCamUi();
    Promise.resolve()
      .then(function () {
        return navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
          audio: false
        });
      })
      .then(function (s) {
        if (token !== cam.token) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }      // 等待期间被关掉了
        stream = s;
        cam.stream = s;
        video.srcObject = s;
        camBox.hidden = false;
        sizeOverlay();
        say('正在加载模型…');
        return video.play();
      })
      .then(function (played) {
        return played === null ? null : loadLandmarker();
      })
      .then(function (lm) {
        if (!lm || token !== cam.token) { return; }
        cam.busy = false;
        cam.on = true;
        cam.last = 0;
        cam.want = '';
        cam.hits = 0;
        cam.pinching = false;
        cam.pinchHits = 0;
        say('把手放进画面里');
        setCamUi();
        cam.raf = requestAnimationFrame(loop);
      })
      .catch(function (err) {
        if (token !== cam.token) { return; }
        if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); }
        cam.stream = null;
        cam.busy = false;
        cam.on = false;
        video.srcObject = null;
        camBox.hidden = true;
        setCamUi();
        X.ui.say(why(err));
      });
  }

  function stopCam() {
    cam.token++;
    cam.on = false;
    cam.busy = false;
    if (cam.raf) { cancelAnimationFrame(cam.raf); cam.raf = 0; }
    if (cam.stream) {
      cam.stream.getTracks().forEach(function (t) { t.stop(); });
      cam.stream = null;
    }
    video.srcObject = null;
    camBox.hidden = true;
    clearOverlay();
    showCursor(false);
    S.driveSpin(null);
    setCamUi();
  }

  gestureBtn.hidden = !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  gestureBtn.addEventListener('click', function () {
    if (cam.on || cam.busy) { stopCam(); } else { startCam(); }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && (cam.on || cam.busy)) { stopCam(); }      // 切走页面就关掉摄像头
  });

  /* ---------- 只在首屏生效 ---------- */
  function placeZone() {
    var W = window.innerWidth, H = window.innerHeight;
    // 散开后整片夜空可横向拖动，手机仍可上下滑动读信。
    zone.style.touchAction = S.state.scatter ? 'pan-y pinch-zoom' : '';
    if (S.state.scatter) {
      zone.style.left = zone.style.top = '0px';
      zone.style.width = zone.style.height = '100%';
      zone.style.clipPath = 'none';
      return;
    }
    var r = S.treeRect();
    var l = Math.max(0, r.left), t = Math.max(0, r.top), rt = Math.min(W, r.right), b = Math.min(H, r.bottom);
    zone.style.left = l + 'px';
    zone.style.top = t + 'px';
    zone.style.width = Math.max(0, rt - l) + 'px';
    zone.style.height = Math.max(0, b - t) + 'px';
    /* 拖动区做成树的样子：树顶一个点，往下到礼物上沿，再包住礼物。树的斜边外面照常滚动页面 */
    zone.style.clipPath = 'polygon(' +
      (r.peak.x - l).toFixed(1) + 'px ' + (r.peak.y - t).toFixed(1) + 'px, ' +
      (r.shoulderR.x - l).toFixed(1) + 'px ' + (r.shoulderR.y - t).toFixed(1) + 'px, ' +
      (rt - l).toFixed(1) + 'px ' + (b - t).toFixed(1) + 'px, ' +
      '0px ' + (b - t).toFixed(1) + 'px, ' +
      (r.shoulderL.x - l).toFixed(1) + 'px ' + (r.shoulderL.y - t).toFixed(1) + 'px)';
  }

  function onScroll() {
    var now = firstScreen();
    if (now !== active) {
      active = now;
      if (!active) {
        S.setScatter(false);
        stopCam();
      }
    }
    zone.hidden = !active;
    if (active) { placeZone(); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () {
    onScroll();
    if (cam.on) { sizeOverlay(); }
  });

  setCamUi();
  onScroll();

  X.gestures = { classify: classify, camera: cam, firstScreen: firstScreen, readHand: readHand };
})();
