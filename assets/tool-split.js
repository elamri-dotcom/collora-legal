/* Split one photo into a seamless Instagram carousel, or into a profile grid. Runs on-device.
   data-mode="carousel": 2–10 slides, 1:1 or 4:5.
   data-mode="grid": 3 columns × 1–4 rows. 3:4 tiles match the current profile grid: each post is
   uploaded at 4:5 (1080×1350) and the grid shows its middle 3:4, so neighbours share a hidden 34 px strip. */
(function () {
  'use strict';
  var root = document.getElementById('tool'); if (!root) return;
  var $ = function (s) { return root.querySelector(s); };
  var grid = root.dataset.mode === 'grid';
  var state = { img: null, n: 3, rows: 3, shape: grid ? '3:4' : '4:5', zoom: 1, fx: .5, fy: .5 };
  var canvas = $('canvas.out'), ctx = canvas.getContext('2d'), drop = $('.drop'), input = $('input[type=file]');
  var dl = $('.dl'), change = $('.add');

  // Geometry of the whole design (in export pixels) and of every tile.
  function geo() {
    var tiles = [], W, H, bleed = 0;
    if (!grid) {
      var th = state.shape === '1:1' ? 1080 : 1350;
      W = state.n * 1080; H = th;
      for (var i = 0; i < state.n; i++) tiles.push({ x: i * 1080, y: 0, w: 1080, h: th, label: i + 1 });
    } else if (state.shape === '1:1') {
      W = 3 * 1080; H = state.rows * 1080;
      for (var r = 0; r < state.rows; r++) for (var c = 0; c < 3; c++)
        tiles.push({ x: c * 1080, y: r * 1080, w: 1080, h: 1080, vx: c * 1080, vw: 1080, label: state.rows * 3 - (r * 3 + c) });
    } else {
      var VW = 1012; bleed = 34;
      W = 3 * VW + 2 * bleed; H = state.rows * 1350;
      for (var r2 = 0; r2 < state.rows; r2++) for (var c2 = 0; c2 < 3; c2++)
        tiles.push({ x: c2 * VW, y: r2 * 1350, w: 1080, h: 1350, vx: bleed + c2 * VW, vw: VW, label: state.rows * 3 - (r2 * 3 + c2) });
    }
    return { W: W, H: H, bleed: bleed, tiles: tiles };
  }

  function render() {
    var has = !!state.img;
    drop.hidden = has; canvas.hidden = !has; dl.disabled = !has; change.disabled = !has; $('.hint').hidden = !has;
    root.classList.toggle('ready', has);
    if (!has) return;
    var g = geo(), k = Math.min(1, 1500 / g.W, 1500 / g.H);
    canvas.width = Math.round(g.W * k); canvas.height = Math.round(g.H * k);
    CT.drawCover(ctx, state.img, 0, 0, canvas.width, canvas.height, state.fx, state.fy, state.zoom);
    ctx.save();
    // Hidden outer strips of a 3:4 grid
    if (g.bleed) {
      ctx.fillStyle = 'rgba(20,21,28,.55)';
      ctx.fillRect(0, 0, g.bleed * k, canvas.height);
      ctx.fillRect(canvas.width - g.bleed * k, 0, g.bleed * k, canvas.height);
    }
    // Dividing lines and numbers
    var lw = Math.max(2, canvas.width / 400);
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = lw;
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 4;
    g.tiles.forEach(function (t) {
      var x = (grid ? t.vx : t.x) * k, w = (grid ? t.vw : t.w) * k, y = t.y * k, h = t.h * k;
      ctx.strokeRect(x, y, w, h);
    });
    ctx.shadowBlur = 0;
    var t0 = g.tiles[0], fs = Math.max(14, Math.min(grid ? t0.vw : t0.w, t0.h) * k / (grid ? 4.5 : 4));
    ctx.font = '800 ' + Math.round(fs) + 'px Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    g.tiles.forEach(function (t) {
      var cx = ((grid ? t.vx : t.x) + (grid ? t.vw : t.w) / 2) * k, cy = (t.y + t.h / 2) * k, r = fs * .85;
      ctx.fillStyle = 'rgba(20,21,28,.62)';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(String(t.label), cx, cy + fs * .04);
    });
    ctx.restore();
  }

  function load(files) {
    CT.loadFiles(files, 1).then(function (r) { if (r[0]) { state.img = r[0].img; state.fx = state.fy = .5; state.zoom = 1; $('#zoom').value = 1; render(); } });
  }
  CT.setupDrop(drop, input, load);
  change.addEventListener('click', function () { input.click(); });

  if (grid) CT.seg($('.seg[data-name=rows]'), function (v) { state.rows = +v; render(); });
  else $('#count').addEventListener('input', function (e) { state.n = +e.target.value; $('#count-v').textContent = e.target.value; render(); });
  CT.seg($('.seg[data-name=shape]'), function (v) { state.shape = v; render(); });
  $('#zoom').addEventListener('input', function (e) { state.zoom = +e.target.value; render(); });

  var drag = null;
  canvas.addEventListener('pointerdown', function (e) {
    if (!state.img) return;
    var pt = CT.canvasPoint(canvas, e), r = CT.coverRect(state.img.naturalWidth, state.img.naturalHeight, canvas.width, canvas.height, state.fx, state.fy, state.zoom);
    drag = { x: pt.x, y: pt.y, fx: state.fx, fy: state.fy, ox: (state.img.naturalWidth - r.sw) * r.scale, oy: (state.img.naturalHeight - r.sh) * r.scale };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var pt = CT.canvasPoint(canvas, e);
    if (drag.ox > 0) state.fx = CT.clamp(drag.fx - (pt.x - drag.x) / drag.ox, 0, 1);
    if (drag.oy > 0) state.fy = CT.clamp(drag.fy - (pt.y - drag.y) / drag.oy, 0, 1);
    render();
  });
  ['pointerup', 'pointercancel'].forEach(function (t) { canvas.addEventListener(t, function () { drag = null; }); });

  dl.addEventListener('click', function () {
    var g = geo(), img = state.img;
    var r = CT.coverRect(img.naturalWidth, img.naturalHeight, g.W, g.H, state.fx, state.fy, state.zoom);
    var order = g.tiles.slice().sort(function (a, b) { return a.label - b.label; });
    CT.busy(dl, true);
    Promise.all(order.map(function (t) {
      var c = document.createElement('canvas'); c.width = t.w; c.height = t.h;
      c.getContext('2d').drawImage(img, r.sx + t.x / r.scale, r.sy + t.y / r.scale, t.w / r.scale, t.h / r.scale, 0, 0, t.w, t.h);
      return CT.toBlob(c).then(function (b) {
        var name = grid ? 'grid-post-' + t.label + '-of-' + g.tiles.length + '.jpg' : 'carousel-slide-' + t.label + '.jpg';
        return { blob: b, name: name };
      });
    })).then(function (items) { return CT.save(items, grid ? 'collora-instagram-grid.zip' : 'collora-carousel.zip'); })
      .finally(function () { CT.busy(dl, false); });
  });

  render();
})();
