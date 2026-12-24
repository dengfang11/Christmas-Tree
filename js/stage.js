/* =========================================================
   舞台：渲染器、相机、辉光、尺寸与机位、每帧循环。
   其它模块把物体加到 Xmas.stage.scene 上，把每帧要做的更新注册到 Xmas.stage.addUpdater。
   改这里可以调：辉光强度、曝光、三个机位、树的缩放。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, U = X.util, C = X.config;
  var THREE = window.THREE, FX = window.THREE_FX || {};
  var canvas = document.getElementById('scene');
  if (!THREE || !canvas) { return; }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 渲染器 ---------- */
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    document.body.classList.add('no-webgl');
    return;
  }
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  var camHome = new THREE.Vector3(0, 0.6, 10);
  var camLook = new THREE.Vector3(0, 0.2, 0);
  camera.position.copy(camHome);
  camera.lookAt(camLook);
  var MOON_Z = -32;       // 月亮所在的纵深
  var SIDE_Z = -2.5;      // 贺卡 / 落款时树退到的纵深
  var AURORA_Z = -42;     // 极光所在的纵深

  /* ---------- 贴图：全部用 canvas 现画，不依赖任何图片文件 ---------- */
  var glowTex = U.texture(128, 128, function (g, w) {
    var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, 'rgba(255,255,255,.9)');
    gr.addColorStop(0.42, 'rgba(255,255,255,.24)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });

  var flareTex = U.texture(256, 256, function (g, w) {
    var c = w / 2;
    var gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.1, 'rgba(255,246,220,.75)');
    gr.addColorStop(0.38, 'rgba(255,214,140,.14)');
    gr.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
    g.globalCompositeOperation = 'lighter';
    [0, Math.PI / 2].forEach(function (a) {
      g.save();
      g.translate(c, c);
      g.rotate(a);
      var lg = g.createLinearGradient(-c, 0, c, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,.95)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.ellipse(0, 0, c, 2.6, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    });
  });

  scene.background = U.texture(8, 512, function (g, w, h) {
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#040716');
    gr.addColorStop(0.45, '#0A1030');
    gr.addColorStop(1, '#1A2258');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });

  /* ---------- 灯光 ---------- */
  scene.add(new THREE.AmbientLight(0x9DB4FF, 0.55));
  var moonLight = new THREE.DirectionalLight(0xC8D6FF, 0.9);
  moonLight.position.set(6, 8, -4);
  scene.add(moonLight);
  var frontLight = new THREE.DirectionalLight(0xFFE2B8, 0.4);
  frontLight.position.set(-3, 2, 8);
  scene.add(frontLight);

  /* ---------- 树：整棵树（会被滚动运镜移动）和会自转的那一层 ---------- */
  var tree = new THREE.Group();
  var spinner = new THREE.Group();
  tree.add(spinner);
  scene.add(tree);
  tree.userData.kind = 'tree';

  /* ---------- 后期：辉光 ---------- */
  var composer = null, bloom = null;
  function buildComposer(w, h) {
    if (!FX.EffectComposer || reduce) { return; }
    composer = new FX.EffectComposer(renderer);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    composer.addPass(new FX.RenderPass(scene, camera));
    bloom = new FX.UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.6, 0.82);     // 改这里：辉光强度、扩散、阈值
    composer.addPass(bloom);
    composer.addPass(new FX.OutputPass());
  }

  /* 最靠前的礼物离树心有多远（窄屏排版时，树的底边不能掉出屏幕） */
  var frontGiftZ = Math.max.apply(null, C.gifts.map(function (g) { return g.pos[2] + g.size[2] / 2; }));

  /* ---------- 尺寸与布局 ---------- */
  var state = {
    scroll: 0, scrollTarget: 0,
    px: 0, py: 0, mx: 0, my: 0,
    spin: 0, spinVel: 0, spinDrive: null,      // 用户的转动：角度、角速度、手势给的目标角速度
    scatter: 0, scatterMix: 0,                 // 0 聚在树上，1 散在夜空里
    lit: 0, total: 0, allLit: false,           // 彩灯：点亮了几盏（共几盏由 lights.js 填）
    time: 0, quality: 2,
    orbRadius: 1, hand: new THREE.Vector3(),   // 星云世界半径、手指屏幕坐标和影响强度
    wide: true, cardMid: 0.5, outroFrom: 1.9, outroTo: 2.05,
    poseHero: [3.3, 0.35, 0, 0.94],            // [x, y, z, 缩放]
    poseLetter: [4.9, -0.6, SIDE_Z, 0.85],
    poseOutro: [4.9, -0.9, SIDE_Z, 0.72]
  };

  /* 画面在某个纵深处的一半高 / 视野中心的高度，用来把东西摆到指定的位置 */
  var tanHalf = Math.tan((camera.fov * Math.PI / 180) / 2);
  function halfHAt(z) { return tanHalf * (camHome.z - z); }
  function centerYAt(z) { return camHome.y + (camLook.y - camHome.y) * ((camHome.z - z) / (camHome.z - camLook.z)); }

  var layoutHooks = [];
  function layout() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    if (composer) { composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    var wide = w > 820;                       // 与 CSS 的断点保持一致
    state.wide = wide;
    if (wide) {
      /* 三个机位：首屏（树在右边）/ 贺卡（树退到右后方）/ 落款（树更小，让出中间的文字） */
      var sideX = halfHAt(SIDE_Z) * camera.aspect * 0.58;
      state.poseHero = [Math.min(3.4, camera.aspect * 1.9), 0.35, 0, Math.min(0.94, camera.aspect * 0.58)];
      state.poseLetter = [sideX, -0.6, SIDE_Z, 0.85];
      state.poseOutro = [sideX, -0.9, SIDE_Z, 0.72];
    } else {
      /* 窄屏：树在文字下方、贴着屏幕下沿。量出文字底边，二分出刚好放得下的最大尺寸 */
      var textEl = document.querySelector('.hero-grid > div');
      var textBottom = textEl ? textEl.getBoundingClientRect().bottom + window.scrollY : h * 0.55;
      var topNdc = 1 - 2 * (textBottom + 10) / h;         // 树顶不能高过这条线
      var fit = function (sc) {
        var zg = frontGiftZ * sc;                          // 最靠前的那个礼物
        var y = centerYAt(zg) - 0.97 * tanHalf * (camHome.z - zg) + 2.6 * sc;
        return { y: y, top: (y + 3.2 * sc - centerYAt(0)) / halfHAt(0) };
      };
      var lo = 0.15, hi = Math.min(0.72, halfHAt(0) * camera.aspect / 2.95);
      for (var k = 0; k < 18; k++) {
        var mid = (lo + hi) / 2;
        if (fit(mid).top > topNdc) { hi = mid; } else { lo = mid; }
      }
      state.poseHero = [0, fit(lo).y, 0, lo];
      state.poseLetter = [0, -0.5, -7, 0.62];              // 窄屏没有空位，树藏在贺卡后面
      var outZ = -2, outSc = 0.34;                         // 落款：小树蹲在右下角
      state.poseOutro = [halfHAt(outZ) * camera.aspect * 0.7, centerYAt(outZ) - 0.97 * halfHAt(outZ) + 2.6 * outSc, outZ, outSc];
      /* 贺卡滚出屏幕（以"翻面"按钮为准）之后，才让树换到落款的机位 */
      var flipEl = document.getElementById('flip-btn');
      var outroEl = document.getElementById('outro');
      var leave = flipEl ? (flipEl.getBoundingClientRect().bottom + window.scrollY) / h : 1.9;
      var outroTop = outroEl ? outroEl.offsetTop / h : leave;
      state.outroFrom = Math.min(leave, outroTop);
      state.outroTo = Math.max(leave, outroTop) + 0.05;
    }
    // 限制星核和礼物的大小。外层星尘在 tree.js 中独立延展到全屏。
    var available = wide ? w / 2 : w;
    var centerY = h * (1 - (state.poseHero[1] - centerYAt(0)) / halfHAt(0)) / 2;
    var margin = Math.min(centerY - (wide ? 0 : textBottom), h - centerY);
    state.orbRadius = Math.max(1, Math.min(available * C.nebula.radius, margin * 0.86)) * 2 * halfHAt(0) / h;
    for (var i = 0; i < layoutHooks.length; i++) { layoutHooks[i](); }
  }

  /* ---------- 运镜：滚动决定树的位置，鼠标决定视角 ---------- */
  function updateTree() {
    var s = U.smooth(state.scroll);                    // 首屏 → 贺卡
    var a = state.poseHero, b = state.poseLetter, c = state.poseOutro;
    var x, y, z, sc;
    if (state.wide) {
      var s2 = U.smooth(state.scroll - 1);             // 贺卡 → 落款
      x = U.lerp(U.lerp(a[0], b[0], s), c[0], s2);
      y = U.lerp(U.lerp(a[1], b[1], s), c[1], s2);
      z = U.lerp(U.lerp(a[2], b[2], s), c[2], s2);
      sc = U.lerp(U.lerp(a[3], b[3], s), c[3], s2);
    } else {
      /* 窄屏：树跟着贺卡一起滚（始终藏在它后面）；贺卡滚出屏幕后，再从右下角冒出来 */
      var t = U.smooth((state.scroll - state.outroFrom) / (state.outroTo - state.outroFrom));
      if (t > 0) {
        x = c[0]; y = c[1] - (1 - t) * 7; z = c[2]; sc = c[3];
      } else {
        var y1 = centerYAt(b[2]) + (1 - 2 * state.cardMid) * halfHAt(b[2]) - 0.3 * b[3];
        x = U.lerp(a[0], b[0], s);
        y = U.lerp(a[1], y1, s);
        z = U.lerp(a[2], b[2], s);
        sc = U.lerp(a[3], b[3], s);
      }
    }
    tree.position.set(x, y, z);
    tree.scale.setScalar(sc);
    spinner.rotation.y = state.time * 0.25 + state.spin;
  }

  /* ---------- 每帧 ---------- */
  var updaters = [];
  var last = 0, slow = 0, frames = 0;
  var scatterRate = 0;

  /* 推进 dt 秒的模拟（不含渲染） */
  function advance(dt) {
    state.time += dt;

    if (reduce) {                               // 减少动态效果：不做缓动、不跟随鼠标，直接到位
      state.scroll = state.scrollTarget;
      state.mx = 0;
      state.my = 0;
    } else {
      state.scroll += (state.scrollTarget - state.scroll) * 0.1;
      state.mx += (state.px - state.mx) * 0.06;
      state.my += (state.py - state.my) * 0.06;
    }

    /* 转动：拖动和手势只给一个角速度，松开后靠惯性慢慢停下 */
    if (reduce) {
      state.spinVel = 0;
    } else if (state.spinDrive !== null) {
      state.spinVel += (state.spinDrive - state.spinVel) * Math.min(1, dt * 5);
    } else {
      state.spinVel *= Math.exp(-3.2 * dt);
      if (Math.abs(state.spinVel) < 0.002) { state.spinVel = 0; }
    }
    state.spin += state.spinVel * dt;

    /* 两端由星尘各自缓动。中途改变手势时，短暂保留原来的速度，平滑转向。 */
    if (reduce) {
      state.scatterMix = state.scatter;
    } else if (state.scatterMix !== state.scatter) {
      var span = state.scatter ? C.tree.scatterSeconds : C.tree.gatherSeconds;
      if (!state.scatter && state.scrollTarget > 0.3) { span = Math.min(span, 1.1); }
      var rate = (state.scatter ? 1 : -1) / span;
      scatterRate = state.scatterMix === 0 || state.scatterMix === 1
        ? rate : U.lerp(scatterRate, rate, 1 - Math.exp(-dt * 14));
      state.scatterMix = U.clamp(state.scatterMix + scatterRate * dt, 0, 1);
    }

    camera.position.x = camHome.x + state.mx * 0.6;
    camera.position.y = camHome.y + state.my * 0.38;
    camera.lookAt(camLook);
    updateTree();

    for (var i = 0; i < updaters.length; i++) { updaters[i](dt); }
  }

  function render() {
    if (composer) { composer.render(); } else { renderer.render(scene, camera); }
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    advance(dt);
    render();

    /* 帧率跟不上时自动降画质：先降分辨率，再关辉光 */
    frames++;
    if (frames > 40) {
      if (dt > 0.03) { slow++; } else { slow = Math.max(0, slow - 1); }
      if (slow > 45 && state.quality > 0) {
        state.quality--;
        slow = 0;
        frames = 0;
        if (state.quality === 1) {
          pixelRatio = Math.min(pixelRatio, 1.25);
          if (composer) { composer.setPixelRatio(pixelRatio); }
        } else {
          pixelRatio = 1;
          composer = null;
        }
        renderer.setPixelRatio(pixelRatio);
        layout();
      }
    }

    if (X.stage.onFrame) { X.stage.onFrame(dt); }
    requestAnimationFrame(frame);
  }

  /* 减少动态效果时没有动画循环：每次有变化，直接画出结果 */
  function redraw() {
    if (!reduce) { return; }
    advance(0);
    render();
    if (X.stage.onFrame) { X.stage.onFrame(0); }
  }

  /* 星云内的坐标 → 世界坐标。补偿离轴透视，让前后两层围绕同一个投影中心。 */
  function orbPoint(out, x, y, z) {
    var c = tree.position, r = state.orbRadius;
    var depth = z * r / (camHome.z - c.z);
    return out.set(c.x * (1 - depth) + x * r, c.y + y * r - (c.y - camHome.y) * depth, c.z + z * r);
  }

  /* ---------- 对外接口 ---------- */
  var raycaster = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var tmp = new THREE.Vector3();
  var pickRoots = [];

  /* 屏幕坐标（-1..1）→ 镜头前方 dist 处的世界坐标 */
  function skyPoint(nx, ny, dist) {
    camera.updateMatrixWorld();
    var v = new THREE.Vector3(nx, ny, 0.5).unproject(camera);
    return camera.position.clone().add(v.sub(camera.position).normalize().multiplyScalar(dist));
  }

  /* 世界坐标 → 屏幕像素 */
  function project(v) {
    tmp.copy(v).project(camera);
    return {
      x: (tmp.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmp.y * 0.5 + 0.5) * window.innerHeight,
      behind: tmp.z > 1
    };
  }

  /* 点了屏幕上的这一点，碰到了什么：树 / 礼物 / 愿望星 */
  function pick(nx, ny) {
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(pickRoots, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      while (o && !o.userData.kind) { o = o.parent; }
      if (o === tree && state.scatter) { continue; }   // 星云中不让隐形树挡住礼物
      if (o) { return { kind: o.userData.kind, index: o.userData.index, point: hits[i].point }; }
    }
    return null;
  }

  /* 树的局部坐标 → 屏幕像素 */
  function treePoint(x, y, z) {
    tmp.set(x, y, z).applyMatrix4(tree.matrixWorld).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-tmp.y * 0.5 + 0.5) * window.innerHeight };
  }

  /* 树连同礼物在屏幕上的矩形和轮廓（给"拖动区"用），单位是 CSS 像素 */
  var TREE_BOX = [[-2.5, -2.65, -1.95], [2.5, 3.3, 2.4]];
  function treeRect() {
    tree.updateMatrixWorld();
    camera.updateMatrixWorld();
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i < 8; i++) {
      tmp.set(i & 1 ? TREE_BOX[1][0] : TREE_BOX[0][0], i & 2 ? TREE_BOX[1][1] : TREE_BOX[0][1], i & 4 ? TREE_BOX[1][2] : TREE_BOX[0][2]);
      tmp.applyMatrix4(tree.matrixWorld).project(camera);
      var px = (tmp.x * 0.5 + 0.5) * window.innerWidth, py = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
      if (px < x0) { x0 = px; }
      if (px > x1) { x1 = px; }
      if (py < y0) { y0 = py; }
      if (py > y1) { y1 = py; }
    }
    return {
      left: x0, top: y0, right: x1, bottom: y1,
      peak: treePoint(0, 3.4, 0.4),                 // 树顶
      shoulderL: treePoint(-2.45, -1.45, 1),        // 礼物上沿的左、右两点
      shoulderR: treePoint(2.45, -1.45, 1)
    };
  }

  X.stage = {
    THREE: THREE, renderer: renderer, scene: scene, camera: camera, tree: tree, spinner: spinner,
    state: state, reduce: reduce,
    tex: { glow: glowTex, flare: flareTex },
    MOON_Z: MOON_Z, SIDE_Z: SIDE_Z, AURORA_Z: AURORA_Z,
    tanHalf: tanHalf, halfHAt: halfHAt, centerYAt: centerYAt,
    skyPoint: skyPoint, project: project, orbPoint: orbPoint,
    addUpdater: function (fn) { updaters.push(fn); },
    addLayoutHook: function (fn) { layoutHooks.push(fn); fn(); },
    addPickRoot: function (o) { pickRoots.push(o); },
    pick: pick, treeRect: treeRect, redraw: redraw,
    setScroll: function (p, cardMid) { state.scrollTarget = p; if (cardMid !== undefined) { state.cardMid = cardMid; } redraw(); },
    setPointer: function (nx, ny) { state.px = nx; state.py = ny; },
    setScatter: function (on) {
      on = on ? 1 : 0;
      if (state.scatter === on) { return false; }
      state.scatter = on;
      if (X.stage.onScatter) { X.stage.onScatter(on); }
      redraw();
      return true;
    },
    spinBy: function (rad) { state.spin += rad; redraw(); },
    setSpinVel: function (v) { state.spinVel = U.clamp(v, -5, 5); },
    driveSpin: function (v) { state.spinDrive = (v === null || v === undefined) ? null : U.clamp(v, -3, 3); },
    onChange: null,          // 点灯 / 拆礼物 / 全亮（ui.js 用它改提示文字）
    onScatter: null,         // 散开 / 聚合状态变了（gestures.js 用它改按钮文字）
    onFrame: null            // 每帧渲染之后（pointer.js 用它做悬停和标签）
  };

  layout();
  buildComposer(window.innerWidth, window.innerHeight);
  layout();
  updateTree();
  renderer.render(scene, camera);

  window.addEventListener('resize', function () {
    layout();
    redraw();
  });
  window.addEventListener('load', function () {       // 字体到位后文字高度可能变，再量一次；减少动态效果时顺便重画
    layout();
    redraw();
  });

  if (!reduce) { requestAnimationFrame(frame); }
})();
