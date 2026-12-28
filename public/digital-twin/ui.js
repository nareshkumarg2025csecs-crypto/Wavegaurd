/* ============================================================================
 * WAVEGUARD DIGITAL TWIN — UI CONTROLLER, CHARTS & COMPONENT INSPECTOR
 * Synchronizes HUD, 4 view modes, Emergency Simulation, Ocean Showroom,
 * 6 render modes, Component Inspection, Alerts, Notes & Chart.js graphs
 * with WaveGuardSim (single source of truth) and WaveGuardScene.
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.WaveGuardSim;
  const Scene = global.WaveGuardScene;
  const $ = (id) => document.getElementById(id);
  const setText = (id, val) => { const el = $(id); if (el) el.textContent = val; };

  let wavePowerChart = null;
  let buoyMotionChart = null;
  let inductionChart = null;
  let lastHudSyncMs = 0;
  let audioCtx = null;
  let lastToneMs = 0;

  // Web Audio API alarm tones (Warning chirp / Critical dual-pulse)
  function ensureAudio() {
    if (!audioCtx && (global.AudioContext || global.webkitAudioContext)) {
      const AC = global.AudioContext || global.webkitAudioContext;
      audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playAlarmTone(level) {
    if (!Sim.state.soundAlerts) return;
    const now = Date.now();
    if (now - lastToneMs < (level === 'CRITICAL' ? 1400 : 2800)) return;
    lastToneMs = now;
    try {
      ensureAudio();
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      const t0 = audioCtx.currentTime;
      if (level === 'CRITICAL') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, t0);
        osc.frequency.setValueAtTime(660, t0 + 0.14);
        gain.gain.setValueAtTime(0.08, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
        osc.start(t0);
        osc.stop(t0 + 0.34);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(580, t0);
        gain.gain.setValueAtTime(0.05, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.start(t0);
        osc.stop(t0 + 0.24);
      }
    } catch (_) {
      // Ignore autoplay/device audio restrictions gracefully
    }
  }

  // Draw GPS Drift & Geofence live radar mini-map
  function drawGpsMap() {
    const c = $('gps-map-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    const g = Sim.state.gps;
    const maxScaleM = Math.max(g.geofenceRadiusM * 1.4, g.distanceM * 1.25, 40);
    const toPx = (m) => (m / maxScaleM) * (w * 0.44);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#040910';
    ctx.fillRect(0, 0, w, h);

    // Crosshairs
    ctx.strokeStyle = 'rgba(56,189,248,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0); ctx.lineTo(cx, h);
    ctx.moveTo(0, cy); ctx.lineTo(w, cy);
    ctx.stroke();

    // Geofence circle
    ctx.beginPath();
    ctx.arc(cx, cy, toPx(g.geofenceRadiusM), 0, Math.PI * 2);
    ctx.strokeStyle = g.breached ? 'rgba(239,68,68,0.85)' : 'rgba(16,185,129,0.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // Home anchor marker
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Drift trail polyline
    if (g.trail.length > 1) {
      ctx.beginPath();
      g.trail.forEach((pt, idx) => {
        const px = cx + toPx(pt.x);
        const py = cy - toPx(pt.z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = 'rgba(0,229,255,0.65)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // Current buoy dot
    const bx = cx + toPx(g.driftX);
    const by = cy - toPx(g.driftZ);
    ctx.fillStyle = g.breached ? '#ef4444' : '#00e5ff';
    ctx.beginPath();
    ctx.arc(bx, by, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const TF_SEEDS = {
    '1h':  { labels: ['12:36', '12:37', '12:38', '12:39', '12:41', '12:42', '12:44'], wave: [2.8, 3.3, 4.1, 4.6, 3.9, 3.6, 3.5], power: [0.31, 0.42, 0.65, 0.84, 0.59, 0.51, 0.48] },
    '6h':  { labels: ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '12:44'], wave: [2.2, 2.8, 3.5, 3.9, 3.4, 4.1, 3.5], power: [0.22, 0.31, 0.48, 0.60, 0.44, 0.67, 0.48] },
    '12h': { labels: ['01:00', '03:00', '05:00', '07:00', '09:00', '11:00', '12:44'], wave: [1.8, 2.1, 2.7, 3.1, 3.7, 4.0, 3.5], power: [0.14, 0.19, 0.30, 0.38, 0.54, 0.62, 0.48] },
    '24h': { labels: ['Y-12P', 'Y-4P', 'Y-8P', '00:00', '04:00', '08:00', '12:44'], wave: [3.1, 3.8, 2.9, 2.1, 2.6, 3.2, 3.5], power: [0.38, 0.56, 0.34, 0.18, 0.27, 0.41, 0.48] },
  };

  // -------------------------------------------------------------------------
  // CHART.JS INITIALIZATION
  // -------------------------------------------------------------------------
  function initCharts() {
    if (!global.Chart) return;

    const wpCanvas = $('wavePowerChart');
    if (wpCanvas) {
      wavePowerChart = new Chart(wpCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: [...TF_SEEDS['1h'].labels],
          datasets: [
            { label: 'Wave Height (cm)', data: [...TF_SEEDS['1h'].wave], borderColor: '#00E5FF', backgroundColor: 'rgba(0,229,255,0.12)', fill: true, tension: 0.38, borderWidth: 2, pointRadius: 2, yAxisID: 'y' },
            { label: 'Power Output (W)', data: [...TF_SEEDS['1h'].power], borderColor: '#10B981', tension: 0.38, borderWidth: 2, pointRadius: 2, yAxisID: 'y1' },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { labels: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 10 }, boxWidth: 10 } } },
          scales: {
            x: { grid: { color: 'rgba(56,189,248,0.06)' }, ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 } } },
            y: { min: 0, max: 10, grid: { color: 'rgba(56,189,248,0.06)' }, ticks: { color: '#00E5FF', font: { family: 'JetBrains Mono', size: 9 }, callback: (v) => `${v}cm` } },
            y1: { position: 'right', min: 0, max: 3.5, grid: { drawOnChartArea: false }, ticks: { color: '#10B981', font: { family: 'JetBrains Mono', size: 9 }, callback: (v) => `${v}W` } },
          },
        },
      });
    }

    const bmCanvas = $('buoyMotionChart');
    if (bmCanvas) {
      buoyMotionChart = new Chart(bmCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: ['12:37', '12:38', '12:39', '12:40', '12:41', '12:42', '12:44'],
          datasets: [
            { label: 'Accel Z (m/s²)', data: [0.65, -0.55, 0.85, -0.72, 0.48, -0.42, 0.42], borderColor: '#2dd4bf', tension: 0.4, borderWidth: 2, pointRadius: 2, yAxisID: 'y' },
            { label: 'Tilt (°)', data: [4.2, -3.9, 6.8, -5.6, 3.1, -2.8, 2.1], borderColor: '#f59e0b', tension: 0.4, borderWidth: 2, pointRadius: 2, yAxisID: 'y1' },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { labels: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 10 }, boxWidth: 10 } } },
          scales: {
            x: { grid: { color: 'rgba(56,189,248,0.06)' }, ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 } } },
            y: { min: -4, max: 4, grid: { color: 'rgba(56,189,248,0.06)' }, ticks: { color: '#2dd4bf', font: { family: 'JetBrains Mono', size: 9 } } },
            y1: { position: 'right', min: -30, max: 30, grid: { drawOnChartArea: false }, ticks: { color: '#f59e0b', font: { family: 'JetBrains Mono', size: 9 }, callback: (v) => `${v}°` } },
          },
        },
      });
    }

    const indCanvas = $('inductionWaveformChart');
    if (indCanvas) {
      inductionChart = new Chart(indCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: Sim.state.waveform.ac.map((_, i) => i),
          datasets: [
            { label: 'AC Induced (V)', data: [...Sim.state.waveform.ac], borderColor: '#38bdf8', borderWidth: 1.8, pointRadius: 0, tension: 0.25 },
            { label: 'Rectified DC (V)', data: [...Sim.state.waveform.dc], borderColor: '#10b981', borderWidth: 2, pointRadius: 0, tension: 0.25 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { labels: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 10 }, boxWidth: 10 } } },
          scales: {
            x: { display: false },
            y: { min: -12, max: 12, grid: { color: 'rgba(56,189,248,0.08)' }, ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 9 }, callback: (v) => `${v}V` } },
          },
        },
      });
    }
  }

  // -------------------------------------------------------------------------
  // WORKSPACE VIEW SWITCHING (ENGINEERING | SHOWROOM | EMERGENCY | ANALYTICS)
  // -------------------------------------------------------------------------
  function setAppView(viewName) {
    Scene.applyAppView(viewName);

    document.querySelectorAll('.app-view-btn').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.className = active
        ? 'app-view-btn px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-[#00E5FF] text-obsidian-950 shadow-[0_0_12px_rgba(0,229,255,0.45)] transition'
        : 'app-view-btn px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 transition';
    });

    const leftRail = $('left-rail');
    const rightRail = $('right-rail');
    const showroomHud = $('showroom-floating-hud');
    const emergencyPanel = $('emergency-overlay-panel');
    const analyticsOverlay = $('analytics-overlay-panel');

    if (viewName === 'SHOWROOM') {
      leftRail && leftRail.classList.add('lg:hidden');
      rightRail && rightRail.classList.add('lg:hidden');
      showroomHud && showroomHud.classList.remove('hidden');
      emergencyPanel && emergencyPanel.classList.add('hidden');
      analyticsOverlay && analyticsOverlay.classList.add('hidden');
    } else if (viewName === 'EMERGENCY') {
      leftRail && leftRail.classList.remove('lg:hidden');
      rightRail && rightRail.classList.remove('lg:hidden');
      showroomHud && showroomHud.classList.add('hidden');
      emergencyPanel && emergencyPanel.classList.remove('hidden');
      analyticsOverlay && analyticsOverlay.classList.add('hidden');
    } else if (viewName === 'ANALYTICS') {
      leftRail && leftRail.classList.add('lg:hidden');
      rightRail && rightRail.classList.remove('lg:hidden');
      showroomHud && showroomHud.classList.add('hidden');
      emergencyPanel && emergencyPanel.classList.add('hidden');
      analyticsOverlay && analyticsOverlay.classList.remove('hidden');
      switchRightTab('ANALYTICS');
    } else {
      // ENGINEERING
      leftRail && leftRail.classList.remove('lg:hidden');
      rightRail && rightRail.classList.remove('lg:hidden');
      showroomHud && showroomHud.classList.add('hidden');
      emergencyPanel && emergencyPanel.classList.add('hidden');
      analyticsOverlay && analyticsOverlay.classList.add('hidden');
    }

    setText('hud-view-label', viewName);
    setTimeout(() => Scene.resize(), 40);
  }

  function switchRightTab(tab) {
    document.querySelectorAll('.right-tab-btn').forEach((b) => {
      const active = b.dataset.tab === tab;
      b.className = active
        ? 'right-tab-btn flex-1 py-1.5 px-1.5 rounded-lg text-[9px] font-mono font-semibold bg-cyan-500/20 text-[#00E5FF] border border-cyan-400/35 transition inline-flex items-center justify-center gap-1'
        : 'right-tab-btn flex-1 py-1.5 px-1.5 rounded-lg text-[9px] font-mono font-semibold text-slate-400 hover:text-slate-200 border border-transparent transition inline-flex items-center justify-center gap-1';
    });
    ['ANALYTICS', 'SYSTEMS', 'ALERTS', 'DEVICE'].forEach((t) => {
      const el = $(`tab-${t}`);
      if (el) el.classList.toggle('hidden', t !== tab);
    });
  }

  // -------------------------------------------------------------------------
  // COMPONENT INSPECTION DRAWER
  // -------------------------------------------------------------------------
  function openComponentInspector(compId) {
    const meta = Sim.COMPONENT_CATALOG[compId];
    if (!meta) return;
    Scene.setSelectedComponent(compId);
    const panel = $('component-inspector');
    if (!panel) return;
    panel.classList.remove('hidden');
    setText('insp-name', meta.name);
    setText('insp-role', meta.role);
    setText('insp-fn', meta.fn);
    syncInspectorLiveData();
  }

  function closeComponentInspector() {
    Scene.setSelectedComponent(null);
    const panel = $('component-inspector');
    if (panel) panel.classList.add('hidden');
  }

  function syncInspectorLiveData() {
    const compId = Sim.state.selectedComponentId;
    if (!compId) return;
    const p = Sim.state.physics;
    const t = Sim.state.telemetry;
    const health = Sim.state.health[compId] ?? 98.5;

    setText('insp-health', `${health.toFixed(1)}%`);
    const bar = $('insp-health-bar');
    if (bar) {
      bar.style.width = `${health}%`;
      bar.className = health < 82 ? 'h-full bg-red-500' : health < 92 ? 'h-full bg-amber-400' : 'h-full bg-emerald-400';
    }

    const posMap = {
      BUOY: `Y: ${p.buoyDispCm.toFixed(1)} cm`,
      SONAR: `Fixed +24.2 cm above waterline`,
      IMU: `Y: ${(p.buoyDispCm + 4.5).toFixed(1)} cm • Tilt ${t.tilt.toFixed(1)}°`,
      ESP32: `Tank Rail (-43.5, +15.5, +5.2) cm`,
      COIL: `Submerged Y: ${(-16.5 + p.coilDispCm).toFixed(1)} cm`,
      MAGNET: `Rod Y: ${(-15.0 + p.buoyDispCm).toFixed(1)} cm`,
      RECTIFIER: `Conditioning Stage • Inline`,
      INA219: `Power Bus Shunt • Inline`,
      CABLE: `Umbilical Span • Tension ${t.tensionN.toFixed(1)} N`,
      ANCHOR: `Floor Base -37.2 cm (Fixed)`,
    };
    const metricMap = {
      BUOY: `Heave: ${p.buoyDispCm.toFixed(2)} cm • Load: ${t.mechLoadN.toFixed(1)} N`,
      SONAR: `Wave H: ${t.waveHeight.toFixed(2)} cm • T: ${t.wavePeriod.toFixed(2)} s`,
      IMU: `Pitch: ${t.tilt.toFixed(1)}° • Accel Z: ${t.accelZ.toFixed(2)} m/s²`,
      ESP32: `Link: ${t.connQuality.toFixed(1)}% • Source: ${Sim.state.dataSource}`,
      COIL: `AC EMF: ${p.inducedAcV.toFixed(2)} V • Rel Vel: ${p.relVelCmS.toFixed(1)} cm/s`,
      MAGNET: `Rel Disp: ${p.relMotionCm.toFixed(2)} cm • Flux: ${(Math.abs(p.fluxNormalized) * 100).toFixed(0)}%`,
      RECTIFIER: `AC In: ${Math.abs(p.inducedAcV).toFixed(2)} V → DC Out: ${p.rectifiedDcV.toFixed(2)} V`,
      INA219: `${t.voltage.toFixed(2)} V • ${t.current.toFixed(2)} A • ${t.power.toFixed(2)} W`,
      CABLE: `Tension: ${t.tensionN.toFixed(1)} N / ${Sim.state.thresholds.maxCableTensionN.toFixed(0)} N`,
      ANCHOR: `Reaction Load: ${t.mechLoadN.toFixed(1)} N`,
    };
    setText('insp-pos', posMap[compId] || '—');
    setText('insp-telemetry', metricMap[compId] || '—');
    setText('insp-status', Sim.state.cutoffActive && (compId === 'INA219' || compId === 'COIL') ? 'CUTOFF ISOLATED' : t.systemStatus);

    const related = Sim.state.alerts.filter((a) => a.componentId === compId).slice(0, 2);
    const alertsBox = $('insp-alerts');
    if (alertsBox) {
      alertsBox.innerHTML = related.length
        ? related.map((a) => `<div class="text-[10px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1">${a.title}</div>`).join('')
        : `<div class="text-[10px] font-mono text-emerald-400">No active component alerts.</div>`;
    }
  }

  // -------------------------------------------------------------------------
  // SYNC ENV SLIDERS WITH CURRENT STATE (e.g. after scenario selection)
  // -------------------------------------------------------------------------
  function syncEnvSlidersToState() {
    const e = Sim.state.env;
    const setPair = (sliderId, valId, val, fmt) => {
      const s = $(sliderId);
      if (s) s.value = val;
      setText(valId, fmt(val));
    };
    setPair('slider-freq', 'val-freq', e.frequencyHz, (v) => v.toFixed(2));
    setPair('slider-amp', 'val-amp', e.amplitudeCm, (v) => v.toFixed(2));
    setPair('env-height', 'env-height-val', e.waveHeightCm, (v) => `${v.toFixed(1)} cm`);
    setPair('env-amp', 'env-amp-val', e.amplitudeCm, (v) => `${v.toFixed(1)} cm`);
    setPair('env-freq', 'env-freq-val', e.frequencyHz, (v) => `${v.toFixed(2)} Hz`);
    setPair('env-period', 'env-period-val', e.periodS, (v) => `${v.toFixed(2)} s`);
    setPair('env-dir', 'env-dir-val', e.directionDeg, (v) => `${v.toFixed(0)}°`);
    setPair('env-speed', 'env-speed-val', e.speedMult, (v) => `${v.toFixed(2)}×`);
    setPair('env-wind', 'env-wind-val', e.windIntensity, (v) => `${v.toFixed(0)}%`);
    setPair('env-current', 'env-current-val', e.currentIntensity, (v) => `${v.toFixed(0)}%`);
    setPair('env-duration', 'env-duration-val', e.durationSec, (v) => `${v.toFixed(0)} s`);

    document.querySelectorAll('.scenario-btn').forEach((btn) => {
      const active = btn.dataset.scenario === Sim.state.scenario;
      btn.className = active
        ? 'scenario-btn px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold bg-amber-500/25 text-amber-200 border border-amber-400/60 transition'
        : 'scenario-btn px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-semibold bg-obsidian-900 text-slate-300 border border-slate-700/80 hover:border-cyan-400/40 transition';
    });
  }

  // -------------------------------------------------------------------------
  // HUD, CALLOUT PINS, ALERTS & NOTES RENDERING
  // -------------------------------------------------------------------------
  function renderAlerts() {
    const unacked = Sim.state.alerts.filter((a) => !a.acked).length;
    setText('tab-alerts-badge', unacked);
    const cardHtml = (a) => `
      <div class="hud-panel rounded-xl p-2.5 ${a.acked ? 'opacity-45' : ''}">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${a.severity === 'High' ? 'bg-red-500/20 text-red-300 border border-red-500/35' : a.severity === 'Warning' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35' : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'}">${a.severity}</span>
              <span class="text-[9px] font-mono text-slate-500">${a.time}</span>
            </div>
            <div class="text-xs font-semibold text-white mt-1">${a.title}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">${a.detail}</div>
          </div>
          <button data-ack-id="${a.id}" ${a.acked ? 'disabled' : ''} class="ack-alert-btn shrink-0 px-2 py-1 rounded text-[10px] font-mono ${a.acked ? 'bg-emerald-500/15 text-emerald-400' : 'bg-obsidian-800 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/25'}">${a.acked ? '✓' : 'Ack'}</button>
        </div>
      </div>`;

    const listEl = $('alerts-list');
    if (listEl) listEl.innerHTML = Sim.state.alerts.slice(0, 10).map(cardHtml).join('');
    const modalEl = $('alerts-modal-list');
    if (modalEl) modalEl.innerHTML = Sim.state.alerts.map(cardHtml).join('');

    document.querySelectorAll('.ack-alert-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.ackId);
        const a = Sim.state.alerts.find((x) => x.id === id);
        if (a) {
          a.acked = true;
          Sim.saveAlerts();
          renderAlerts();
        }
      });
    });
  }

  function renderNotes() {
    const list = Sim.state.activeNoteFilter === 'All'
      ? Sim.state.notes
      : Sim.state.notes.filter((n) => n.category === Sim.state.activeNoteFilter);
    const el = $('notes-list');
    if (!el) return;
    el.innerHTML = list.map((n) => `
      <div class="p-2.5 rounded-lg bg-obsidian-950/85 border border-slate-800">
        <div class="flex justify-between text-[10px] font-mono">
          <span class="text-[#00E5FF]">${n.category}</span>
          <span class="text-slate-500">${n.timeAgo}</span>
        </div>
        <div class="text-xs font-semibold text-white mt-1">${n.title}</div>
        <p class="text-[11px] text-slate-400 mt-0.5 leading-relaxed">${n.description}</p>
        ${n.snapshot ? `<div class="mt-1.5 text-[10px] font-mono text-cyan-300 bg-obsidian-900 px-2 py-1 rounded border border-cyan-500/20 inline-block">Snapshot: ${n.snapshot}</div>` : ''}
      </div>`).join('');
  }

  function updateCalloutPins() {
    const layer = $('callout-layer');
    if (!layer) return;
    const hideAll = !Sim.state.showCallouts || Sim.state.appView === 'SHOWROOM';
    layer.style.display = hideAll ? 'none' : 'block';
    if (hideAll) return;

    const map = [
      { id: 'pin-sonar', comp: 'SONAR' },
      { id: 'pin-imu', comp: 'IMU' },
      { id: 'pin-gen', comp: 'COIL' },
      { id: 'pin-cable', comp: 'CABLE' },
    ];
    const vp = $('viewport-container');
    if (!vp) return;
    const w = vp.clientWidth;
    const h = vp.clientHeight;
    map.forEach((m) => {
      const el = $(m.id);
      if (!el) return;
      const pt = Scene.getCalloutProjection(m.comp);
      if (!pt) { el.style.opacity = '0'; return; }
      el.style.opacity = '1';
      el.style.left = `${Math.max(85, Math.min(w - 85, pt.x))}px`;
      el.style.top = `${Math.max(58, Math.min(h - 95, pt.y))}px`;
      el.classList.toggle('active-pin', Sim.state.selectedComponentId === m.comp);
    });
  }

  function syncHud() {
    const t = Sim.state.telemetry;
    const p = Sim.state.physics;
    const prev = Sim.state.previousTelemetry;

    // 6 Primary KPI Cards
    setText('kpi-wave-height', t.waveHeight.toFixed(2));
    setText('kpi-wave-period', t.wavePeriod.toFixed(2));
    setText('kpi-voltage', t.voltage.toFixed(2));
    setText('kpi-current', t.current.toFixed(2));
    setText('kpi-power', t.power.toFixed(2));

    if (prev) {
      const fmtD = (v, u) => `${v >= 0 ? '+' : ''}${v.toFixed(2)} ${u}`;
      setText('kpi-wave-height-delta', fmtD(t.waveHeight - prev.waveHeight, 'cm'));
      setText('kpi-wave-period-delta', fmtD(t.wavePeriod - prev.wavePeriod, 's'));
      setText('kpi-voltage-delta', fmtD(t.voltage - prev.voltage, 'V'));
      setText('kpi-current-delta', fmtD(t.current - prev.current, 'A'));
      setText('kpi-power-delta', fmtD(t.power - prev.power, 'W'));
    }

    // Callout pin readouts
    setText('pin-val-wave', `${t.waveHeight.toFixed(2)} cm`);
    setText('pin-val-tilt', `${t.tilt >= 0 ? '+' : ''}${t.tilt.toFixed(1)}°`);
    setText('pin-val-accel', `${t.accelZ >= 0 ? '+' : ''}${t.accelZ.toFixed(2)} m/s²`);
    setText('pin-val-power', `${t.power.toFixed(2)} W`);
    setText('pin-val-volt', `${t.voltage.toFixed(2)} V`);
    setText('pin-val-curr', `${t.current.toFixed(2)} A`);
    setText('pin-val-tension', `${t.tensionN.toFixed(1)} N`);

    // Bottom Tactical HUD Strip
    setText('hud-strip-tilt', `${t.tilt >= 0 ? '+' : ''}${t.tilt.toFixed(1)}°`);
    setText('hud-strip-heave', `${p.buoyDispCm >= 0 ? '+' : ''}${p.buoyDispCm.toFixed(2)} cm`);
    setText('hud-strip-rel', `${p.relMotionCm >= 0 ? '+' : ''}${p.relMotionCm.toFixed(2)} cm`);
    const hg = $('horizon-group');
    if (hg) hg.setAttribute('transform', `rotate(${t.tilt.toFixed(1)} 22 22)`);

    const loadPct = Math.min(100, Math.round((t.tensionN / Math.max(1, Sim.state.thresholds.maxCableTensionN)) * 100));
    setText('hud-strip-load-pct', `${loadPct}%`);
    const lb = $('hud-strip-load-bar');
    if (lb) {
      lb.style.width = `${loadPct}%`;
      lb.className = loadPct >= 95
        ? 'h-full bg-gradient-to-r from-amber-500 to-red-500 transition-all duration-200'
        : loadPct >= 75
        ? 'h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all duration-200'
        : 'h-full bg-gradient-to-r from-[#00E5FF] to-emerald-400 transition-all duration-200';
    }

    // Power Conditioning Chain readouts
    setText('chain-ac', `${t.acVoltage.toFixed(2)} V`);
    setText('chain-dc', `${t.voltage.toFixed(2)} V`);
    setText('chain-curr', `${t.current.toFixed(2)} A`);
    setText('chain-load', Sim.state.cutoffActive ? 'OPEN' : `${t.power.toFixed(2)} W`);

    // Subsystem Health bars
    const setHealth = (valId, barId, pct) => {
      setText(valId, `${pct.toFixed(1)}%`);
      const b = $(barId);
      if (b) b.style.width = `${pct}%`;
    };
    setHealth('health-conn-val', 'health-conn-bar', Sim.state.health.ESP32);
    setHealth('health-sonar-val', 'health-sonar-bar', Sim.state.health.SONAR);
    setHealth('health-imu-val', 'health-imu-bar', Sim.state.health.IMU);
    setHealth('health-ina-val', 'health-ina-bar', Sim.state.health.INA219);
    setHealth('health-cable-val', 'health-cable-bar', Sim.state.health.CABLE);
    setHealth('health-coil-val', 'health-coil-bar', Sim.state.health.COIL);

    setText('resonance-readout', `${p.resonancePct.toFixed(1)}% ${p.resonancePct > 88 ? 'OPTIMAL' : 'OFF-PEAK'}`);
    setText('dev-quality', `${Sim.state.health.ESP32.toFixed(1)}%`);
    setText('modal-snapshot-preview', `${t.waveHeight.toFixed(2)} cm • ${t.power.toFixed(2)} W • ${t.voltage.toFixed(2)} V`);

    // Vessel proximity warning badge (Showroom & Top bar)
    const v = Sim.state.vessel;
    const proxBadge = $('vessel-proximity-badge');
    if (proxBadge) {
      if (!Sim.state.shipEnabled) {
        proxBadge.textContent = 'VESSEL: OFF';
        proxBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400 border border-slate-700';
      } else if (v.proximityLevel === 'CRITICAL') {
        proxBadge.textContent = `VESSEL ALERT: ${v.distanceMeters}m (IN ZONE)`;
        proxBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-red-500/25 text-red-200 border border-red-400/60 animate-pulse';
      } else if (v.proximityLevel === 'WARNING') {
        proxBadge.textContent = `PROXIMITY WARN: ${v.distanceMeters}m`;
        proxBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/25 text-amber-200 border border-amber-400/60';
      } else {
        proxBadge.textContent = `VESSEL: ${v.distanceMeters}m CLEAR`;
        proxBadge.className = 'px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
      }
    }

    // Status Pill & Protection State
    const topPill = $('top-status-pill');
    const topDot = $('top-status-dot');
    const topTxt = $('top-status-text');
    const kpiMain = $('kpi-status-main');
    const kpiBtn = $('btn-toggle-protection');
    if (topPill && topDot && topTxt && kpiMain && kpiBtn) {
      if (t.systemStatus === 'E-STOP') {
        topPill.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider bg-red-600/30 text-red-200 border border-red-400/60';
        topDot.className = 'w-1.5 h-1.5 rounded-full bg-red-400 animate-ping';
        topTxt.textContent = 'EMERGENCY STOP • SIMULATED SAFE STATE';
        kpiMain.textContent = 'E-STOP';
        kpiMain.className = 'mt-1 text-base font-display font-bold text-red-400 leading-tight';
        kpiBtn.textContent = 'Reset Required';
      } else if (t.systemStatus === 'CRITICAL') {
        topPill.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider bg-red-500/25 text-red-200 border border-red-500/50';
        topDot.className = 'w-1.5 h-1.5 rounded-full bg-red-400 animate-ping';
        topTxt.textContent = Sim.state.cutoffActive ? 'POWER CUTOFF TRIPPED (SIM)' : 'CRITICAL OVERLOAD (SIM)';
        kpiMain.textContent = Sim.state.cutoffActive ? 'Cutoff' : 'Critical';
        kpiMain.className = 'mt-1 text-base font-display font-bold text-red-400 leading-tight';
        kpiBtn.textContent = Sim.state.cutoffActive ? 'Relay Open' : 'Protection Off';
      } else if (t.systemStatus === 'WARNING') {
        topPill.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold tracking-wider bg-amber-500/20 text-amber-200 border border-amber-400/45';
        topDot.className = 'w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse';
        topTxt.textContent = 'WARNING • ELEVATED SEA STATE';
        kpiMain.textContent = 'Warning';
        kpiMain.className = 'mt-1 text-base font-display font-bold text-amber-300 leading-tight';
        kpiBtn.textContent = Sim.state.protectionArmed ? 'Protection Armed' : 'Arm Protection';
      } else if (!Sim.state.protectionArmed) {
        topPill.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40';
        topDot.className = 'w-1.5 h-1.5 rounded-full bg-amber-400';
        topTxt.textContent = 'PROTECTION DISARMED';
        kpiMain.textContent = 'Bypassed';
        kpiMain.className = 'mt-1 text-base font-display font-bold text-amber-400 leading-tight';
        kpiBtn.textContent = 'Arm Protection';
      } else {
        topPill.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
        topDot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse';
        topTxt.textContent = 'OPTIMAL • PROTECTION ARMED';
        kpiMain.textContent = 'Optimal';
        kpiMain.className = 'mt-1 text-base font-display font-bold text-emerald-400 leading-tight';
        kpiBtn.textContent = 'Protection Armed';
      }
    }

    // Update emergency banner if active
    const emBanner = $('emergency-cutoff-banner');
    if (emBanner) {
      const showBanner = Sim.state.cutoffActive || Sim.state.emergencyStop;
      emBanner.classList.toggle('hidden', !showBanner);
      if (showBanner) {
        setText('emergency-cutoff-reason', Sim.state.cutoffReason || 'Simulated over-limit protection activated.');
      }
    }

    // Update live induction AC vs DC waveform chart
    if (inductionChart) {
      inductionChart.data.datasets[0].data = [...Sim.state.waveform.ac];
      inductionChart.data.datasets[1].data = [...Sim.state.waveform.dc];
      inductionChart.update('none');
    }

    // Update On-Screen Zoom UI
    if (Scene.getZoomInfo) {
      const zi = Scene.getZoomInfo();
      setText('zoom-pct-label', `${zi.pct}%`);
      const zs = $('slider-zoom');
      if (zs && document.activeElement !== zs) zs.value = zi.radius.toFixed(1);
    }

    // Sync Battery & BMS
    const b = Sim.state.battery;
    setText('bms-soc', b.socPct.toFixed(1));
    setText('bms-volt', `${b.voltageV.toFixed(2)}V`);
    setText('bms-io', `${b.netW >= 0 ? '+' : ''}${b.netW.toFixed(2)}W`);
    setText('bms-load', `${b.loadW.toFixed(2)}W`);
    setText('bms-state', b.state.replace(/_/g, ' '));
    const bmsBar = $('bms-soc-bar');
    if (bmsBar) {
      bmsBar.style.width = `${b.socPct}%`;
      bmsBar.className = b.socPct <= 15
        ? 'h-full bg-red-500 transition-all duration-300'
        : b.socPct >= 95
        ? 'h-full bg-emerald-400 transition-all duration-300'
        : 'h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300';
    }
    const bmsStateEl = $('bms-state');
    if (bmsStateEl) {
      bmsStateEl.className = b.state === 'LOW_BATTERY_SLEEP'
        ? 'px-1.5 py-0.5 rounded text-[9px] bg-red-500/20 text-red-300 border border-red-500/40'
        : b.state === 'OVERCHARGE_PROTECT'
        ? 'px-1.5 py-0.5 rounded text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40'
        : 'px-1.5 py-0.5 rounded text-[9px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
    }

    // Sync Offline & microSD Buffer
    const off = Sim.state.offline;
    setText('sd-queued', off.bufferedCount);
    setText('sd-synced', off.totalSynced);
    setText('sd-status', off.lastSyncText);
    const sdBar = $('sd-bar');
    if (sdBar) sdBar.style.width = `${Math.min(100, (off.bufferedCount / off.sdCapacityRecords) * 100)}%`;
    const wifiBtn = $('btn-toggle-wifi');
    if (wifiBtn) {
      wifiBtn.textContent = off.wifiOnline ? 'WI-FI: ON' : 'WI-FI: OFF';
      wifiBtn.className = off.wifiOnline
        ? 'px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
        : 'px-2 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse';
    }

    // Sync GPS Drift & Geofence
    const g = Sim.state.gps;
    setText('gps-coords', `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}`);
    setText('gps-dist', `${g.distanceM.toFixed(1)} m`);
    const gStat = $('gps-status');
    if (gStat) {
      gStat.textContent = g.breached ? 'GEOFENCE BREACH' : 'IN GEOFENCE';
      gStat.className = g.breached
        ? 'inline-block px-1.5 py-0.5 rounded bg-red-500/25 text-red-200 border border-red-400/60 animate-pulse'
        : 'inline-block px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
    }
    drawGpsMap();

    // Sync Remote Command Log
    const cmdLog = $('cmd-log');
    if (cmdLog) {
      cmdLog.innerHTML = Sim.state.remote.commandLog.slice(0, 8)
        .map((c) => `<div class="flex justify-between gap-1"><span class="truncate text-slate-300">${c.cmd}</span><span class="${c.status === 'ACKED' ? 'text-emerald-400' : 'text-amber-300'} shrink-0">${c.status}</span></div>`)
        .join('');
    }

    // Sync fault checkboxes visually if cleared externally
    if ($('fault-sonar')) $('fault-sonar').checked = Sim.state.faults.hcSr04Loss;
    if ($('fault-imu')) $('fault-imu').checked = Sim.state.faults.mpuStuckNoise;
    if ($('fault-ina')) $('fault-ina').checked = Sim.state.faults.inaOpenCircuit;
    if ($('fault-cable')) $('fault-cable').checked = Sim.state.faults.cableFault;
    if ($('fault-capsize')) $('fault-capsize').checked = Sim.state.faults.capsized;
    if ($('fault-foul') && document.activeElement !== $('fault-foul')) {
      $('fault-foul').value = Sim.state.faults.biofoulingPct;
      setText('fault-foul-val', `${Sim.state.faults.biofoulingPct}%`);
    }

    // Play Web Audio API alarm tones if enabled
    if (t.systemStatus === 'CRITICAL' || t.systemStatus === 'E-STOP') {
      playAlarmTone('CRITICAL');
    } else if (t.systemStatus === 'WARNING') {
      playAlarmTone('WARNING');
    }

    syncInspectorLiveData();
  }

  function pushHistoricalChartSample() {
    if (!Sim.state.isStreaming) return;
    const t = Sim.state.telemetry;
    const nowShort = Sim.formatTime().replace(/ AM| PM/, '');

    if (wavePowerChart && Sim.state.activeTimeframe === '1h') {
      wavePowerChart.data.labels.push(nowShort);
      wavePowerChart.data.datasets[0].data.push(t.waveHeight);
      wavePowerChart.data.datasets[1].data.push(t.power);
      if (wavePowerChart.data.labels.length > 12) {
        wavePowerChart.data.labels.shift();
        wavePowerChart.data.datasets[0].data.shift();
        wavePowerChart.data.datasets[1].data.shift();
      }
      wavePowerChart.update('none');
    }

    if (buoyMotionChart) {
      buoyMotionChart.data.labels.push(nowShort);
      buoyMotionChart.data.datasets[0].data.push(t.accelZ);
      buoyMotionChart.data.datasets[1].data.push(t.tilt);
      if (buoyMotionChart.data.labels.length > 12) {
        buoyMotionChart.data.labels.shift();
        buoyMotionChart.data.datasets[0].data.shift();
        buoyMotionChart.data.datasets[1].data.shift();
      }
      buoyMotionChart.update('none');
    }
    Sim.snapshotPreviousTelemetry();
  }

  // -------------------------------------------------------------------------
  // BIND ALL EVENTS
  // -------------------------------------------------------------------------
  function bindEvents() {
    // Workspace view tabs
    document.querySelectorAll('.app-view-btn').forEach((btn) => {
      btn.addEventListener('click', () => setAppView(btn.dataset.view));
    });

    // Render mode buttons (all 6 modes!)
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((b) => {
          b.className = 'mode-btn px-2 py-1 rounded-md text-[10px] font-mono font-semibold text-slate-400 hover:text-slate-200 transition';
        });
        btn.className = 'mode-btn px-2 py-1 rounded-md text-[10px] font-mono font-semibold bg-cyan-500/20 text-[#00E5FF] border border-cyan-400/40 transition';
        Scene.applyRenderMode(btn.dataset.mode);
        setText('hud-mode-label', btn.dataset.mode);
      });
    });

    // Camera preset buttons (Engineering + Showroom!)
    document.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach((b) => {
          b.classList.remove('bg-slate-700', 'text-cyan-300', 'border-cyan-400/40');
        });
        btn.classList.add('bg-slate-700', 'text-cyan-300');
        if (btn.dataset.cam === 'CINEMATIC') {
          Sim.state.autoOrbit = true;
          updateAutoOrbitLabel();
        }
        Scene.focusCamera(btn.dataset.cam);
      });
    });

    // 3D callout pins click -> inspect component + focus camera
    document.querySelectorAll('.callout-pin').forEach((pin) => {
      pin.addEventListener('click', () => {
        const comp = pin.dataset.comp || pin.dataset.focus;
        const mapped = comp === 'GEN' ? 'COIL' : comp;
        openComponentInspector(mapped);
        Scene.focusCamera(pin.dataset.focus);
      });
    });

    // Inspector quick component list
    document.querySelectorAll('.comp-chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const compId = btn.dataset.comp;
        openComponentInspector(compId);
        const meta = Sim.COMPONENT_CATALOG[compId];
        if (meta && meta.focusPreset) Scene.focusCamera(meta.focusPreset);
      });
    });
    const closeInsp = $('btn-close-inspector');
    if (closeInsp) closeInsp.addEventListener('click', closeComponentInspector);

    // Auto-Orbit & Callouts & Fullscreen
    const updateAutoOrbitLabel = () => {
      const el = $('auto-orbit-state');
      if (el) {
        el.textContent = Sim.state.autoOrbit ? 'ON' : 'OFF';
        el.className = Sim.state.autoOrbit ? 'text-emerald-400 font-semibold' : 'text-slate-400 font-semibold';
      }
    };
    $('btn-auto-orbit')?.addEventListener('click', () => {
      Sim.state.autoOrbit = !Sim.state.autoOrbit;
      updateAutoOrbitLabel();
    });
    $('btn-toggle-callouts')?.addEventListener('click', () => {
      Sim.state.showCallouts = !Sim.state.showCallouts;
      setText('callout-toggle-state', Sim.state.showCallouts ? 'ON' : 'OFF');
    });
    $('btn-fullscreen')?.addEventListener('click', () => {
      const vp = $('viewport-container');
      if (!document.fullscreenElement && vp && vp.requestFullscreen) {
        vp.requestFullscreen().catch(() => {});
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    });

    // Marine life & Ship traffic toggles
    $('toggle-marine-life')?.addEventListener('change', (e) => {
      Sim.state.marineLifeEnabled = e.target.checked;
    });
    $('toggle-ship-traffic')?.addEventListener('change', (e) => {
      Sim.state.shipEnabled = e.target.checked;
    });
    $('toggle-ship-approach')?.addEventListener('change', (e) => {
      Sim.state.shipApproachTest = e.target.checked;
    });

    // Stream Live/Pause, Wave Surge, Protection Toggle
    $('btn-toggle-stream')?.addEventListener('click', () => {
      Sim.state.isStreaming = !Sim.state.isStreaming;
      setText('stream-label', Sim.state.isStreaming ? 'LIVE' : 'PAUSED');
      const dot = $('stream-dot');
      if (dot) dot.className = Sim.state.isStreaming ? 'w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse' : 'w-1.5 h-1.5 rounded-full bg-amber-400';
    });
    $('btn-wave-surge')?.addEventListener('click', () => {
      Sim.triggerWaveSurge();
      setText('stream-label', 'LIVE');
    });
    $('btn-toggle-protection')?.addEventListener('click', () => {
      if (Sim.state.emergencyStop) return;
      Sim.state.protectionArmed = !Sim.state.protectionArmed;
      syncHud();
    });

    // Emergency Stop / Reset / Restore Normal (works in both Emergency panel & Banner)
    document.querySelectorAll('.js-estop').forEach((b) => b.addEventListener('click', () => { Sim.triggerEmergencyStop(); syncHud(); }));
    document.querySelectorAll('.js-reset-sim').forEach((b) => b.addEventListener('click', () => { Sim.resetSimulation(); syncEnvSlidersToState(); syncHud(); }));
    document.querySelectorAll('.js-restore-normal').forEach((b) => b.addEventListener('click', () => { Sim.restoreNormalConditions(); syncEnvSlidersToState(); syncHud(); }));

    // Scenario Buttons + Top 7 Megatsunamis FPV Experience (OTP strictly enforced!)
    const TSUNAMI_API = `${global.location.protocol}//${global.location.hostname || 'localhost'}:8008/api/v1/tsunami`;
    const urlParamsInit = new URLSearchParams(global.location.search);
    const pendingMegaEventId = urlParamsInit.get('event') || 'lituya_1958';
    const pendingMegaFpv = urlParamsInit.get('view') === 'fpv';

    const TSUNAMI_OTP_REQUIRED = Boolean(Sim.TSUNAMI_OTP_REQUIRED);
    const showHud = () => Sim.state.scenario === 'TSUNAMI' && (!TSUNAMI_OTP_REQUIRED || Sim.state.tsunamiAuthorized);

    const syncMegatsunamiHud = () => {
      const hud = $('megatsunami-hud');
      if (!hud) return;
      const show = showHud();
      hud.classList.toggle('hidden', !show);
      if (!show || !Sim.getActiveMegatsunami) return;
      const ev = Sim.getActiveMegatsunami();
      setText('mega-title', `#${ev.rank} ${ev.name}, ${ev.region} (${ev.year})`);
      setText('mega-runup', ev.runUpLabel.split(' (')[0]);
      setText('mega-theme', ev.themeName);
      setText('mega-fatalities', ev.fatalitiesNote);
      setText('mega-trigger', ev.trigger);
      setText('mega-phase', Sim.getTsunamiPhaseLabel() || 'ACTIVE');
      const fpvBtn = $('btn-mega-fpv');
      const topFpvBtn = $('btn-fpv-mode');
      const fpvOn = Scene && Scene.isFirstPerson && Scene.isFirstPerson();
      if (fpvBtn) {
        fpvBtn.textContent = fpvOn ? 'EXIT FPV' : 'ENTER FPV';
        fpvBtn.classList.toggle('bg-cyan-500', fpvOn);
        fpvBtn.classList.toggle('text-slate-950', fpvOn);
        fpvBtn.classList.toggle('bg-red-600', !fpvOn);
        fpvBtn.classList.toggle('text-white', !fpvOn);
      }
      if (topFpvBtn) {
        topFpvBtn.textContent = fpvOn ? 'EXIT FPV' : '1ST PERSON';
      }
      const chipsWrap = $('mega-event-chips');
      if (chipsWrap && Sim.MEGATSUNAMIS) {
        chipsWrap.innerHTML = '';
        Sim.MEGATSUNAMIS.forEach((m) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = m.id === ev.id
            ? 'px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-red-500 text-white border border-red-300'
            : 'px-1.5 py-0.5 rounded text-[8.5px] font-semibold bg-obsidian-950 text-slate-300 border border-slate-700 hover:border-red-400';
          b.textContent = `#${m.rank} ${m.name.split(' / ')[0].split(' ')[0]} ${Math.round(m.runUpM)}m`;
          b.title = `${m.name} (${m.year}) — ${m.runUpLabel}`;
          b.addEventListener('click', () => {
            Sim.selectMegatsunami(m.id);
            syncMegatsunamiHud();
          });
          chipsWrap.appendChild(b);
        });
      }
    };

    if (Scene && Scene.setOnFpvTelemetry) {
      Scene.setOnFpvTelemetry((info) => {
        const wash = $('fpv-underwater-wash');
        if (wash) {
          wash.style.opacity = info.submerged ? String(Math.min(0.92, 0.45 + info.submergeDepth * 0.25)) : '0';
        }
        if (Sim.state.scenario === 'TSUNAMI') {
          setText('mega-phase', Sim.getTsunamiPhaseLabel() || 'ACTIVE');
          const hint = $('mega-fpv-hint');
          if (hint) {
            hint.textContent = info.submerged
              ? 'UNDERWATER ENGULFMENT — HOLD ON'
              : `Eye ${info.eyeY.toFixed(1)}u • Ahead ${(info.wallDelta >= 0 ? '+' : '')}${info.wallDelta.toFixed(1)}u`;
          }
        }
      });
    }

    const toggleFpv = () => {
      if (!Scene || !Scene.setFirstPerson) return;
      const next = !Scene.isFirstPerson();
      Scene.setFirstPerson(next);
      if (!next) {
        const wash = $('fpv-underwater-wash');
        if (wash) wash.style.opacity = '0';
      }
      syncMegatsunamiHud();
    };
    $('btn-mega-fpv')?.addEventListener('click', toggleFpv);
    $('btn-fpv-mode')?.addEventListener('click', toggleFpv);

    $('btn-mega-audio')?.addEventListener('click', () => {
      if (!Scene || !Scene.setOceanAudioEnabled) return;
      const on = Scene.setOceanAudioEnabled(!Scene.isOceanAudioOn());
      const btn = $('btn-mega-audio');
      if (btn) btn.textContent = on ? 'SOUND ON' : 'SOUND OFF';
    });

    const openTsunamiModal = () => {
      const m = $('tsunami-otp-modal');
      if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
      setText('tsunami-otp-status', '');
    };
    const closeTsunamiModal = () => {
      const m = $('tsunami-otp-modal');
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    };
    $('btn-close-tsunami-modal')?.addEventListener('click', closeTsunamiModal);

    $('btn-tsunami-send-otp')?.addEventListener('click', async () => {
      const engId = ($('tsunami-eng-id')?.value || '').trim();
      if (!engId) { setText('tsunami-otp-status', 'Enter an authorized Lab Engineer ID first.'); return; }
      setText('tsunami-otp-status', 'Requesting OTP from MySQL...');
      try {
        const resp = await fetch(`${TSUNAMI_API}/request-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engineer_id: engId }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.detail || `HTTP ${resp.status}`);
        const disp = $('tsunami-otp-display');
        if (disp) disp.classList.remove('hidden');
        setText('tsunami-otp-code-text', data.otp_code);
        setText('tsunami-otp-status', `OTP issued for ${data.engineer_name} (${data.engineer_id}). Valid for 10 min.`);
      } catch (err) {
        setText('tsunami-otp-status', `DENIED: ${err.message || err}`);
      }
    });

    $('btn-tsunami-verify')?.addEventListener('click', async () => {
      const engId = ($('tsunami-eng-id')?.value || '').trim();
      const otp = ($('tsunami-otp-input')?.value || '').replace(/\D/g, '').slice(0, 6);
      if (!engId || otp.length !== 6) {
        setText('tsunami-otp-status', 'Enter BOTH your Lab Engineer ID and 6-digit OTP.');
        return;
      }
      setText('tsunami-otp-status', 'Verifying OTP in MySQL...');
      try {
        const resp = await fetch(`${TSUNAMI_API}/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engineer_id: engId, otp_code: otp }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok || !data.authorized) throw new Error(data.detail || `HTTP ${resp.status}`);
        closeTsunamiModal();
        if (pendingMegaEventId && Sim.selectMegatsunami) Sim.selectMegatsunami(pendingMegaEventId);
        Sim.applyScenario('TSUNAMI', true);
        if (Scene && Scene.applyAppView) Scene.applyAppView('SHOWROOM');
        if (pendingMegaFpv && Scene && Scene.setFirstPerson) Scene.setFirstPerson(true);
        syncEnvSlidersToState();
        syncMegatsunamiHud();
        syncHud();
      } catch (err) {
        setText('tsunami-otp-status', `LOCKED: ${err.message || err}`);
      }
    });

    document.querySelectorAll('.scenario-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = btn.dataset.scenario;
        if (sc === 'CUSTOM') {
          Sim.state.scenario = 'CUSTOM';
        } else if (sc === 'TSUNAMI' && TSUNAMI_OTP_REQUIRED && !Sim.state.tsunamiAuthorized) {
          openTsunamiModal();
          return;
        } else {
          if (sc === 'TSUNAMI' && pendingMegaEventId && Sim.selectMegatsunami) {
            Sim.selectMegatsunami(pendingMegaEventId);
          }
          Sim.applyScenario(sc, !TSUNAMI_OTP_REQUIRED);
          if (sc === 'TSUNAMI' && Scene && Scene.applyAppView) {
            Scene.applyAppView('SHOWROOM');
          }
          if (sc !== 'TSUNAMI' && Scene && Scene.setFirstPerson && Scene.isFirstPerson()) {
            Scene.setFirstPerson(false);
          }
        }
        syncEnvSlidersToState();
        syncMegatsunamiHud();
        syncHud();
      });
    });

    // Honor URL ?scenario=&event=&view=fpv link from CesiumJS Ocean Map
    try {
      const urlSc = (urlParamsInit.get('scenario') || '').toUpperCase();
      if (urlSc === 'TSUNAMI') {
        if (pendingMegaEventId && Sim.selectMegatsunami) Sim.selectMegatsunami(pendingMegaEventId);
        if (TSUNAMI_OTP_REQUIRED) {
          setTimeout(openTsunamiModal, 420);
        } else {
          Sim.applyScenario('TSUNAMI', true);
          if (Scene && Scene.applyAppView) Scene.applyAppView('SHOWROOM');
          if (pendingMegaFpv && Scene && Scene.setFirstPerson) Scene.setFirstPerson(true);
          syncEnvSlidersToState();
          syncMegatsunamiHud();
          syncHud();
        }
      } else if (urlSc && Sim.SCENARIOS[urlSc]) {
        Sim.applyScenario(urlSc);
        if (Scene && Scene.applyAppView) Scene.applyAppView('SHOWROOM');
        syncEnvSlidersToState();
      }
    } catch (_) { /* ignore */ }
    setInterval(() => {
      if (showHud()) {
        setText('mega-phase', Sim.getTsunamiPhaseLabel() || 'ACTIVE');
      }
    }, 600);

    // Original Left-Rail Wave Tank Sliders (synced with Custom Env!)
    $('slider-freq')?.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      Sim.state.env.frequencyHz = v;
      Sim.state.env.periodS = Number((1 / v).toFixed(2));
      Sim.state.scenario = 'CUSTOM';
      syncEnvSlidersToState();
    });
    $('slider-amp')?.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      Sim.state.env.amplitudeCm = v;
      Sim.state.env.waveHeightCm = v;
      Sim.state.scenario = 'CUSTOM';
      syncEnvSlidersToState();
    });
    $('btn-reset-physics')?.addEventListener('click', () => {
      Sim.restoreNormalConditions();
      syncEnvSlidersToState();
    });

    // Full Custom Environmental Simulation Sliders
    const bindEnvSlider = (id, key, onExtra) => {
      $(id)?.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        Sim.state.env[key] = v;
        Sim.state.scenario = 'CUSTOM';
        if (onExtra) onExtra(v);
        syncEnvSlidersToState();
      });
    };
    bindEnvSlider('env-height', 'waveHeightCm', (v) => { Sim.state.env.amplitudeCm = v; });
    bindEnvSlider('env-amp', 'amplitudeCm', (v) => { Sim.state.env.waveHeightCm = v; });
    bindEnvSlider('env-freq', 'frequencyHz', (v) => { Sim.state.env.periodS = Number((1 / Math.max(0.2, v)).toFixed(2)); });
    bindEnvSlider('env-period', 'periodS', (v) => { Sim.state.env.frequencyHz = Number((1 / Math.max(0.8, v)).toFixed(2)); });
    bindEnvSlider('env-dir', 'directionDeg');
    bindEnvSlider('env-speed', 'speedMult');
    bindEnvSlider('env-wind', 'windIntensity');
    bindEnvSlider('env-current', 'currentIntensity');
    bindEnvSlider('env-duration', 'durationSec');

    // Close Emergency / Analytics floating panels
    $('btn-close-emergency-panel')?.addEventListener('click', () => $('emergency-overlay-panel')?.classList.add('hidden'));
    $('btn-close-analytics-panel')?.addEventListener('click', () => $('analytics-overlay-panel')?.classList.add('hidden'));

    // Right rail tabs
    document.querySelectorAll('.right-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchRightTab(btn.dataset.tab));
    });

    // Timeframes
    document.querySelectorAll('.tf-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sim.state.activeTimeframe = btn.dataset.tf;
        document.querySelectorAll('.tf-btn').forEach((b) => {
          b.className = 'tf-btn px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-400 hover:text-slate-200';
        });
        btn.className = 'tf-btn px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/20 text-[#00E5FF]';
        if (wavePowerChart && TF_SEEDS[Sim.state.activeTimeframe]) {
          wavePowerChart.data.labels = [...TF_SEEDS[Sim.state.activeTimeframe].labels];
          wavePowerChart.data.datasets[0].data = [...TF_SEEDS[Sim.state.activeTimeframe].wave];
          wavePowerChart.data.datasets[1].data = [...TF_SEEDS[Sim.state.activeTimeframe].power];
          wavePowerChart.update();
        }
      });
    });

    // Alerts modals & Ack All
    $('btn-ack-all')?.addEventListener('click', () => {
      Sim.state.alerts.forEach((a) => { a.acked = true; });
      Sim.saveAlerts();
      renderAlerts();
    });
    $('btn-view-all-alerts')?.addEventListener('click', () => $('alerts-modal')?.classList.replace('hidden', 'flex'));
    $('btn-close-alerts-modal')?.addEventListener('click', () => $('alerts-modal')?.classList.replace('flex', 'hidden'));

    // Notes filters & modal
    document.querySelectorAll('.note-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sim.state.activeNoteFilter = btn.dataset.cat;
        document.querySelectorAll('.note-filter-btn').forEach((b) => {
          b.className = 'note-filter-btn px-2 py-0.5 rounded text-[10px] font-mono text-slate-400 hover:text-slate-200 border border-slate-800';
        });
        btn.className = 'note-filter-btn px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/20 text-[#00E5FF] border border-cyan-400/35';
        renderNotes();
      });
    });
    const closeNoteModal = () => $('note-modal')?.classList.replace('flex', 'hidden');
    $('btn-open-note-modal')?.addEventListener('click', () => $('note-modal')?.classList.replace('hidden', 'flex'));
    $('btn-close-note-modal')?.addEventListener('click', closeNoteModal);
    $('btn-cancel-note')?.addEventListener('click', closeNoteModal);
    $('note-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = Sim.state.telemetry;
      Sim.state.notes.unshift({
        id: Date.now(),
        category: $('note-category').value,
        timeAgo: 'Just now',
        title: $('note-title').value.trim(),
        description: $('note-desc').value.trim(),
        snapshot: $('note-attach-snapshot').checked ? `${t.waveHeight.toFixed(2)} cm • ${t.power.toFixed(2)} W • ${t.voltage.toFixed(2)} V` : null,
      });
      Sim.saveNotes();
      e.target.reset();
      closeNoteModal();
      renderNotes();
    });

    // Configurable Protection Thresholds
    const saveThBtn = $('btn-save-thresholds');
    if (saveThBtn) {
      saveThBtn.addEventListener('click', () => {
        Sim.saveThresholds({
          maxWaveHeightCm: parseFloat($('th-wave').value) || 4.5,
          maxCableTensionN: parseFloat($('th-tension').value) || 24,
          maxTiltDeg: parseFloat($('th-tilt').value) || 20,
          maxPowerW: parseFloat($('th-power').value) || 2.2,
        });
        setText('th-saved-msg', 'Thresholds updated!');
        setTimeout(() => setText('th-saved-msg', ''), 2000);
      });
    }

    // Sound Alarms (Web Audio API)
    $('btn-toggle-sound')?.addEventListener('click', () => {
      Sim.state.soundAlerts = !Sim.state.soundAlerts;
      if (Sim.state.soundAlerts) ensureAudio();
      setText('sound-label', Sim.state.soundAlerts ? 'SFX: ON' : 'SFX: OFF');
      const btn = $('btn-toggle-sound');
      if (btn) {
        btn.className = Sim.state.soundAlerts
          ? 'inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-mono font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-400/45 transition active:scale-95'
          : 'inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-mono font-semibold bg-obsidian-800 hover:bg-obsidian-700 text-slate-300 border border-slate-700 transition active:scale-95';
      }
    });

    // On-Screen Zoom Controls (In / Out / Slider / Reset)
    $('btn-zoom-in')?.addEventListener('click', () => Scene.zoomBy(0.78));
    $('btn-zoom-out')?.addEventListener('click', () => Scene.zoomBy(1.28));
    $('slider-zoom')?.addEventListener('input', (e) => Scene.setZoomRadius(parseFloat(e.target.value)));
    $('btn-zoom-reset')?.addEventListener('click', () => Scene.focusCamera(Sim.state.appView === 'SHOWROOM' ? 'AERIAL' : 'ISO'));

    // Battery Chemistry selector
    $('bms-chem')?.addEventListener('change', (e) => Sim.setBatteryChemistry(e.target.value));

    // Offline Wi-Fi toggle
    $('btn-toggle-wifi')?.addEventListener('click', () => Sim.setWifiOnline(!Sim.state.offline.wifiOnline));

    // GPS Geofence slider & Reset Anchor
    $('gps-fence-slider')?.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      Sim.state.gps.geofenceRadiusM = v;
      setText('gps-fence-val', `${v.toFixed(0)} m`);
    });
    $('btn-reset-gps')?.addEventListener('click', () => Sim.resetGpsAnchor());

    // Remote Control Commands (Dashboard -> ESP32)
    $('cmd-cutoff')?.addEventListener('click', () => Sim.sendRemoteCommand('REMOTE_CUTOFF'));
    $('cmd-reset')?.addEventListener('click', () => Sim.sendRemoteCommand('FORCE_RESET'));
    $('cmd-rate')?.addEventListener('change', (e) => Sim.sendRemoteCommand('SET_RATE', parseFloat(e.target.value)));
    $('cmd-low-power')?.addEventListener('change', (e) => Sim.sendRemoteCommand('LOW_POWER', e.target.checked));
    $('cmd-ble')?.addEventListener('change', (e) => Sim.sendRemoteCommand('BLE_BEACON', e.target.checked));

    // Fault Injection Controls
    $('fault-sonar')?.addEventListener('change', (e) => { Sim.state.faults.hcSr04Loss = e.target.checked; });
    $('fault-imu')?.addEventListener('change', (e) => { Sim.state.faults.mpuStuckNoise = e.target.checked; });
    $('fault-ina')?.addEventListener('change', (e) => { Sim.state.faults.inaOpenCircuit = e.target.checked; });
    $('fault-cable')?.addEventListener('change', (e) => { Sim.state.faults.cableFault = e.target.checked; });
    $('fault-capsize')?.addEventListener('change', (e) => { Sim.state.faults.capsized = e.target.checked; });
    $('fault-foul')?.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10) || 0;
      Sim.state.faults.biofoulingPct = v;
      setText('fault-foul-val', `${v}%`);
    });
    $('btn-clear-faults')?.addEventListener('click', () => Sim.clearAllFaults());
  }

  function boot() {
    initCharts();
    bindEvents();
    Sim.setOnAlert(renderAlerts);
    renderAlerts();
    renderNotes();
    syncEnvSlidersToState();

    // Populate threshold inputs
    if ($('th-wave')) $('th-wave').value = Sim.state.thresholds.maxWaveHeightCm;
    if ($('th-tension')) $('th-tension').value = Sim.state.thresholds.maxCableTensionN;
    if ($('th-tilt')) $('th-tilt').value = Sim.state.thresholds.maxTiltDeg;
    if ($('th-power')) $('th-power').value = Sim.state.thresholds.maxPowerW;

    const initResult = Scene.init({
      container: $('viewport-container'),
      canvas: $('three-canvas'),
      onComponentClick: (compId) => openComponentInspector(compId),
      onFrame: () => {
        updateCalloutPins();
        const now = performance.now();
        if (now - lastHudSyncMs > 120) {
          lastHudSyncMs = now;
          syncHud();
        }
      },
    });

    if (!initResult.ok) {
      const fb = $('webgl-fallback');
      if (fb) {
        fb.classList.remove('hidden');
        setText('webgl-fallback-reason', initResult.reason);
      }
    }

    syncHud();
    setInterval(pushHistoricalChartSample, 1500);
    setInterval(() => {
      Sim.state.uptimeSeconds++;
      const m = Math.floor(Sim.state.uptimeSeconds / 60);
      const s = Sim.state.uptimeSeconds % 60;
      setText('top-uptime', `${m}m ${s}s`);
      setText('dev-uptime', `${m}m ${s}s`);
      setText('mission-clock', Sim.formatTime());
    }, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
