(function () {
  'use strict';

  const STORAGE_KEY = 'starter_rhythm_feedings_v1';

  const form = document.getElementById('feeding-form');
  const feedTimeInput = document.getElementById('feed-time');
  const starterInput = document.getElementById('starter-g');
  const flourInput = document.getElementById('flour-g');
  const waterInput = document.getElementById('water-g');
  const ratioPreview = document.getElementById('ratio-preview');
  const flourBlendInput = document.getElementById('flour-blend');
  const ambientTempInput = document.getElementById('ambient-temp');
  const peakRiseInput = document.getElementById('peak-rise');
  const hoursToPeakInput = document.getElementById('hours-to-peak');
  const notesInput = document.getElementById('feed-notes');

  const canvas = document.getElementById('rise-canvas');
  const curveMeta = document.getElementById('curve-meta');
  const curveCaption = document.getElementById('curve-caption');
  const clearLogBtn = document.getElementById('clear-log-btn');
  const emptyState = document.getElementById('empty-state');
  const logList = document.getElementById('log-list');

  let feedings = [];
  let selectedId = null;

  function toLocalDateTimeValue(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return (
      date.getFullYear() +
      '-' +
      pad(date.getMonth() + 1) +
      '-' +
      pad(date.getDate()) +
      'T' +
      pad(date.getHours()) +
      ':' +
      pad(date.getMinutes())
    );
  }

  function loadFeedings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function saveFeedings(items) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (err) {
      // Ignore storage quota or privacy-mode errors
    }
  }

  function computeRatio(starterG, flourG, waterG) {
    if (!(starterG > 0) || !(flourG > 0) || !(waterG > 0)) {
      return null;
    }
    const flourRatio = flourG / starterG;
    const waterRatio = waterG / starterG;
    const hydration = (waterG / flourG) * 100;
    return {
      flourRatio,
      waterRatio,
      hydration,
      label: `1 : ${flourRatio.toFixed(1)} : ${waterRatio.toFixed(1)}`,
      hydrationLabel: `${Math.round(hydration)}% hydration`
    };
  }

  function updateRatioPreview() {
    const starterG = parseFloat(starterInput.value);
    const flourG = parseFloat(flourInput.value);
    const waterG = parseFloat(waterInput.value);
    const ratio = computeRatio(starterG, flourG, waterG);

    if (!ratio) {
      ratioPreview.textContent = 'Enter starter, flour, and water weights';
      return;
    }
    ratioPreview.textContent = `Ratio ${ratio.label} · ${ratio.hydrationLabel}`;
  }

  function describeAmbient(tempC) {
    if (Number.isNaN(tempC)) return 'ambient not noted';
    if (tempC < 19) return `${tempC.toFixed(1)}°C (cool, slower rise)`;
    if (tempC <= 24) return `${tempC.toFixed(1)}°C (even, steady)`;
    if (tempC <= 27) return `${tempC.toFixed(1)}°C (warm, brisk)`;
    return `${tempC.toFixed(1)}°C (hot, watch closely)`;
  }

  function formatDisplayDate(isoLocal) {
    if (!isoLocal) return 'Unknown time';
    const d = new Date(isoLocal);
    if (Number.isNaN(d.getTime())) return isoLocal;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderLog() {
    if (!logList) return;

    if (feedings.length === 0) {
      if (emptyState) emptyState.hidden = false;
      if (clearLogBtn) clearLogBtn.hidden = true;
      logList.innerHTML = '';
      return;
    }

    if (emptyState) emptyState.hidden = true;
    if (clearLogBtn) clearLogBtn.hidden = false;

    const activeId = selectedId || feedings[0].id;

    logList.innerHTML = feedings
      .map((entry) => {
        const ratio = computeRatio(entry.starterG, entry.flourG, entry.waterG);
        const ratioText = ratio ? `${ratio.label} (${ratio.hydrationLabel})` : '—';
        const isSelected = entry.id === activeId;
        const blendText = entry.flourBlend ? escapeHtml(entry.flourBlend) : 'Standard blend';
        const tempText = Number.isFinite(entry.ambientTemp) ? `${entry.ambientTemp.toFixed(1)}°C` : '—';
        const notesHtml = entry.notes
          ? `<p class="log-notes">${escapeHtml(entry.notes)}</p>`
          : '';

        return `
          <li class="log-item${isSelected ? ' is-selected' : ''}" data-id="${escapeHtml(entry.id)}">
            <button type="button" class="log-select" data-id="${escapeHtml(entry.id)}">
              <div class="log-top">
                <span class="log-date">${escapeHtml(formatDisplayDate(entry.feedTime))}</span>
                <span class="log-ratio">${escapeHtml(ratioText)}</span>
              </div>
              <div class="log-meta">
                <span>${blendText}</span>
                <span>${tempText}</span>
                <span>${entry.peakRise.toFixed(1)}× @ ${entry.hoursToPeak.toFixed(1)}h</span>
              </div>
              ${notesHtml}
            </button>
          </li>
        `;
      })
      .join('');
  }

  function fermentationHeight(t, hoursToPeak, peakRise) {
    if (t <= 0) return 1.0;
    const amplitude = Math.max(0, peakRise - 1.0);
    if (t <= hoursToPeak) {
      const u = t / hoursToPeak;
      const eased = u * u * (3 - 2 * u);
      return 1.0 + amplitude * eased;
    }
    const fallSpan = Math.max(hoursToPeak * 1.15, 2.5);
    const v = Math.min(1, (t - hoursToPeak) / fallSpan);
    const decay = Math.cos((v * Math.PI) / 2);
    return 1.0 + amplitude * Math.max(0, decay * decay);
  }

  function renderCurve() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const logicalW = 640;
    const logicalH = 280;
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, logicalW, logicalH);

    const activeEntry = feedings.find((f) => f.id === selectedId) || feedings[0] || null;

    const pad = { top: 26, right: 24, bottom: 38, left: 46 };
    const plotW = logicalW - pad.left - pad.right;
    const plotH = logicalH - pad.top - pad.bottom;

    const peakRise = activeEntry ? activeEntry.peakRise : 2.5;
    const hoursToPeak = activeEntry ? activeEntry.hoursToPeak : 5.5;
    const maxHours = Math.max(12, Math.ceil((hoursToPeak * 2.1) / 2) * 2);
    const maxRise = Math.max(3.5, Math.ceil(peakRise * 2) / 2 + 0.5);
    const minRise = 0.8;

    const xForHour = (h) => pad.left + (h / maxHours) * plotW;
    const yForRise = (r) => pad.top + ((maxRise - r) / (maxRise - minRise)) * plotH;

    // Subtle horizontal grid lines
    ctx.strokeStyle = '#e4dccf';
    ctx.lineWidth = 1;
    ctx.font = '11px "SFMono-Regular", Consolas, monospace';
    ctx.fillStyle = '#7c7165';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let r = 1; r <= maxRise; r += 0.5) {
      const y = yForRise(r);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(logicalW - pad.right, y);
      ctx.stroke();
      if (Number.isInteger(r) || r === 1.5 || r === 2.5) {
        ctx.fillText(`${r.toFixed(1)}×`, pad.left - 8, y);
      }
    }

    // Baseline (1.0x)
    const baseY = yForRise(1.0);
    ctx.strokeStyle = '#c8bdad';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.left, baseY);
    ctx.lineTo(logicalW - pad.right, baseY);
    ctx.stroke();
    ctx.setLineDash([]);

    // X-axis hour ticks
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const hourStep = maxHours <= 14 ? 2 : 4;
    for (let h = 0; h <= maxHours; h += hourStep) {
      const x = xForHour(h);
      ctx.fillText(`${h}h`, x, logicalH - pad.bottom + 10);
    }

    // Fermentation curve
    const steps = 120;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const h = (i / steps) * maxHours;
      const r = fermentationHeight(h, hoursToPeak, peakRise);
      const x = xForHour(h);
      const y = yForRise(r);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.strokeStyle = activeEntry ? '#7a5c43' : '#b7aa99';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Soft fill under curve
    ctx.lineTo(xForHour(maxHours), baseY);
    ctx.lineTo(xForHour(0), baseY);
    ctx.closePath();
    ctx.fillStyle = activeEntry ? 'rgba(122, 92, 67, 0.12)' : 'rgba(122, 92, 67, 0.05)';
    ctx.fill();

    // Peak marker
    const peakX = xForHour(hoursToPeak);
    const peakY = yForRise(peakRise);
    ctx.beginPath();
    ctx.arc(peakX, peakY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = activeEntry ? '#4a5d4e' : '#9b8f82';
    ctx.fill();

    ctx.fillStyle = '#2c2621';
    ctx.font = '11px "SFMono-Regular", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${peakRise.toFixed(1)}× @ ${hoursToPeak.toFixed(1)}h`, peakX, peakY - 8);

    if (activeEntry) {
      curveMeta.textContent = formatDisplayDate(activeEntry.feedTime);
      curveCaption.textContent = `Ambient: ${describeAmbient(activeEntry.ambientTemp)}.`;
    } else {
      curveMeta.textContent = 'sample arc';
      curveCaption.textContent = 'Estimated fermentation arc based on peak rise and hours to peak.';
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();

    const starterG = parseFloat(starterInput.value);
    const flourG = parseFloat(flourInput.value);
    const waterG = parseFloat(waterInput.value);
    const ambientTemp = parseFloat(ambientTempInput.value);
    const peakRise = parseFloat(peakRiseInput.value);
    const hoursToPeak = parseFloat(hoursToPeakInput.value);

    if (!(starterG > 0) || !(flourG > 0) || !(waterG > 0) || !(peakRise >= 1) || !(hoursToPeak > 0)) {
      return;
    }

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      feedTime: feedTimeInput.value || toLocalDateTimeValue(new Date()),
      starterG,
      flourG,
      waterG,
      flourBlend: flourBlendInput.value.trim(),
      ambientTemp: Number.isFinite(ambientTemp) ? ambientTemp : null,
      peakRise,
      hoursToPeak,
      notes: notesInput.value.trim()
    };

    feedings.unshift(entry);
    selectedId = entry.id;
    saveFeedings(feedings);
    renderLog();
    renderCurve();

    notesInput.value = '';
    feedTimeInput.value = toLocalDateTimeValue(new Date());
  }

  function init() {
    if (feedTimeInput && !feedTimeInput.value) {
      feedTimeInput.value = toLocalDateTimeValue(new Date());
    }

    feedings = loadFeedings();
    if (feedings.length > 0) {
      selectedId = feedings[0].id;
    }

    [starterInput, flourInput, waterInput].forEach((el) => {
      if (el) el.addEventListener('input', updateRatioPreview);
    });

    if (form) {   
      form.addEventListener('submit', handleFormSubmit);
    }

    if (logList) {
      logList.addEventListener('click', (event) => {
        const btn = event.target.closest('.log-select');
        if (!btn) return;
        selectedId = btn.dataset.id;
        renderLog();
        renderCurve();
      });
    }

    if (clearLogBtn) {
      clearLogBtn.addEventListener('click', () => {
        feedings = [];
        selectedId = null;
        saveFeedings(feedings);
        renderLog();
        renderCurve();
      });
    }

    updateRatioPreview();
    renderLog();
    renderCurve();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
