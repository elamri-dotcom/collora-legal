/* Free online collage maker: up to 9 photos, grid layouts, spacing, corners, background. Runs on-device. */
(function () {
  'use strict';
  var root = document.getElementById('tool'); if (!root) return;
  var $ = function (s) { return root.querySelector(s); };
  var MAX = 9, BASE = 1080;

  // ---- Layouts: arrays of [x, y, w, h] in 0..1
  function rows(spec) { var out = [], R = spec.length; spec.forEach(function (c, r) { for (var i = 0; i < c; i++) out.push([i / c, r / R, 1 / c, 1 / R]); }); return out; }
  function cols(spec) { return rows(spec).map(function (a) { return [a[1], a[0], a[3], a[2]]; }); }
  var T = 1 / 3, TT = 2 / 3;
  var LAYOUTS = {
    1: [[[0, 0, 1, 1]]],
    2: [cols([1, 1]), rows([1, 1]), [[0, 0, .62, 1], [.62, 0, .38, 1]], [[0, 0, 1, .62], [0, .62, 1, .38]]],
    3: [rows([1, 2]), cols([1, 2]), rows([2, 1]), cols([2, 1]), cols([1, 1, 1]), rows([1, 1, 1])],
    4: [rows([2, 2]), cols([1, 3]), rows([1, 3]), rows([3, 1]), cols([3, 1]), cols([1, 1, 1, 1])],
    5: [rows([2, 3]), rows([3, 2]), cols([2, 3]), cols([3, 2]),
        [[0, 0, .5, 1], [.5, 0, .25, .5], [.75, 0, .25, .5], [.5, .5, .25, .5], [.75, .5, .25, .5]]],
    6: [rows([3, 3]), rows([2, 2, 2]), cols([3, 3]),
        [[0, 0, TT, TT], [TT, 0, T, T], [TT, T, T, T], [0, TT, T, T], [T, TT, T, T], [TT, TT, T, T]],
        rows([1, 2, 3])],
    7: [rows([3, 4]), rows([4, 3]), rows([2, 3, 2]), rows([3, 1, 3]), cols([3, 4])],
    8: [rows([4, 4]), rows([3, 2, 3]), rows([2, 2, 2, 2]), cols([4, 4]), rows([2, 3, 3])],
    9: [rows([3, 3, 3]), rows([4, 1, 4]), rows([2, 3, 4]), cols([3, 3, 3])]
  };
  var RATIOS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] };

  var state = { photos: [], layout: 0, ratio: '4:5', spacing: 16, radius: 0, bg: '#ffffff', sel: -1 };
  var canvas = $('canvas.out'), ctx = canvas.getContext('2d');
  var drop = $('.drop'), input = $('input[type=file]'), hint = $('.hint');
  var layoutsEl = $('.layouts'), dl = $('.dl'), addBtn = $('.add'), clearBtn = $('.clear');

  function layoutsFor(n) { return (LAYOUTS[n] || []).filter(Boolean); }

  function cells(W, H) {
    var s = state.spacing * W / BASE, L = layoutsFor(state.photos.length)[state.layout] || [];
    var ax = s / 2, ay = s / 2, aw = W - s, ah = H - s;
    return L.map(function (r) {
      return { x: ax + r[0] * aw + s / 2, y: ay + r[1] * ah + s / 2, w: r[2] * aw - s, h: r[3] * ah - s };
    });
  }

  function draw(target, W, H, preview) {
    var c = target.getContext('2d');
    target.width = W; target.height = H;
    c.fillStyle = state.bg; c.fillRect(0, 0, W, H);
    var rad = state.radius * W / BASE;
    cells(W, H).forEach(function (cell, i) {
      var p = state.photos[i]; if (!p || cell.w <= 0 || cell.h <= 0) return;
      c.save();
      CT.roundRect(c, cell.x, cell.y, cell.w, cell.h, rad); c.clip();
      CT.drawCover(c, p.img, cell.x, cell.y, cell.w, cell.h, p.fx, p.fy, 1);
      c.restore();
      if (preview && i === state.sel) {
        c.save(); c.lineWidth = Math.max(4, W / 180); c.strokeStyle = '#4F46E5';
        CT.roundRect(c, cell.x + c.lineWidth / 2, cell.y + c.lineWidth / 2, cell.w - c.lineWidth, cell.h - c.lineWidth, rad); c.stroke(); c.restore();
      }
    });
  }

  function render() {
    var has = state.photos.length > 0;
    drop.hidden = has; canvas.hidden = !has; hint.hidden = !has;
    dl.disabled = !has; addBtn.disabled = state.photos.length >= MAX; clearBtn.disabled = !has;
    root.classList.toggle('ready', has);
    if (!has) return;
    var size = RATIOS[state.ratio];
    draw(canvas, size[0], size[1], true);
  }

  function buildLayoutButtons() {
    var list = layoutsFor(Math.max(1, state.photos.length));
    if (state.layout >= list.length) state.layout = 0;
    layoutsEl.innerHTML = '';
    list.forEach(function (L, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', i === state.layout);
      b.setAttribute('aria-label', 'Layout ' + (i + 1));
      b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true">' + L.map(function (r) {
        return '<rect x="' + (r[0] * 40 + 1.5) + '" y="' + (r[1] * 40 + 1.5) + '" width="' + Math.max(1, r[2] * 40 - 3) + '" height="' + Math.max(1, r[3] * 40 - 3) + '" rx="2"/>';
      }).join('') + '</svg>';
      b.addEventListener('click', function () { state.layout = i; buildLayoutButtons(); render(); });
      layoutsEl.appendChild(b);
    });
  }

  function addFiles(files) {
    CT.loadFiles(files, MAX - state.photos.length).then(function (imgs) {
      imgs.forEach(function (o) { state.photos.push({ img: o.img, fx: .5, fy: .5 }); });
      state.sel = -1; state.layout = 0;
      buildLayoutButtons(); render();
    });
  }

  CT.setupDrop(drop, input, addFiles);
  addBtn.addEventListener('click', function () { input.click(); });
  clearBtn.addEventListener('click', function () { state.photos = []; state.sel = -1; buildLayoutButtons(); render(); });

  CT.seg($('.seg[data-name=ratio]'), function (v) { state.ratio = v; render(); });
  $('#sp').addEventListener('input', function (e) { state.spacing = +e.target.value; render(); });
  $('#rd').addEventListener('input', function (e) { state.radius = +e.target.value; render(); });
  var sw = [].slice.call(root.querySelectorAll('.sw button'));
  function setBg(c, btn) { state.bg = c; sw.forEach(function (b) { b.setAttribute('aria-pressed', b === btn); }); render(); }
  sw.forEach(function (b) { b.type = 'button'; b.addEventListener('click', function () { setBg(b.dataset.c, b); }); });
  var picker = $('.sw input[type=color]');
  if (picker) picker.addEventListener('input', function () { setBg(picker.value, null); });

  // ---- Drag a photo to reposition it inside its cell; tap two photos to swap them.
  var drag = null;
  function cellAt(pt) {
    var cs = cells(canvas.width, canvas.height);
    for (var i = 0; i < cs.length; i++) { var c = cs[i]; if (pt.x >= c.x && pt.x <= c.x + c.w && pt.y >= c.y && pt.y <= c.y + c.h) return i; }
    return -1;
  }
  canvas.addEventListener('pointerdown', function (e) {
    var pt = CT.canvasPoint(canvas, e), i = cellAt(pt);
    if (i < 0 || !state.photos[i]) return;
    var c = cells(canvas.width, canvas.height)[i], p = state.photos[i];
    var r = CT.coverRect(p.img.naturalWidth, p.img.naturalHeight, c.w, c.h, p.fx, p.fy, 1);
    drag = { i: i, x: pt.x, y: pt.y, fx: p.fx, fy: p.fy, ox: (p.img.naturalWidth - r.sw) * r.scale, oy: (p.img.naturalHeight - r.sh) * r.scale, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var pt = CT.canvasPoint(canvas, e), dx = pt.x - drag.x, dy = pt.y - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    var p = state.photos[drag.i];
    if (drag.ox > 0) p.fx = CT.clamp(drag.fx - dx / drag.ox, 0, 1);
    if (drag.oy > 0) p.fy = CT.clamp(drag.fy - dy / drag.oy, 0, 1);
    render();
  });
  function end() {
    if (!drag) return;
    if (!drag.moved) {
      if (state.sel >= 0 && state.sel !== drag.i) {
        var t = state.photos[state.sel]; state.photos[state.sel] = state.photos[drag.i]; state.photos[drag.i] = t; state.sel = -1;
      } else state.sel = state.sel === drag.i ? -1 : drag.i;
      render();
    }
    drag = null;
  }
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', function () { drag = null; });

  dl.addEventListener('click', function () {
    var size = RATIOS[state.ratio], out = document.createElement('canvas');
    state.sel = -1; render();
    draw(out, size[0], size[1], false);
    CT.busy(dl, true);
    CT.toBlob(out).then(function (b) { return CT.save([{ blob: b, name: 'collora-collage.jpg' }]); })
      .finally(function () { CT.busy(dl, false); });
  });

  buildLayoutButtons(); render();
})();
