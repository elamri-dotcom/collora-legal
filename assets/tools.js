/* Collora free tools: shared helpers. Everything runs in the browser; no photo ever leaves the device. */
(function () {
  'use strict';

  var coarse = matchMedia('(pointer:coarse)').matches;

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { resolve({ img: img, name: file.name, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not open ' + file.name)); };
      img.src = url;
    });
  }

  function loadFiles(list, max) {
    var files = [].slice.call(list || []).filter(function (f) { return /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name); });
    if (max) files = files.slice(0, max);
    return Promise.all(files.map(function (f) { return loadImage(f).catch(function () { return null; }); }))
      .then(function (r) { return r.filter(Boolean); });
  }

  // A drop zone: click or keyboard opens the picker, files can also be dropped anywhere on the zone.
  function setupDrop(zone, input, onFiles) {
    zone.addEventListener('click', function (e) { if (e.target !== input) input.click(); });
    zone.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    input.addEventListener('change', function () { if (input.files.length) onFiles(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(function (t) {
      zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (t) {
      zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove('over'); });
    });
    zone.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) onFiles(e.dataTransfer.files); });
  }

  // Source rectangle for drawing an image to fill a w×h box ("cover"), with a focal point and zoom.
  function coverRect(iw, ih, w, h, fx, fy, zoom) {
    var s = Math.max(w / iw, h / ih) * (zoom || 1);
    var sw = w / s, sh = h / s;
    return { sx: (iw - sw) * clamp(fx, 0, 1), sy: (ih - sh) * clamp(fy, 0, 1), sw: sw, sh: sh, scale: s };
  }

  function drawCover(ctx, img, x, y, w, h, fx, fy, zoom) {
    var r = coverRect(img.naturalWidth, img.naturalHeight, w, h, fx, fy, zoom);
    ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, x, y, w, h);
  }

  function drawContain(ctx, img, x, y, w, h) {
    var s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  // A soft blurred version of the image that fills the box. Works in every browser: shrink, then scale up.
  function drawBlur(ctx, img, x, y, w, h) {
    if (typeof ctx.filter === 'string') {
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      ctx.filter = 'blur(' + Math.round(Math.max(w, h) / 28) + 'px) brightness(0.9)';
      drawCover(ctx, img, x - w * 0.08, y - h * 0.08, w * 1.16, h * 1.16, 0.5, 0.5, 1);
      ctx.restore();
      return;
    }
    var t = document.createElement('canvas');
    t.width = 24; t.height = Math.max(1, Math.round(24 * h / w));
    var tc = t.getContext('2d');
    drawCover(tc, img, 0, 0, t.width, t.height, 0.5, 0.5, 1);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(t, 0, 0, t.width, t.height, x - w * 0.05, y - h * 0.05, w * 1.1, h * 1.1);
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function toBlob(canvas, q) {
    return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', q || 0.92); });
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  // ---- Minimal ZIP writer (stored, no compression: JPEGs are already compressed)
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function zip(files) {
    return Promise.all(files.map(function (f) { return f.blob.arrayBuffer(); })).then(function (bufs) {
      var enc = new TextEncoder(), parts = [], central = [], offset = 0;
      var d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
        date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
      bufs.forEach(function (buf, i) {
        var data = new Uint8Array(buf), name = enc.encode(files[i].name), crc = crc32(data);
        var h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
        h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
        h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
        parts.push(h, name, data);
        var c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
        c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
        c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
        c.setUint32(42, offset, true);
        central.push(c, name);
        offset += 30 + name.length + data.length;
      });
      var size = central.reduce(function (s, p) { return s + p.byteLength; }, 0);
      var e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
      e.setUint32(12, size, true); e.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [e]), { type: 'application/zip' });
    });
  }

  // Save one or more JPEGs. On phones the share sheet lets people "Save Image" straight to Photos;
  // elsewhere one file downloads directly and several come as a ZIP.
  function save(items, zipName) {
    var files = items.map(function (it) { return new File([it.blob], it.name, { type: 'image/jpeg' }); });
    if (coarse && navigator.canShare && navigator.canShare({ files: files })) {
      return navigator.share({ files: files }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        return fallback();
      });
    }
    return fallback();
    function fallback() {
      if (items.length === 1) { download(items[0].blob, items[0].name); return Promise.resolve(); }
      return zip(items).then(function (z) { download(z, zipName || 'collora-images.zip'); });
    }
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // Segmented buttons: <div class="seg" data-name="x"><button data-v="..." aria-pressed>
  function seg(root, onChange) {
    var bs = [].slice.call(root.querySelectorAll('button'));
    bs.forEach(function (b) {
      b.type = 'button';
      b.addEventListener('click', function () {
        bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        onChange(b.dataset.v, b);
      });
    });
    return {
      set: function (v) { bs.forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.v === String(v)); }); },
      get: function () { var on = bs.filter(function (x) { return x.getAttribute('aria-pressed') === 'true'; })[0]; return on && on.dataset.v; }
    };
  }

  // Map a pointer event to canvas pixel coordinates.
  function canvasPoint(canvas, e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
  }

  function busy(btn, on, text) {
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = text || 'Preparing…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }

  window.CT = {
    coarse: coarse, loadFiles: loadFiles, setupDrop: setupDrop, coverRect: coverRect, drawCover: drawCover,
    drawContain: drawContain, drawBlur: drawBlur, roundRect: roundRect, toBlob: toBlob, download: download,
    zip: zip, save: save, clamp: clamp, seg: seg, canvasPoint: canvasPoint, busy: busy
  };
})();
