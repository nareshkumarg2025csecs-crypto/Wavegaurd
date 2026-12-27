/* ============================================================================
 * WAVEGUARD — 3D GLOBAL EARTH ESP32 LOCATOR
 * Renders every ESP32 device stored in MySQL (`waveguard.device_locations`)
 * on an interactive 3D globe at its exact (latitude, longitude) with its
 * unique ESP32 ID, uncertainty halo, fly-to camera, and vertical zoom bar.
 * ============================================================================ */
(function (global) {
  'use strict';

  const API_BASE = new URLSearchParams(global.location.search).get('api') || 'http://localhost:8008';
  const FOCUS_DEVICE = new URLSearchParams(global.location.search).get('device') || '';
  const GLOBE_R = 5.0;
  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };

  let container, canvas, renderer, scene, camera, globeMesh, pinsGroup, starPoints;
  let devices = [];
  let pinEntries = []; // { device, anchorLocal, el, beaconMat }
  let selectedId = null;
  let autoRotate = true;
  let rafId = null;

  const cam = {
    theta: 1.4, phi: 1.32, radius: 13.8,
    gTheta: 1.4, gPhi: 1.32, gRadius: 13.8,
    dragging: false, px: 0, py: 0,
    minR: 6.4, maxR: 26,
  };

  // Convert (lat, lng) degrees to exact 3D point on sphere matching equirectangular UV
  function latLngToVec3(latDeg, lngDeg, radius) {
    const phi = ((90 - latDeg) * Math.PI) / 180;
    const theta = ((lngDeg + 180) * Math.PI) / 180;
    return new THREE.Vector3(
      -radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta)
    );
  }

  // Stylized dark-ocean equirectangular Earth texture with continents & glowing cyan graticule
  function buildEarthTexture() {
    const w = 1024, h = 512;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    // Deep abyss ocean gradient
    const og = ctx.createLinearGradient(0, 0, 0, h);
    og.addColorStop(0, '#041226');
    og.addColorStop(0.5, '#07223e');
    og.addColorStop(1, '#030d1d');
    ctx.fillStyle = og;
    ctx.fillRect(0, 0, w, h);

    // Subtle lat/lng sonar graticule
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let lng = -180; lng <= 180; lng += 15) {
      const x = ((lng + 180) / 360) * w;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * h;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Simplified recognizable continent polygons (lat, lng pairs)
    const continents = [
      // North America
      [[60,-165],[68,-140],[62,-95],[50,-62],[42,-70],[30,-82],[25,-81],[20,-97],[12,-85],[8,-77],[15,-95],[24,-110],[32,-117],[48,-125],[58,-138]],
      // South America
      [[11,-74],[8,-60],[0,-50],[-12,-38],[-24,-44],[-40,-62],[-54,-68],[-42,-74],[-18,-71],[-4,-81]],
      // Europe
      [[36,-9],[43,-9],[48,-4],[55,8],[62,5],[70,22],[65,42],[54,48],[46,42],[40,26],[38,16],[43,4]],
      // Africa
      [[35,-6],[36,11],[31,32],[15,41],[2,45],[-10,40],[-26,35],[-34,20],[-20,12],[-5,12],[5,2],[10,-15],[22,-17]],
      // Asia (including crisp India peninsula!)
      [[42,28],[52,42],[64,65],[70,120],[64,165],[50,142],[38,128],[30,122],[21,110],[12,108],[2,103],[10,98],[16,96],[22,89],[16,81],[8,77],[18,73],[24,68],[25,56],[16,44],[30,35],[36,35]],
      // Australia
      [[-12,132],[-16,145],[-28,153],[-38,145],[-34,116],[-21,114]],
      // Greenland
      [[60,-44],[70,-54],[80,-40],[78,-20],[68,-22]],
    ];

    const toXY = (lat, lng) => [((lng + 180) / 360) * w, ((90 - lat) / 180) * h];
    continents.forEach((poly) => {
      ctx.beginPath();
      poly.forEach(([lat, lng], i) => {
        const [x, y] = toXY(lat, lng);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = '#0c273b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    // Equator highlight
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

    return new THREE.CanvasTexture(c);
  }

  function initThree() {
    container = $('globe-viewport');
    canvas = $('globe-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030812);
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 180);

    // Lighting
    scene.add(new THREE.AmbientLight(0xbbe1fa, 0.85));
    const dir = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    dir.position.set(14, 10, 14);
    scene.add(dir);

    // Earth Globe
    const gGeo = new THREE.SphereGeometry(GLOBE_R, 64, 48);
    globeMesh = new THREE.Mesh(
      gGeo,
      new THREE.MeshPhongMaterial({ map: buildEarthTexture(), shininess: 40, specular: 0x0ea5e9 })
    );
    scene.add(globeMesh);

    // Atmospheric Fresnel Glow Shell
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(GLOBE_R * 1.075, 48, 36),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff, transparent: true, opacity: 0.12, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    scene.add(atmo);

    // Subtle Starfield
    const sCount = 420;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      const r = 36 + Math.random() * 44;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      sPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      sPos[i * 3 + 1] = r * Math.cos(ph);
      sPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    starPoints = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.22, transparent: true, opacity: 0.7 }));
    scene.add(starPoints);

    pinsGroup = new THREE.Group();
    scene.add(pinsGroup);

    bindControls();
    resize();
    global.addEventListener('resize', resize);
    requestAnimationFrame(animate);
  }

  function clearPins() {
    while (pinsGroup.children.length) pinsGroup.remove(pinsGroup.children[0]);
    const layer = $('globe-pin-layer');
    if (layer) layer.innerHTML = '';
    pinEntries = [];
  }

  function renderDevicePins() {
    clearPins();
    const layer = $('globe-pin-layer');
    const located = devices.filter((d) => d.location && d.location.latitude !== null && d.location.longitude !== null);

    setText('device-count-badge', `${located.length} Located / ${devices.length} Total`);
    const emptyEl = $('empty-banner');
    if (emptyEl) emptyEl.classList.toggle('hidden', located.length > 0);

    // Sidebar device list
    const listEl = $('device-list');
    if (listEl) {
      listEl.innerHTML = devices.length === 0
        ? `<div class="text-[11px] text-slate-400">No devices registered in MySQL yet.</div>`
        : devices.map((d) => {
            const loc = d.location;
            const hasLoc = loc && loc.latitude !== null && loc.longitude !== null;
            return `<button data-dev="${d.device_id}" class="dev-item w-full text-left p-2.5 rounded-xl border transition ${selectedId === d.device_id ? 'border-cyan-400 bg-cyan-500/15' : 'border-slate-800 bg-slate-950/70 hover:border-cyan-400/45'}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-xs font-bold text-white truncate">${d.device_id}</span>
                <span class="w-2 h-2 rounded-full ${hasLoc ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
              </div>
              <div class="text-[10px] text-slate-400 mt-0.5 tabular-nums">${hasLoc ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)} (${loc.source})` : 'No coordinate saved yet'}</div>
            </button>`;
          }).join('');
      listEl.querySelectorAll('.dev-item').forEach((b) => b.addEventListener('click', () => focusDevice(b.dataset.dev)));
    }

    located.forEach((d) => {
      const loc = d.location;
      const surfacePos = latLngToVec3(loc.latitude, loc.longitude, GLOBE_R);
      const tipPos = latLngToVec3(loc.latitude, loc.longitude, GLOBE_R + 0.58);
      const normal = surfacePos.clone().normalize();

      const colorHex = loc.source === 'WIFI_GEOLOCATION' ? 0x00e5ff : loc.source === 'MANUAL_REFERENCE' ? 0x2dd4bf : 0xf59e0b;

      // Vertical glowing pin spike
      const spikeGeo = new THREE.CylinderGeometry(0.025, 0.055, 0.58, 10);
      spikeGeo.translate(0, 0.29, 0);
      const spike = new THREE.Mesh(spikeGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
      spike.position.copy(surfacePos);
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      pinsGroup.add(spike);

      // Glowing beacon head
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), new THREE.MeshBasicMaterial({ color: colorHex }));
      head.position.copy(tipPos);
      pinsGroup.add(head);

      // Surface uncertainty ring
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.16, 0.24, 24),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      ring.position.copy(surfacePos.clone().multiplyScalar(1.006));
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      pinsGroup.add(ring);

      // Projected HTML label pin showing exact ESP32 ID!
      const el = document.createElement('button');
      el.className = 'globe-pin';
      el.innerHTML = `<span class="dot" style="background:${colorHex === 0x00e5ff ? '#00E5FF' : colorHex === 0x2dd4bf ? '#2DD4BF' : '#F59E0B'}"></span><span>${d.device_id}</span>`;
      el.addEventListener('click', () => focusDevice(d.device_id));
      layer.appendChild(el);

      pinEntries.push({ device: d, pos: tipPos, el, ring });
    });
  }

  function focusDevice(deviceId) {
    selectedId = deviceId;
    const d = devices.find((x) => x.device_id === deviceId);
    if (!d) return;
    const card = $('selected-card');
    if (card) card.classList.remove('hidden');
    setText('sel-id', d.device_id);
    setText('sel-name', d.name || d.device_id);
    const loc = d.location;
    if (loc && loc.latitude !== null && loc.longitude !== null) {
      setText('sel-coords', `${loc.latitude.toFixed(6)}, ${loc.longitude.toFixed(6)}`);
      setText('sel-acc', `±${(loc.accuracy_m ?? 0).toFixed(1)} m`);
      setText('sel-src', loc.source);
      setText('sel-conf', (loc.confidence || 'UNAVAILABLE').replace(/_/g, ' '));
      setText('sel-time', new Date(loc.timestamp).toLocaleString());
      setText('sel-note', loc.diagnostic_message || 'Stored in MySQL waveguard.device_locations');

      // Fly camera smoothly straight over this exact lat/lng!
      const targetVec = latLngToVec3(loc.latitude, loc.longitude, 1).normalize();
      cam.gPhi = Math.max(0.2, Math.min(Math.PI - 0.2, Math.acos(targetVec.y)));
      cam.gTheta = Math.atan2(targetVec.x, targetVec.z);
      cam.gRadius = 9.2;
      autoRotate = false;
      setText('btn-autorot', 'ORBIT: OFF');
    } else {
      setText('sel-coords', 'Unavailable');
      setText('sel-acc', '—');
      setText('sel-src', 'NONE');
      setText('sel-conf', 'UNAVAILABLE');
      setText('sel-time', 'Never');
      setText('sel-note', 'No valid coordinate saved for this ESP32 in MySQL yet.');
    }
    renderDevicePins();
  }

  async function fetchDevices() {
    const statusEl = $('api-status');
    try {
      const resp = await fetch(`${API_BASE}/api/v1/devices/locations`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      devices = Array.isArray(json.devices) ? json.devices : [];
      if (statusEl) {
        statusEl.textContent = 'MYSQL API: ONLINE';
        statusEl.className = 'px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40';
      }
      renderDevicePins();
      if (FOCUS_DEVICE && !selectedId) {
        focusDevice(FOCUS_DEVICE);
      } else if (!selectedId) {
        const firstLocated = devices.find((d) => d.location && d.location.latitude !== null);
        if (firstLocated) focusDevice(firstLocated.device_id);
      }
    } catch (_) {
      if (statusEl) {
        statusEl.textContent = 'MYSQL API: OFFLINE';
        statusEl.className = 'px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-red-500/20 text-red-300 border border-red-400/40';
      }
    }
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (document.hidden) return;
    if (autoRotate && !cam.dragging) cam.gTheta += 0.0022;
    cam.theta += (cam.gTheta - cam.theta) * 0.08;
    cam.phi += (cam.gPhi - cam.phi) * 0.08;
    cam.radius += (cam.gRadius - cam.radius) * 0.08;
    camera.position.set(
      cam.radius * Math.sin(cam.phi) * Math.sin(cam.theta),
      cam.radius * Math.cos(cam.phi),
      cam.radius * Math.sin(cam.phi) * Math.cos(cam.theta)
    );
    camera.lookAt(0, 0, 0);

    // Project 3D pins, hide back-facing hemisphere pins cleanly!
    const w = container.clientWidth, h = container.clientHeight;
    const camDir = camera.position.clone().normalize();
    const t = now * 0.003;
    pinEntries.forEach((pe) => {
      const normal = pe.pos.clone().normalize();
      const visible = normal.dot(camDir) > 0.12;
      const p = pe.pos.clone().project(camera);
      pe.el.style.display = visible && p.z < 1 ? 'inline-flex' : 'none';
      if (visible) {
        pe.el.style.left = `${(p.x * 0.5 + 0.5) * w}px`;
        pe.el.style.top = `${(-p.y * 0.5 + 0.5) * h}px`;
        pe.el.classList.toggle('active-pin', pe.device.device_id === selectedId);
      }
      const s = 0.85 + 0.3 * Math.abs(Math.sin(t));
      pe.ring.scale.set(s, s, s);
    });

    setText('zoom-pct-label', `${Math.round((13.8 / cam.gRadius) * 100)}%`);
    const zs = $('slider-zoom');
    if (zs && document.activeElement !== zs) zs.value = cam.gRadius.toFixed(1);
    renderer.render(scene, camera);
  }

  function bindControls() {
    canvas.addEventListener('mousedown', (e) => { cam.dragging = true; cam.px = e.clientX; cam.py = e.clientY; });
    window.addEventListener('mouseup', () => { cam.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (!cam.dragging) return;
      cam.gTheta -= (e.clientX - cam.px) * 0.0065;
      cam.gPhi = Math.max(0.18, Math.min(Math.PI - 0.18, cam.gPhi - (e.clientY - cam.py) * 0.0065));
      cam.px = e.clientX; cam.py = e.clientY;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      cam.gRadius = Math.max(cam.minR, Math.min(cam.maxR, cam.gRadius + e.deltaY * 0.01));
    }, { passive: false });

    $('btn-zoom-in')?.addEventListener('click', () => { cam.gRadius = Math.max(cam.minR, cam.gRadius * 0.8); });
    $('btn-zoom-out')?.addEventListener('click', () => { cam.gRadius = Math.min(cam.maxR, cam.gRadius * 1.25); });
    $('slider-zoom')?.addEventListener('input', (e) => { cam.gRadius = parseFloat(e.target.value); });
    $('btn-zoom-reset')?.addEventListener('click', () => { cam.gRadius = 13.8; cam.gPhi = 1.32; autoRotate = true; setText('btn-autorot', 'ORBIT: ON'); });
    $('btn-autorot')?.addEventListener('click', () => { autoRotate = !autoRotate; setText('btn-autorot', `ORBIT: ${autoRotate ? 'ON' : 'OFF'}`); });
    $('btn-refresh')?.addEventListener('click', fetchDevices);
    $('btn-close-card')?.addEventListener('click', () => $('selected-card')?.classList.add('hidden'));
  }

  function resize() {
    if (!renderer || !container) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function boot() {
    initThree();
    fetchDevices();
    setInterval(fetchDevices, 15000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
