// Eternal Land — blank, to-scale map view.
// Map bounds come from data/eternal-land-map-bounds.json, derived from real in-game
// tile coordinates (verified formula: screenX = 112*(tileX+1), screenY = -81*(tileY+1)).
// No points of interest are plotted yet — this is just the base map at true scale.
(function () {
  'use strict';

  var canvas = document.getElementById('elmCanvas');
  var ctx = canvas.getContext('2d');
  var infoEl = document.getElementById('elmInfo');
  var legendEl = document.getElementById('elmLegend');
  var tooltipEl = document.getElementById('elmTooltip');

  var bounds = null;
  var view = { zoom: 1, offsetX: 0, offsetY: 0 };

  var dragging = false;
  var dragMoved = 0;
  var lastMouseX = 0, lastMouseY = 0;

  var entities = [];
  var TYPE_META = {
    NWICity: { label: 'City', color: '#eab308', radius: 8 },
    NWIFRWorldBoss: { label: 'World Boss', color: '#ef4444', radius: 6 },
    NWISGHotSpringContent: { label: 'Hot Spring', color: '#38bdf8', radius: 5 },
    NWIExpeditionBase: { label: 'Expedition Base', color: '#f97316', radius: 4 },
    NWIWorldSpecialResource: { label: 'Special Resource', color: '#22c55e', radius: 3 },
    NWIResource: { label: 'Resource', color: '#a16207', radius: 3 },
    NWITerritoryContent: { label: 'Alliance Wall', color: '#9ca3af', radius: 2 }
  };
  // Walls are just raw points (no shape/orientation data), so default them off to avoid clutter.
  var activeTypes = {
    NWICity: true,
    NWIFRWorldBoss: true,
    NWISGHotSpringContent: true,
    NWIExpeditionBase: true,
    NWIWorldSpecialResource: true,
    NWIResource: true,
    NWITerritoryContent: false
  };

  function worldToScreen(wx, wy) {
    return { x: wx * view.zoom + view.offsetX, y: wy * view.zoom + view.offsetY };
  }
  function screenToWorld(sx, sy) {
    return { x: (sx - view.offsetX) / view.zoom, y: (sy - view.offsetY) / view.zoom };
  }

  function resizeCanvas() {
    var rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(200, Math.floor(rect.width));
    canvas.height = Math.max(200, Math.floor(rect.height));
    draw();
  }

  function fitView() {
    if (!bounds) return;
    var w = bounds.maxTileX - bounds.minTileX;
    var h = bounds.maxTileY - bounds.minTileY;
    var pad = 40;
    var zoomX = (canvas.width - pad * 2) / w;
    var zoomY = (canvas.height - pad * 2) / h;
    view.zoom = Math.min(zoomX, zoomY);
    var cx = (bounds.minTileX + bounds.maxTileX) / 2;
    var cy = (bounds.minTileY + bounds.maxTileY) / 2;
    view.offsetX = canvas.width / 2 - cx * view.zoom;
    view.offsetY = canvas.height / 2 - cy * view.zoom;
  }

  function niceGridStep(zoom) {
    // pick a tile step so grid lines land roughly 40-100px apart on screen
    var steps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000];
    for (var i = 0; i < steps.length; i++) {
      if (steps[i] * zoom >= 40) return steps[i];
    }
    return steps[steps.length - 1];
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!bounds) return;
    var styles = getComputedStyle(document.documentElement);
    var borderColor = styles.getPropertyValue('--border').trim() || '#333';
    var surface2 = styles.getPropertyValue('--surface2').trim() || '#181e30';
    var gold = styles.getPropertyValue('--gold').trim() || '#c9a84c';
    var textDim = styles.getPropertyValue('--text-dim').trim() || '#888';

    var topLeft = worldToScreen(bounds.minTileX, bounds.minTileY);
    var bottomRight = worldToScreen(bounds.maxTileX, bounds.maxTileY);

    // map background
    ctx.fillStyle = surface2;
    ctx.fillRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);

    // grid
    var step = niceGridStep(view.zoom);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    var startX = Math.ceil(bounds.minTileX / step) * step;
    for (var gx = startX; gx <= bounds.maxTileX; gx += step) {
      var p0 = worldToScreen(gx, bounds.minTileY);
      var p1 = worldToScreen(gx, bounds.maxTileY);
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
    }
    var startY = Math.ceil(bounds.minTileY / step) * step;
    for (var gy = startY; gy <= bounds.maxTileY; gy += step) {
      var q0 = worldToScreen(bounds.minTileX, gy);
      var q1 = worldToScreen(bounds.maxTileX, gy);
      ctx.moveTo(q0.x, q0.y);
      ctx.lineTo(q1.x, q1.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // map border
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2;
    ctx.strokeRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);

    drawEntities();

    infoEl.textContent = 'Map: ' + Math.round(bounds.maxTileX - bounds.minTileX) + ' × ' +
      Math.round(bounds.maxTileY - bounds.minTileY) + ' tiles — grid every ' + step + ' tiles — zoom ' + view.zoom.toFixed(3) + 'x';
  }

  function drawEntities() {
    if (!entities.length) return;
    for (var i = 0; i < entities.length; i++) {
      var ent = entities[i];
      var meta = TYPE_META[ent.type];
      if (!meta || !activeTypes[ent.type]) continue;
      var p = worldToScreen(ent.tileX, ent.tileY);
      if (p.x < -10 || p.x > canvas.width + 10 || p.y < -10 || p.y > canvas.height + 10) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, meta.radius, 0, Math.PI * 2);
      ctx.fillStyle = meta.color;
      ctx.globalAlpha = ent.type === 'NWITerritoryContent' ? 0.5 : 0.9;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function buildLegend() {
    if (!entities.length) return;
    var counts = {};
    for (var i = 0; i < entities.length; i++) {
      counts[entities[i].type] = (counts[entities[i].type] || 0) + 1;
    }
    legendEl.innerHTML = '';
    Object.keys(TYPE_META).forEach(function (type) {
      if (!counts[type]) return;
      var meta = TYPE_META[type];
      var item = document.createElement('div');
      item.className = 'elm-legend-item' + (activeTypes[type] ? ' active' : '');
      var swatch = document.createElement('span');
      swatch.className = 'elm-legend-swatch';
      swatch.style.background = meta.color;
      item.appendChild(swatch);
      item.appendChild(document.createTextNode(meta.label + ' (' + counts[type] + ')'));
      item.addEventListener('click', function () {
        activeTypes[type] = !activeTypes[type];
        item.classList.toggle('active', activeTypes[type]);
        draw();
      });
      legendEl.appendChild(item);
    });
  }

  function findEntityNear(sx, sy) {
    var best = null, bestDist = 10;
    for (var i = 0; i < entities.length; i++) {
      var ent = entities[i];
      var meta = TYPE_META[ent.type];
      if (!meta || !activeTypes[ent.type]) continue;
      var p = worldToScreen(ent.tileX, ent.tileY);
      var dx = p.x - sx, dy = p.y - sy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= bestDist) { best = ent; bestDist = dist; }
    }
    return best;
  }

  function handlePointerDown(e) {
    dragging = true;
    dragMoved = 0;
    lastMouseX = e.clientX; lastMouseY = e.clientY;
    tooltipEl.style.display = 'none';
  }
  function handlePointerMove(e) {
    if (dragging) {
      var dx = e.clientX - lastMouseX, dy = e.clientY - lastMouseY;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      view.offsetX += dx; view.offsetY += dy;
      lastMouseX = e.clientX; lastMouseY = e.clientY;
      draw();
      return;
    }
    updateTooltip(e);
  }
  function handlePointerUp() {
    dragging = false;
  }

  function updateTooltip(e) {
    var rect = canvas.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      tooltipEl.style.display = 'none';
      return;
    }
    var sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    var ent = findEntityNear(sx, sy);
    if (!ent) {
      tooltipEl.style.display = 'none';
      return;
    }
    var meta = TYPE_META[ent.type];
    tooltipEl.textContent = meta.label + ' — tile (' + Math.round(ent.tileX) + ', ' + Math.round(ent.tileY) + ')';
    tooltipEl.style.left = sx + 'px';
    tooltipEl.style.top = sy + 'px';
    tooltipEl.style.display = 'block';
  }
  function handleWheel(e) {
    e.preventDefault();
    var rect = canvas.getBoundingClientRect();
    var sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    var before = screenToWorld(sx, sy);
    var factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    view.zoom = Math.min(50, Math.max(0.02, view.zoom * factor));
    view.offsetX = sx - before.x * view.zoom;
    view.offsetY = sy - before.y * view.zoom;
    draw();
  }

  function init() {
    fetch('data/eternal-land-map-bounds.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        bounds = data;
        resizeCanvas();
        fitView();
        draw();
      })
      .catch(function (err) {
        infoEl.textContent = 'Could not load map bounds: ' + err.message;
      });

    fetch('data/eternal-land-worldmap-entities.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        entities = data;
        buildLegend();
        draw();
      })
      .catch(function () { /* POI layer is optional; blank map still works without it */ });

    canvas.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('resize', resizeCanvas);
    document.getElementById('elmResetView').addEventListener('click', function () {
      resizeCanvas();
      fitView();
      draw();
    });
  }

  init();
})();
