/* Resize a photo for Instagram without cropping (or crop to fill). Runs on-device. */
(function () {
  'use strict';
  var root = document.getElementById('tool'); if (!root) return;
  var $ = function (s) { return root.querySelector(s); };
  var SIZES = { '4:5': [1080, 1350], '1:1': [1080, 1080], '9:16': [1080, 1920], '1.91:1': [1080, 566] };
  var state = { img: null, ratio: '4:5', mode: 'fit', bg: 'blur', color: '#ffffff', pad: 0, zoom: 1, fx: .5, fy: .5 };
  var canvas = $('canvas.out'), drop = $('.drop'), input = $('input[type=file]'), dl = $('.dl'), change = $('.add');
  var fitOnly = [].slice.call(root.querySelectorAll('.fit-only')), fillOnly = [].slice.call(root.querySelectorAll('.fill-only'));

  function draw(target) {
    var s = SIZES[state.ratio], W = s[0], H = s[1], c = target.getContext('2d'), img = state.img;
    target.width = W; target.height = H;
    if (state.mode === 'fill') { CT.drawCover(c, img, 0, 0, W, H, state.fx, state.fy, state.zoom); return; }
    if (state.bg === 'blur') CT.drawBlur(c, img, 0, 0, W, H);
    else { c.fillStyle = state.bg === 'color' ? state.color : state.bg; c.fillRect(0, 0, W, H); }
    var p = state.pad * W / 1080;
    CT.drawContain(c, img, p, p, W - 2 * p, H - 2 * p);
  }

  function render() {
    var has = !!state.img;
    drop.hidden = has; canvas.hidden = !has; dl.disabled = !has; change.disabled = !has;
    root.classList.toggle('ready', has);
    fitOnly.forEach(function (el) { el.hidden = state.mode !== 'fit'; });
    fillOnly.forEach(function (el) { el.hidden = state.mode !== 'fill'; });
    $('.hint').hidden = !has || state.mode !== 'fill';
    if (has) draw(canvas);
  }

  function load(files) {
    CT.loadFiles(files, 1).then(function (r) { if (r[0]) { state.img = r[0].img; state.fx = state.fy = .5; render(); } });
  }
  CT.setupDrop(drop, input, load);
  change.addEventListener('click', function () { input.click(); });

  CT.seg($('.seg[data-name=ratio]'), function (v) { state.ratio = v; render(); });
  CT.seg($('.seg[data-name=mode]'), function (v) { state.mode = v; render(); });
  var picker = $('input[type=color]');
  picker.addEventListener('input', function () { state.bg = 'color'; state.color = picker.value; bgSeg.set('color'); render(); });
  var bgSeg = CT.seg($('.seg[data-name=bg]'), function (v) { state.bg = v; if (v === 'color') state.color = picker.value; render(); });
  $('#pad').addEventListener('input', function (e) { state.pad = +e.target.value; render(); });
  $('#zoom').addEventListener('input', function (e) { state.zoom = +e.target.value; render(); });

  // Drag to reposition when cropping
  var drag = null;
  canvas.addEventListener('pointerdown', function (e) {
    if (state.mode !== 'fill' || !state.img) return;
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
    var out = document.createElement('canvas'); draw(out);
    CT.busy(dl, true);
    CT.toBlob(out).then(function (b) { return CT.save([{ blob: b, name: 'instagram-' + state.ratio.replace(':', 'x') + '.jpg' }]); })
      .finally(function () { CT.busy(dl, false); });
  });

  render();
})();
