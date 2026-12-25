/* =========================================================
   TAMID chapters across North America (homepage, About)
   - Campuses that sit close together are grouped into one
     numbered bubble, so nothing is too small to hover or tap
   - Click / tap a bubble to zoom into that area; hover a dot
     (or tap it on a phone) to see the school
   - "Full map" zooms back out
   - The chapter list lives in chapters.js
   You normally never need to edit this file.
   ========================================================= */
(function () {
  const box = document.getElementById('route-map');
  if (!box) return;
  const countEl = box.querySelector('.map-count');
  if (countEl) countEl.textContent = CHAPTERS.length;
  if (!window.d3 || !window.topojson) { box.classList.add('map-fallback'); return; }

  const stage = box.querySelector('.map-stage');
  const tip = box.querySelector('.map-tip');
  const svg = d3.select(stage.querySelector('svg'));
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Only North American campuses go on the map (NYU Shanghai is noted in the caption)
  const shown = CHAPTERS.filter(c => c.lon < 0);

  // Frame: the lower 48 plus the Canadian campuses
  const W = 1000;
  const frame = { type: 'MultiPoint', coordinates: [[-124.5, 48.5], [-124.4, 40.4], [-122.6, 37.4], [-120.6, 34.5], [-117, 32.5], [-97, 25.8], [-80.2, 25.2], [-67, 45], [-73.5, 46.5], [-95, 49.2]] };
  const projection = d3.geoAlbers().rotate([96, 0]).center([0, 38]).parallels([29.5, 45.5]);
  projection.fitWidth(W - 60, frame);
  const fb = d3.geoPath(projection).bounds(frame);
  const H = Math.round(fb[1][1] - fb[0][1] + 70);
  projection.translate([projection.translate()[0] + 30, projection.translate()[1] - fb[0][1] + 35]);
  const path = d3.geoPath(projection);
  svg.attr('viewBox', `0 0 ${W} ${H}`);

  shown.forEach(c => { [c.x, c.y] = projection([c.lon, c.lat]); });

  const gZoom = svg.append('g');
  const gLand = gZoom.append('g');
  const gDots = gZoom.append('g');
  const back = document.createElement('button');
  back.className = 'map-back'; back.type = 'button'; back.innerHTML = '&larr; Full map';
  stage.appendChild(back);
  let view = { k: 1, x: 0, y: 0 };                        // current zoom: scale and offset
  const maxK = () => stage.clientWidth < 600 ? 7 : 4.5;   // how far a bubble can zoom in (keeps the map readable)
  back.addEventListener('click', e => { e.stopPropagation(); zoomTo({ k: 1, x: 0, y: 0 }); });

  Promise.all([
    fetch('countries-110m.json').then(r => r.json()),
    fetch('states-10m.json').then(r => r.json())
  ]).then(([world, us]) => {
    const countries = topojson.feature(world, world.objects.countries).features.filter(d => d.id !== '840');
    gLand.selectAll('path.land').data(countries).join('path').attr('class', 'land').attr('d', path);
    gLand.append('path').attr('class', 'land us').attr('d', path(topojson.feature(us, us.objects.nation)));
    gLand.append('path').attr('class', 'state-line').attr('d', path(topojson.mesh(us, us.objects.states, (a, b) => a !== b)));
    draw(true);
    let t = null;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => draw(false), 200); });
  }).catch(() => box.classList.add('map-fallback'));

  // ---- group campuses that would sit too close together on this screen ----
  function makeGroups() {
    const scale = W / stage.clientWidth / view.k;         // map units per screen pixel at this zoom
    const minGap = (stage.clientWidth < 600 ? 28 : 24) * scale;
    const maxSpread = minGap * 1.15;                      // no school sits far from its bubble
    let groups = shown.map(c => ({ members: [c], x: c.x, y: c.y }));
    const blocked = new Set();                            // pairs that would make a bubble too wide
    const pairKey = (p, q) => p.members[0].name + '/' + q.members[0].name + '/' + p.members.length + '/' + q.members.length;
    for (;;) {                                            // merge the closest pair until none overlap
      let best = null, bd = Infinity;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        const d = Math.hypot(groups[i].x - groups[j].x, groups[i].y - groups[j].y);
        if (d < bd && !blocked.has(pairKey(groups[i], groups[j]))) { bd = d; best = [i, j]; }
      }
      if (!best || bd >= minGap) break;
      const a = groups[best[0]], b = groups[best[1]];
      const members = a.members.concat(b.members);
      const g = { members, x: d3.mean(members, m => m.x), y: d3.mean(members, m => m.y) };
      if (d3.max(members, m => Math.hypot(m.x - g.x, m.y - g.y)) > maxSpread) { blocked.add(pairKey(a, b)); continue; }
      groups = groups.filter((_, k) => k !== best[0] && k !== best[1]).concat([g]);
    }
    groups.forEach(g => {
      g.members.sort((p, q) => p.name.localeCompare(q.name));
      g.home = g.members.some(m => m.home);
      g.n = g.members.length;
      g.key = g.members.map(m => m.name).join('|');
    });
    return groups.sort((p, q) => p.x - q.x);              // west to east, for the entrance
  }

  function draw(first) {
    hideTip();
    const groups = makeGroups();
    const scale = W / stage.clientWidth / view.k;
    const px = v => v * scale;                            // keep sizes the same on every screen
    const bubbleR = n => px(n === 1 ? 5.5 : 10 + Math.sqrt(n) * 2.6);

    gDots.selectAll('g.ch').remove();
    const nodes = gDots.selectAll('g.ch').data(groups, d => d.key).join('g')
      .attr('class', d => 'ch' + (d.n > 1 ? ' cluster' : '') + (d.home ? ' home' : ''))
      .attr('transform', d => `translate(${d.x},${d.y})`);
    nodes.append('circle').attr('class', 'hit').attr('r', d => Math.max(bubbleR(d.n), px(stage.clientWidth < 600 ? 16 : 12)));
    nodes.append('circle').attr('class', 'dot').attr('r', d => bubbleR(d.n)).style('stroke-width', px(1.5));
    nodes.filter(d => d.n > 1).append('text').attr('class', 'num')
      .attr('dy', '.35em').attr('text-anchor', 'middle').style('font-size', px(12) + 'px').text(d => d.n);

    nodes.on('pointerenter', (e, d) => { if (e.pointerType === 'mouse') showTip(d); })
         .on('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTip(); })
         .on('click', (e, d) => {
           e.stopPropagation();
           if (d.n > 1 && canZoom(d)) return zoomInto(d);
           if (e.pointerType === 'mouse') return showTip(d);   // mouse: the label already follows the hover
           active === d ? hideTip() : showTip(d);             // touch: tap again to close
         });

    if (first && !reduced) {                              // pop the dots in, west to east
      nodes.style('opacity', 0);
      whenVisible(() => nodes.transition().delay((d, i) => i * 35).duration(450).style('opacity', 1));
    } else if (!first && !reduced) {
      nodes.style('opacity', 0).transition().duration(250).style('opacity', 1);
    }
    back.classList.toggle('on', view.k > 1);
  }

  // ---- zooming ----
  function boundsOf(g) {
    return [d3.min(g.members, m => m.x), d3.min(g.members, m => m.y), d3.max(g.members, m => m.x), d3.max(g.members, m => m.y)];
  }
  function viewFor(g) {
    const [x0, y0, x1, y1] = boundsOf(g);
    const pad = (stage.clientWidth < 600 ? 50 : 90) * W / stage.clientWidth;   // room around the schools, on screen
    const k = Math.min(maxK(), (W - pad * 2) / Math.max(x1 - x0, 1), (H - pad * 2) / Math.max(y1 - y0, 1));
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // Balance the view: center on every campus that ends up on screen, not just this bubble,
    // so no school sits jammed against an edge (as long as this bubble stays comfortably in view)
    const edge = 40 * W / stage.clientWidth / k;             // 40px margin, in map units
    for (let pass = 0; pass < 1; pass++) {
      const hw = W / 2 / k, hh = H / 2 / k;
      const near = shown.filter(c => Math.abs(c.x - cx) < hw + edge && Math.abs(c.y - cy) < hh + edge);
      const nx0 = d3.min(near, c => c.x), nx1 = d3.max(near, c => c.x);
      const ny0 = d3.min(near, c => c.y), ny1 = d3.max(near, c => c.y);
      const fit = (lo, hi, half, a, b, cur) => {
        if (hi - lo > (half - edge) * 2) return cur;             // too wide to fit: leave it
        const mid = (lo + hi) / 2;
        return Math.min(a + half - edge, Math.max(b - half + edge, mid));   // keep this bubble inside
      };
      cx = fit(nx0, nx1, hw, x0, x1, cx);
      cy = fit(ny0, ny1, hh, y0, y1, cy);
    }
    let x = W / 2 - cx * k, y = H / 2 - cy * k;
    x = Math.min(0, Math.max(W - W * k, x)); y = Math.min(0, Math.max(H - H * k, y));   // stay on the map
    return { k, x, y };
  }
  function canZoom(g) { return viewFor(g).k > view.k * 1.25; }   // schools at the same spot: just list them
  function zoomInto(g) { zoomTo(viewFor(g)); }
  function zoomTo(v) {
    hideTip();
    view = v;
    gDots.selectAll('g.ch').interrupt().transition().duration(150).style('opacity', 0);
    gZoom.transition().duration(reduced ? 0 : 750).ease(d3.easeCubicInOut)
      .attr('transform', `translate(${v.x},${v.y}) scale(${v.k})`)
      .on('end', () => draw(false));
  }

  // Metro names for the bubble labels ("Boston area")
  const METROS = [
    ['Boston', 42.36, -71.06], ['New York City', 40.71, -74.0], ['Philadelphia', 39.95, -75.17], ['Washington, D.C.', 38.9, -77.04],
    ['Los Angeles', 34.05, -118.25], ['Bay Area', 37.6, -122.2], ['Chicago', 41.88, -87.63], ['Toronto', 43.65, -79.38],
    ['Southern Ontario', 43.3, -80.6], ['Atlanta', 33.75, -84.39], ['Miami', 25.76, -80.19], ['Austin', 30.27, -97.74],
    ['Upstate New York', 42.8, -76.4], ['North Carolina', 35.9, -79.0], ['Ohio', 40.0, -82.9], ['Michigan', 42.5, -83.7],
    ['Texas', 31.0, -97.0], ['Southern California', 33.6, -117.8], ['Pennsylvania', 40.6, -77.2], ['Wisconsin', 43.07, -89.4],
    ['Indiana', 39.9, -86.5], ['Missouri', 38.6, -90.3], ['Tennessee', 36.15, -86.8], ['Colorado', 39.9, -105.1], ['Arizona', 33.4, -111.9],
    ['Virginia', 38.0, -78.5], ['New Jersey', 40.4, -74.5], ['Connecticut', 41.4, -72.8], ['Florida', 28.5, -81.5], ['Georgia', 33.8, -84.4]
  ];
  function metroName(g) {
    const lat = d3.mean(g.members, m => m.lat), lon = d3.mean(g.members, m => m.lon);
    let best = null, bd = Infinity;
    METROS.forEach(([name, la, lo]) => { const d = d3.geoDistance([lon, lat], [lo, la]) * 3959; if (d < bd) { bd = d; best = name; } });
    return bd < 110 ? best : null;
  }

  // ---- the label ----
  let active = null;
  function showTip(g) {
    active = g;
    gDots.selectAll('g.ch').classed('active', d => d === g);
    const label = m => m.name + (m.country ? `<i>${m.country}</i>` : '') + (m.home ? '<i>Home</i>' : '');
    tip.innerHTML = g.n === 1
      ? `<b>${label(g.members[0])}</b>`
      : `<b>${metroName(g) ? metroName(g) + ' &middot; ' : ''}${g.n} chapters</b>${canZoom(g) ? '<em>Click to zoom in</em>' : ''}<ul class="${g.n > 7 ? 'two' : ''}">${g.members.map(m => `<li>${label(m)}</li>`).join('')}</ul>`;
    tip.classList.add('on');
    // place it above the dot (or below, if there's no room), never past the map's edges
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const x = (g.x * view.k + view.x) / W * sw, y = (g.y * view.k + view.y) / H * sh;
    const half = tip.offsetWidth / 2 + 8;
    tip.style.left = Math.min(sw - half, Math.max(half, x)) + 'px';
    tip.style.top = y + 'px';
    tip.classList.toggle('below', y - tip.offsetHeight - 24 < 0);
  }
  function hideTip() {
    active = null;
    tip.classList.remove('on');
    gDots.selectAll('g.ch').classed('active', false);
  }
  document.addEventListener('click', e => { if (active && !stage.contains(e.target)) hideTip(); });
  stage.addEventListener('click', e => { if (active && !e.target.closest('g.ch')) hideTip(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && view.k > 1) zoomTo({ k: 1, x: 0, y: 0 }); });

  function whenVisible(fn) {
    if (!('IntersectionObserver' in window)) return fn();
    new IntersectionObserver((es, obs) => { if (es[0].isIntersecting) { fn(); obs.disconnect(); } }, { threshold: .3 }).observe(box);
  }
})();
