/* 开场只在封面可见时绘制，不改动贺卡本身的 3D 场景。 */
(function () {
  'use strict';
  var cover = document.getElementById('intro');
  var enter = document.getElementById('enter-card');
  var canvas = enter.querySelector('canvas'), ctx = canvas.getContext('2d');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var frame, opened = null, width, height, radius;
  var stars = [], dust = [];
  var tau = Math.PI * 2;

  function finish() {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resize);
    canvas.width = canvas.height = 0;
    document.documentElement.classList.remove('intro-active');
    if (cover.close) { cover.close(); }
    cover.remove();
  }

  function reveal(e) {
    e.stopPropagation();
    if (opened !== null) { return; }
    opened = performance.now();
    if (reduce) { finish(); return; }
    cover.classList.add('opening');
    window.setTimeout(finish, 1460);
  }

  // 原生按钮同时支持点击、触屏、回车和空格。让音乐和揭幕共用此次点击。
  enter.addEventListener('click', reveal);
  cover.addEventListener('keydown', function (e) { e.stopPropagation(); });
  cover.addEventListener('cancel', function (e) { e.preventDefault(); enter.click(); });
  document.documentElement.classList.add('intro-active');
  if (cover.showModal) { cover.showModal(); }
  else { cover.setAttribute('open', ''); enter.focus(); }
  if (!ctx) { return; }

  // 星点使用归一化坐标，旋转手机时不需要重新撒一遍。
  function seed() {
    return { x: Math.random(), y: Math.random(), phase: Math.random() * tau, size: Math.random() };
  }
  for (var i = 0; i < 560; i++) { stars.push(seed()); }
  for (var j = 0; j < 380; j++) { dust.push(seed()); }

  function glint(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - 1.5 * r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + 1.5 * r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - 1.5 * r);
    ctx.fill();
  }

  function draw(now) {
    var time = reduce ? 0 : now / 1000;
    var t = opened === null ? 0 : Math.max(0, Math.min(1, (now - opened - 180) / 1250));
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#e3efff';
    var count = Math.min(stars.length, Math.ceil(width * height / 1800));
    for (var i = 0; i < count; i++) {
      var s = stars[i], size = 0.6 + s.size * s.size * 1.6;
      var x = s.x * width, y = (s.y * height + time * size * 3) % height;
      ctx.globalAlpha = 0.52 + 0.34 * Math.sin(time * 1.3 + s.phase);
      if (i % 19 === 0) { glint(x, y, size * 2.5); }
      else { ctx.fillRect(x, y, size, size); }
    }

    // 椭圆星带在拆封时向屏幕边缘舒展，中心的柔光随之熄灭。
    ctx.save();
    ctx.translate(width * 0.5, height * 0.37);
    ctx.rotate(-0.22);
    ctx.globalAlpha = 0.48 + 0.52 * Math.sin(Math.PI * t);
    var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * (1.25 + t));
    glow.addColorStop(0, '#fff4cd');
    glow.addColorStop(0.4, '#ffba634d');
    glow.addColorStop(1, '#f7ad5200');
    ctx.fillStyle = glow;
    ctx.fillRect(-3 * radius, -3 * radius, 6 * radius, 6 * radius);
    var distance = Math.hypot(width, height) * t * t;
    for (var k = 0; k < dust.length; k++) {
      var p = dust[k];
      var angle = p.phase + time * (0.08 + 0.08 * p.size) + t * 0.58;
      var orbit = radius * (0.87 + 0.32 * p.x);
      var flight = distance * (0.18 + p.y);
      var dx = Math.cos(angle) * (orbit + flight);
      var dy = Math.sin(angle) * (orbit * 0.36 + flight) + radius * (p.y - 0.5) * 0.23;
      ctx.globalAlpha = 0.56 + 0.42 * Math.sin(time * 1.8 + p.x * tau);
      ctx.fillStyle = k % 4 ? '#ffda8b' : '#fff8df';
      if (k % 23 === 0) { glint(dx, dy, 3 + 4 * p.size); }
      else { ctx.fillRect(dx, dy, 0.6 + 1.7 * p.size, 0.6 + 1.7 * p.size); }
    }
    ctx.restore();
    if (!reduce) { frame = requestAnimationFrame(draw); }
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = enter.clientWidth;
    height = enter.clientHeight;
    radius = Math.min(width * 0.39, height * 0.3, 252);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  window.addEventListener('resize', resize);
  resize();
})();
