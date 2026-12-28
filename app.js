/* =========================================================
   Bütçem. — %100 Çevrimdışı PWA Uygulama Mantığı
   Veriler yalnızca bu tarayıcıdaki localStorage'da saklanır.
   ========================================================= */

(function () {
  'use strict';

  const STORAGE_KEY = 'butcem_pwa_state_v1';

  const MONTHS_TR = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ];

  const MONTHS_SHORT_TR = [
    'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
    'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'
  ];

  const ALLOC_BUCKETS = [
    { key: 'savings', label: 'Birikim & Yatırım', emoji: '🐷', color: '#49B9A6' },
    { key: 'bills', label: 'Kira & Faturalar', emoji: '🏠', color: '#468BC6' },
    { key: 'spending', label: 'Harcama Sınırı', emoji: '🎯', color: '#87CE34' },
    { key: 'free', label: 'Serbest & Acil', emoji: '☕', color: '#E5A03D' }
  ];

  const DEFAULT_CATEGORIES = [
    { id: 'market', name: 'Market', icon: '🛒', color: '#22A96B' },
    { id: 'yemek', name: 'Yemek', icon: '🍽️', color: '#E67E45' },
    { id: 'kahve', name: 'Kahve', icon: '☕', color: '#8C6239' },
    { id: 'ulasim', name: 'Ulaşım', icon: '⛽', color: '#3B82F6' },
    { id: 'faturalar', name: 'Faturalar', icon: '🧾', color: '#6366F1' },
    { id: 'alisveris', name: 'Alışveriş', icon: '🛍️', color: '#EC4899' },
    { id: 'eglence', name: 'Eğlence', icon: '🎬', color: '#A855F7' },
    { id: 'diger', name: 'Diğer', icon: '📦', color: '#64748B' }
  ];

  const CATEGORY_SWATCHES = [
    '#22A96B', '#49B9A6', '#3B82F6', '#6366F1',
    '#A855F7', '#EC4899', '#E24B4B', '#E67E45',
    '#E5A03D', '#8C6239', '#64748B', '#15402E'
  ];

  const DEFAULT_ALLOCATION = { savings: 20, bills: 35, spending: 25, free: 20 };

  // ----- Tarih Yardımcıları -----
  function getTodayParts() {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate()
    };
  }

  function toMonthKey(year, month) {
    return `${year}-${String(month).padStart(2, '0')}`;
  }

  function parseMonthKey(key) {
    const [y, m] = key.split('-').map(Number);
    return { year: y, month: m };
  }

  function getTodayISO() {
    const t = getTodayParts();
    return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
  }

  function getCurrentMonthKey() {
    const t = getTodayParts();
    return toMonthKey(t.year, t.month);
  }

  function getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function shiftMonthKey(key, delta) {
    const { year, month } = parseMonthKey(key);
    const d = new Date(year, month - 1 + delta, 1);
    return toMonthKey(d.getFullYear(), d.getMonth() + 1);
  }

  function formatDateTR(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${MONTHS_SHORT_TR[m - 1]} ${y}`;
  }

  function formatShortDayMonth(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${d} ${MONTHS_SHORT_TR[m - 1]}`;
  }

  // ----- Para Birimi ve Sayı Yardımcıları -----
  const tlFormatter = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const tlWholeFormatter = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

  function formatTL(val, compact = false) {
    const num = Number.isFinite(val) ? val : 0;
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (compact && Math.abs(abs - Math.round(abs)) < 0.005) {
      return `${sign}₺${tlWholeFormatter.format(Math.round(abs))}`;
    }
    return `${sign}₺${tlFormatter.format(abs)}`;
  }

  function parseAmount(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    if (!raw || typeof raw !== 'string') return NaN;
    let cleaned = raw.trim().replace(/[₺\s]/g, '');
    if (!cleaned) return NaN;

    const hasComma = cleaned.includes(',');
    const hasDot = cleaned.includes('.');

    if (hasComma && hasDot) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (hasComma) {
      cleaned = cleaned.replace(',', '.');
    } else if (hasDot) {
      const parts = cleaned.split('.');
      if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
        cleaned = cleaned.replace(/\./g, '');
      }
    }

    const val = Number(cleaned);
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : NaN;
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return `rgba(34, 169, 107, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ----- Durum (State) Yönetimi -----
  function createInitialState() {
    return {
      version: 1,
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      months: {},
      expenses: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        categories: Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
        months: parsed.months && typeof parsed.months === 'object' ? parsed.months : {},
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : []
      };
    } catch {
      return createInitialState();
    }
  }

  let state = loadState();
  let activeTab = 'summary';
  let activeMonth = getCurrentMonthKey();
  let pickerYear = getTodayParts().year;
  let expenseFilterCategory = 'all';
  let expenseSearchQuery = '';
  let expenseSort = 'date-desc';
  let selectedCatColor = CATEGORY_SWATCHES[0];
  let toastTimer = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Tarayıcı depolama alanına yazılamadı.');
    }
  }

  function getMonthConfig(monthKey) {
    const existing = state.months[monthKey];
    if (existing) {
      return {
        income: Number(existing.income) || 0,
        allocation: {
          savings: Number(existing.allocation?.savings ?? 20),
          bills: Number(existing.allocation?.bills ?? 35),
          spending: Number(existing.allocation?.spending ?? 25),
          free: Number(existing.allocation?.free ?? 20)
        },
        limitMode: existing.limitMode === 'manual' ? 'manual' : 'auto',
        manualLimit: Number(existing.manualLimit) || 0
      };
    }
    return {
      income: 0,
      allocation: { ...DEFAULT_ALLOCATION },
      limitMode: 'auto',
      manualLimit: 0
    };
  }

  function updateMonthConfig(monthKey, updater) {
    const current = getMonthConfig(monthKey);
    const updated = updater(current);
    state.months[monthKey] = updated;
    saveState();
    return updated;
  }

  function getEffectiveLimit(cfg) {
    if (cfg.limitMode === 'manual') {
      return Math.max(0, Number(cfg.manualLimit) || 0);
    }
    return Math.round(((cfg.income * cfg.allocation.spending) / 100) * 100) / 100;
  }

  function getCategoryById(id) {
    return (
      state.categories.find((c) => c.id === id) ||
      { id: 'diger', name: 'Diğer', icon: '📦', color: '#64748B' }
    );
  }

  function getMonthExpenses(monthKey) {
    return state.expenses.filter((e) => e.date && e.date.startsWith(monthKey));
  }

  function getMonthExpensesWithStatus(monthKey, limit) {
    const list = getMonthExpenses(monthKey).slice().sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    let running = 0;
    const statusMap = new Map();
    for (const item of list) {
      running = Math.round((running + item.amount) * 100) / 100;
      let status = 'neutral';
      if (limit > 0) {
        status = running <= limit ? 'safe' : 'over';
      }
      statusMap.set(item.id, { status, running });
    }
    return { list, statusMap, total: running };
  }

  function getCategoryBreakdown(monthExpenses) {
    const totals = new Map();
    const counts = new Map();
    let grandTotal = 0;

    for (const exp of monthExpenses) {
      grandTotal += exp.amount;
      totals.set(exp.categoryId, (totals.get(exp.categoryId) || 0) + exp.amount);
      counts.set(exp.categoryId, (counts.get(exp.categoryId) || 0) + 1);
    }

    const items = Array.from(totals.entries())
      .map(([catId, amount]) => {
        const cat = getCategoryById(catId);
        return {
          category: cat,
          amount: Math.round(amount * 100) / 100,
          count: counts.get(catId) || 0,
          pct: grandTotal > 0 ? (amount / grandTotal) * 100 : 0
        };
      })
      .sort((a, b) => b.amount - a.amount);

    return { items, grandTotal: Math.round(grandTotal * 100) / 100 };
  }

  // ----- Gelir Dağılımı Kaydırıcı Hesaplama (Toplam Her Zaman %100) -----
  function rebalanceAllocation(alloc, changedKey, rawNewVal) {
    const newVal = Math.max(0, Math.min(100, Math.round(rawNewVal)));
    const next = { ...alloc, [changedKey]: newVal };
    const others = ALLOC_BUCKETS.map((b) => b.key).filter((k) => k !== changedKey);
    const remainingTarget = 100 - newVal;
    const currentOthersSum = others.reduce((sum, k) => sum + (alloc[k] || 0), 0);

    if (currentOthersSum === 0) {
      const base = Math.floor(remainingTarget / others.length);
      let rem = remainingTarget - base * others.length;
      for (const k of others) {
        next[k] = base + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
      }
    } else {
      let assigned = 0;
      const rawShares = others.map((k) => {
        const exact = (alloc[k] / currentOthersSum) * remainingTarget;
        const floored = Math.floor(exact);
        assigned += floored;
        return { key: k, floored, frac: exact - floored };
      });
      let rem = remainingTarget - assigned;
      rawShares.sort((a, b) => b.frac - a.frac);
      for (const item of rawShares) {
        next[item.key] = item.floored + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
      }
    }
    return next;
  }

  // ----- Bildirim (Toast) -----
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  // ----- Sekme Değiştirme -----
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${tabName}`);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      const isCurrent = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isCurrent);
      if (isCurrent) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderAll();
  }

  // ----- Tarih Alanını Aktif Aya Senkronize Et -----
  function syncQuickDateInput() {
    const input = document.getElementById('expense-date');
    const currentKey = getCurrentMonthKey();
    if (activeMonth === currentKey) {
      input.value = getTodayISO();
    } else {
      const { year, month } = parseMonthKey(activeMonth);
      const lastDay = getDaysInMonth(year, month);
      input.value = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    }
  }

  // ----- Üst Başlık & Ay Gösterimi -----
  function renderHeader() {
    const { year, month } = parseMonthKey(activeMonth);
    const today = getTodayParts();
    const isCurrentMonth = activeMonth === getCurrentMonthKey();
    const label = isCurrentMonth
      ? `${today.day} ${MONTHS_SHORT_TR[today.month - 1]} ${today.year}`
      : `${MONTHS_TR[month - 1]} ${year}`;

    document.getElementById('header-date-text').textContent = label;
    document.getElementById('alloc-month-label').textContent = `${MONTHS_TR[month - 1]} ${year}`;

    const hintEl = document.getElementById('quick-form-month-hint');
    hintEl.textContent = isCurrentMonth ? '' : `${MONTHS_TR[month - 1]} ${year}`;
  }

  // ----- Hero Kartı -----
  function renderHeroCard() {
    const cfg = getMonthConfig(activeMonth);
    const limit = getEffectiveLimit(cfg);
    const { list, total } = getMonthExpensesWithStatus(activeMonth, limit);
    const isCurrentMonth = activeMonth === getCurrentMonthKey();

    const todayEl = document.getElementById('hero-today-text');
    if (isCurrentMonth) {
      const todayISO = getTodayISO();
      const todaySum = list
        .filter((e) => e.date === todayISO)
        .reduce((acc, e) => acc + e.amount, 0);
      todayEl.textContent = `Bugün harcadığın: ${formatTL(todaySum)}`;
    } else {
      const { year, month } = parseMonthKey(activeMonth);
      const avg = total / getDaysInMonth(year, month);
      todayEl.textContent = `Günlük ortalama: ${formatTL(avg)}`;
    }

    document.getElementById('hero-month-total').textContent = formatTL(total);
    document.getElementById('hero-limit-amount').textContent = formatTL(limit);
    document.getElementById('hero-limit-tag').textContent = `Sınır: ${formatTL(limit, true)}`;

    const safeBar = document.getElementById('hero-bar-safe');
    const overBar = document.getElementById('hero-bar-over');
    const marker = document.getElementById('hero-bar-marker');
    const track = document.getElementById('hero-bar-track');
    const safeLabel = document.getElementById('hero-safe-label');
    const pill = document.getElementById('hero-status-pill');

    safeBar.classList.remove('has-over');
    pill.className = 'hero-status-pill';

    if (limit <= 0) {
      safeBar.style.width = '0%';
      overBar.style.width = '0%';
      marker.hidden = true;
      track.setAttribute('aria-valuenow', '0');
      safeLabel.textContent = 'Gelir veya sınır belirleyin';
      pill.textContent = 'Sınır Belirlenmedi';
      pill.classList.add('neutral');
    } else if (total <= limit) {
      const pct = Math.min(100, (total / limit) * 100);
      const remaining = Math.max(0, limit - total);
      safeBar.style.width = `${pct.toFixed(1)}%`;
      overBar.style.width = '0%';
      marker.hidden = true;
      track.setAttribute('aria-valuenow', String(Math.round(pct)));
      safeLabel.textContent = `Güvenli Limit (${formatTL(limit, true)})`;

      if (pct >= 85 && total > 0) {
        pill.textContent = `Sınıra Yakın (Kalan ${formatTL(remaining, true)})`;
        pill.classList.add('warn');
      } else {
        pill.textContent = `Kalan: ${formatTL(remaining)}`;
        pill.classList.add('safe');
      }
    } else {
      const overAmount = total - limit;
      const limitPos = Math.max(46, Math.min(82, (limit / total) * 100));
      safeBar.style.width = `${limitPos.toFixed(1)}%`;
      safeBar.classList.add('has-over');
      overBar.style.width = `${(100 - limitPos).toFixed(1)}%`;
      marker.hidden = false;
      marker.style.left = `${limitPos.toFixed(1)}%`;
      track.setAttribute('aria-valuenow', '100');
      safeLabel.textContent = `Güvenli Limit (${formatTL(limit, true)})`;
      pill.textContent = `Sınır Aşıldı (+${formatTL(overAmount)})`;
      pill.classList.add('over');
    }
  }

  // ----- Kategori Select Seçeneklerini Güncelle -----
  function renderCategorySelects() {
    const selects = [
      document.getElementById('expense-category'),
      document.getElementById('edit-expense-category')
    ];
    for (const sel of selects) {
      if (!sel) continue;
      const prev = sel.value;
      sel.innerHTML = state.categories
        .map((c) => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.icon)} ${escapeHTML(c.name)}</option>`)
        .join('');
      if (prev && state.categories.some((c) => c.id === prev)) {
        sel.value = prev;
      }
    }
  }

  // ----- SVG Aylık Trend Grafiği (Yeşil -> Kırmızı Sınır Geçişli) -----
  function renderTrendChart(container, monthKey, opts = {}) {
    const cfg = getMonthConfig(monthKey);
    const limit = getEffectiveLimit(cfg);
    const expenses = getMonthExpenses(monthKey);
    const { year, month } = parseMonthKey(monthKey);
    const daysInMonth = getDaysInMonth(year, month);
    const isCurrentMonth = monthKey === getCurrentMonthKey();
    const todayDay = getTodayParts().day;
    const endDay = isCurrentMonth ? Math.max(todayDay, ...expenses.map((e) => Number(e.date.slice(8, 10))), 1) : daysInMonth;

    if (expenses.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Henüz bu ay harcama yok</strong>
          İlk harcamanızı eklediğinizde günlük harcama trendiniz ve sınır çizginiz burada görünecek.
        </div>`;
      return;
    }

    const dailyMap = new Array(daysInMonth + 1).fill(0);
    for (const e of expenses) {
      const d = Number(e.date.slice(8, 10));
      if (d >= 1 && d <= daysInMonth) dailyMap[d] += e.amount;
    }

    const points = [];
    let cum = 0;
    for (let d = 1; d <= endDay; d++) {
      cum = Math.round((cum + dailyMap[d]) * 100) / 100;
      points.push({ day: d, daily: dailyMap[d], cum });
    }

    const W = 380;
    const H = opts.tall ? 185 : 138;
    const padL = 8;
    const padR = 10;
    const padT = 26;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxVal = Math.max(cum, limit, 100) * 1.16;
    const xOf = (day) => padL + ((day - 1) / Math.max(1, daysInMonth - 1)) * plotW;
    const yOf = (val) => padT + plotH - (val / maxVal) * plotH;

    // Yumuşak SVG eğrisi (Catmull-Rom / quadratic midpoints)
    let lineD = '';
    if (points.length === 1) {
      const px = xOf(points[0].day);
      const py = yOf(points[0].cum);
      lineD = `M ${padL.toFixed(1)} ${yOf(0).toFixed(1)} L ${px.toFixed(1)} ${py.toFixed(1)}`;
    } else {
      lineD = `M ${xOf(points[0].day).toFixed(1)} ${yOf(points[0].cum).toFixed(1)}`;
      for (let i = 1; i < points.length; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        const x0 = xOf(p0.day);
        const y0 = yOf(p0.cum);
        const x1 = xOf(p1.day);
        const y1 = yOf(p1.cum);
        const cx = (x0 + x1) / 2;
        lineD += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      }
    }

    const lastPt = points[points.length - 1];
    const lastX = xOf(lastPt.day);
    const lastY = yOf(lastPt.cum);
    const baseY = padT + plotH;
    const firstX = points.length === 1 ? padL : xOf(points[0].day);
    const areaD = `${lineD} L ${lastX.toFixed(1)} ${baseY.toFixed(1)} L ${firstX.toFixed(1)} ${baseY.toFixed(1)} Z`;

    const hasLimit = limit > 0;
    const limitY = hasLimit ? yOf(limit) : -20;
    const isOver = hasLimit && cum > limit;
    const uid = opts.idPrefix || 'tr';

    const monthShort = MONTHS_SHORT_TR[month - 1];
    const midDay = 15;

    const interactiveHits = points
      .filter((p, idx) => p.daily > 0 || idx === points.length - 1 || idx === 0)
      .map((p) => {
        const cx = xOf(p.day).toFixed(1);
        const cy = yOf(p.cum).toFixed(1);
        const dotColor = hasLimit && p.cum > limit ? '#DF4545' : '#26B55E';
        return `<circle class="trend-hit" cx="${cx}" cy="${cy}" r="9" fill="transparent" data-day="${p.day}" data-daily="${p.daily}" data-cum="${p.cum}" style="cursor:pointer"/>
                <circle cx="${cx}" cy="${cy}" r="${p.day === lastPt.day ? 4.2 : 2.3}" fill="${dotColor}" pointer-events="none"/>`;
      })
      .join('');

    const endLabelText = isOver
      ? `Aşım: ${formatTL(cum, true)}`
      : `Toplam: ${formatTL(cum, true)}`;
    const endLabelX = Math.min(W - 6, Math.max(84, lastX));
    const endLabelY = Math.max(13, lastY - 9);

    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Aylık harcama trend grafiği">
        <defs>
          <linearGradient id="${uid}-grad-safe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#35C466" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#35C466" stop-opacity="0.02"/>
          </linearGradient>
          <linearGradient id="${uid}-grad-over" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#E24B4B" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#E24B4B" stop-opacity="0.03"/>
          </linearGradient>
          <clipPath id="${uid}-clip-safe">
            <rect x="0" y="${hasLimit ? limitY.toFixed(1) : 0}" width="${W}" height="${H}"/>
          </clipPath>
          <clipPath id="${uid}-clip-over">
            <rect x="0" y="0" width="${W}" height="${hasLimit ? Math.max(0, limitY).toFixed(1) : 0}"/>
          </clipPath>
        </defs>

        <!-- Alt taban çizgisi -->
        <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="#E7EBE6" stroke-width="1"/>

        <!-- Güvenli (yeşil) alan ve çizgi -->
        <g clip-path="url(#${uid}-clip-safe)">
          <path d="${areaD}" fill="url(#${uid}-grad-safe)"/>
          <path d="${lineD}" fill="none" stroke="#2BB85E" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>

        <!-- Sınır aşımı (kırmızı) alan ve çizgi -->
        ${hasLimit ? `
          <g clip-path="url(#${uid}-clip-over)">
            <path d="${areaD}" fill="url(#${uid}-grad-over)"/>
            <path d="${lineD}" fill="none" stroke="#DF4545" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <line x1="${padL}" y1="${limitY.toFixed(1)}" x2="${W - padR}" y2="${limitY.toFixed(1)}" stroke="#D95353" stroke-width="1.35" stroke-dasharray="4 3.5" opacity="0.85"/>
          <text x="${padL + 2}" y="${Math.max(12, limitY - 6).toFixed(1)}" font-size="10.2" font-weight="600" fill="#C23333">
            Belirlenen Sınır: ${escapeHTML(formatTL(limit, true))}
          </text>
        ` : ''}

        ${interactiveHits}

        <!-- Son nokta etiketi -->
        <text x="${endLabelX.toFixed(1)}" y="${endLabelY.toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" fill="${isOver ? '#C23333' : '#177B54'}">
          ${escapeHTML(endLabelText)}
        </text>

        <!-- X Ekseni Etiketleri -->
        <text x="${padL}" y="${H - 5}" font-size="10" fill="#7D8B82">1 ${monthShort}</text>
        <text x="${xOf(midDay).toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="10" fill="#7D8B82">${midDay}</text>
        <text x="${W - padR}" y="${H - 5}" text-anchor="end" font-size="10" fill="#7D8B82">${daysInMonth} ${monthShort}</text>
      </svg>
      <div class="chart-tooltip" hidden></div>
    `;

    const tooltip = container.querySelector('.chart-tooltip');
    container.querySelectorAll('.trend-hit').forEach((circle) => {
      const showInfo = () => {
        const d = circle.dataset.day;
        const daily = Number(circle.dataset.daily);
        const cumVal = Number(circle.dataset.cum);
        tooltip.hidden = false;
        tooltip.innerHTML = `
          <span><strong>${d} ${monthShort}</strong> · O gün: ${formatTL(daily)}</span>
          <strong>Toplam: ${formatTL(cumVal)}</strong>
        `;
      };
      circle.addEventListener('mouseenter', showInfo);
      circle.addEventListener('click', showInfo);
    });
  }

  // ----- Özet Kategori Yüzde Hapları -----
  function renderSummaryCategoryPills() {
    const wrap = document.getElementById('summary-category-pills');
    const expenses = getMonthExpenses(activeMonth);
    const { items } = getCategoryBreakdown(expenses);

    if (items.length === 0) {
      wrap.innerHTML = '';
      return;
    }

    const top = items.slice(0, 3);
    const restPct = items.slice(3).reduce((s, it) => s + it.pct, 0);
    const pills = top.map((it) => {
      const bg = hexToRgba(it.category.color, 0.13);
      return `<span class="cat-pill" style="background:${bg};color:${escapeHTML(it.category.color)}">${escapeHTML(it.category.name)} (%${Math.round(it.pct)})</span>`;
    });

    if (restPct > 0.5) {
      pills.push(`<span class="cat-pill" style="background:rgba(100,116,139,0.13);color:#475569">Diğer (%${Math.round(restPct)})</span>`);
    }
    wrap.innerHTML = pills.join('');
  }

  // ----- Para Yönlendirme Bileşeni (Özet ve Yönlendirme Sekmesinde Ortak) -----
  function renderAllocationWidget(barEl, slidersEl, cfg) {
    barEl.innerHTML = ALLOC_BUCKETS.map((b) => {
      const pct = cfg.allocation[b.key];
      return `<div class="alloc-seg" style="flex-grow:${Math.max(pct, 0.01)};background:${b.color};${pct === 0 ? 'display:none' : ''}">${pct >= 9 ? `${pct}%` : ''}</div>`;
    }).join('');

    const existingSliders = slidersEl.querySelectorAll('.alloc-range');
    if (existingSliders.length !== ALLOC_BUCKETS.length) {
      slidersEl.innerHTML = ALLOC_BUCKETS.map((b) => {
        const pct = cfg.allocation[b.key];
        const amount = (cfg.income * pct) / 100;
        const trackBg = `linear-gradient(to right, ${b.color} 0%, ${b.color} ${pct}%, #DCE2DB ${pct}%, #DCE2DB 100%)`;
        return `
          <div class="alloc-row" data-bucket-row="${b.key}">
            <div class="alloc-name" title="${escapeHTML(b.label)}">
              <span class="alloc-dot" style="background:${b.color}"></span>
              <span class="alloc-label-text">${b.emoji} ${escapeHTML(b.label)} (%${pct})</span>
            </div>
            <input
              type="range"
              class="alloc-range"
              min="0"
              max="100"
              step="1"
              value="${pct}"
              data-bucket="${b.key}"
              style="--slider-color:${b.color};background:${trackBg}"
              aria-label="${escapeHTML(b.label)} yüzdesi"
            />
            <div class="alloc-amount">${formatTL(amount)}</div>
          </div>
        `;
      }).join('');

      slidersEl.querySelectorAll('.alloc-range').forEach((slider) => {
        slider.addEventListener('input', (e) => {
          const bucket = e.target.dataset.bucket;
          const val = Number(e.target.value);
          updateMonthConfig(activeMonth, (cur) => ({
            ...cur,
            allocation: rebalanceAllocation(cur.allocation, bucket, val)
          }));
          renderAll();
        });
      });
    } else {
      ALLOC_BUCKETS.forEach((b) => {
        const row = slidersEl.querySelector(`[data-bucket-row="${b.key}"]`);
        if (!row) return;
        const pct = cfg.allocation[b.key];
        const amount = (cfg.income * pct) / 100;
        const trackBg = `linear-gradient(to right, ${b.color} 0%, ${b.color} ${pct}%, #DCE2DB ${pct}%, #DCE2DB 100%)`;
        const labelEl = row.querySelector('.alloc-label-text');
        const rangeEl = row.querySelector('.alloc-range');
        const amountEl = row.querySelector('.alloc-amount');
        if (labelEl) labelEl.textContent = `${b.emoji} ${b.label} (%${pct})`;
        if (rangeEl) {
          rangeEl.value = String(pct);
          rangeEl.style.background = trackBg;
        }
        if (amountEl) amountEl.textContent = formatTL(amount);
      });
    }
  }

  function renderSummaryAllocation() {
    const cfg = getMonthConfig(activeMonth);
    const limit = getEffectiveLimit(cfg);
    document.getElementById('summary-income-display').textContent = formatTL(cfg.income);

    renderAllocationWidget(
      document.getElementById('summary-alloc-bar'),
      document.getElementById('summary-alloc-sliders'),
      cfg
    );

    const strip = document.getElementById('summary-limit-mode-strip');
    if (cfg.limitMode === 'manual') {
      strip.innerHTML = `
        <span>Aktif Sınır: <strong>${formatTL(limit)}</strong> (Elle belirlendi)</span>
        <button type="button" class="text-link-btn" data-go-tab="allocation">Değiştir</button>
      `;
    } else {
      strip.innerHTML = `
        <span>Aktif Sınır: <strong>${formatTL(limit)}</strong> (Gelirin %${cfg.allocation.spending}'i)</span>
        <button type="button" class="text-link-btn" data-go-tab="allocation">Elle Belirle</button>
      `;
    }
  }

  // ----- Harcama Satırı HTML Üretici -----
  function renderExpenseItemHTML(exp, status, showActions) {
    const cat = getCategoryById(exp.categoryId);
    const title = exp.note && exp.note.trim() ? exp.note.trim() : cat.name;
    const badgeLabel = status === 'over' ? 'Sınır Aşıldı' : status === 'safe' ? 'Güvenli' : 'Kayıtlı';
    const bgTint = hexToRgba(cat.color, 0.14);

    return `
      <div class="expense-item" data-id="${escapeHTML(exp.id)}">
        <div class="expense-left">
          <div class="expense-avatar" style="background:${bgTint}">${escapeHTML(cat.icon)}</div>
          <div class="expense-meta">
            <div class="expense-title">${escapeHTML(title)}</div>
            <div class="expense-sub">${escapeHTML(cat.name)} · ${escapeHTML(formatShortDayMonth(exp.date))}</div>
          </div>
        </div>
        <div class="expense-right">
          <span class="expense-price">${formatTL(exp.amount)}</span>
          <span class="status-badge ${status}">${badgeLabel}</span>
          ${showActions ? `
            <button type="button" class="icon-action-btn edit-exp-btn" data-id="${escapeHTML(exp.id)}" title="Düzenle" aria-label="Harcamayı düzenle">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderSummaryRecentExpenses() {
    const container = document.getElementById('summary-recent-list');
    const cfg = getMonthConfig(activeMonth);
    const limit = getEffectiveLimit(cfg);
    const { list, statusMap } = getMonthExpensesWithStatus(activeMonth, limit);

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Henüz harcama kaydı bulunmuyor</strong>
          Yukarıdaki "+ Harcama Ekle" formundan ilk kaydınızı oluşturabilirsiniz.
        </div>`;
      return;
    }

    const recent = list.slice().reverse().slice(0, 5);
    container.innerHTML = recent
      .map((exp) => renderExpenseItemHTML(exp, statusMap.get(exp.id)?.status || 'neutral', false))
      .join('');

    container.querySelectorAll('.expense-item').forEach((row) => {
      row.style.cursor = 'pointer';
      row.addEventListener('click', () => openEditExpenseModal(row.dataset.id));
    });
  }

  // =========================================================
  // SEKME 2: GRAFİKLER VE ANALİZ
  // =========================================================
  function renderChartsTab() {
    const cfg = getMonthConfig(activeMonth);
    const limit = getEffectiveLimit(cfg);
    const expenses = getMonthExpenses(activeMonth);
    const { items, grandTotal } = getCategoryBreakdown(expenses);
    const { year, month } = parseMonthKey(activeMonth);
    const daysInMonth = getDaysInMonth(year, month);
    const isCurrentMonth = activeMonth === getCurrentMonthKey();
    const elapsedDays = isCurrentMonth ? Math.max(1, getTodayParts().day) : daysInMonth;
    const remainingDays = isCurrentMonth ? Math.max(1, daysInMonth - getTodayParts().day + 1) : 0;

    // 1) Tek Bakışta Özet Kartı
    const insightCard = document.getElementById('charts-insight-card');
    if (items.length === 0) {
      insightCard.innerHTML = `
        <div class="insight-kicker">Tek Bakışta Durum</div>
        <h2 class="insight-headline">Bu ay henüz harcama kaydı yok.</h2>
        <div class="insight-grid">
          <div class="insight-stat">
            <div class="insight-stat-label">Aylık Gelir</div>
            <div class="insight-stat-val">${formatTL(cfg.income, true)}</div>
          </div>
          <div class="insight-stat">
            <div class="insight-stat-label">Aylık Sınır</div>
            <div class="insight-stat-val">${formatTL(limit, true)}</div>
          </div>
          <div class="insight-stat">
            <div class="insight-stat-label">Günlük Güvenli</div>
            <div class="insight-stat-val">${limit > 0 ? formatTL(limit / daysInMonth, true) : '—'}</div>
          </div>
        </div>
      `;
    } else {
      const top = items[0];
      const dailyAvg = grandTotal / elapsedDays;
      const safeDaily = limit > 0 && remainingDays > 0 ? Math.max(0, (limit - grandTotal) / remainingDays) : 0;
      insightCard.innerHTML = `
        <div class="insight-kicker">Tek Bakışta Değer Kaybı</div>
        <h2 class="insight-headline">
          Paranız en çok ${escapeHTML(top.category.icon)} ${escapeHTML(top.category.name)} kategorisine gidiyor (%${Math.round(top.pct)} · ${formatTL(top.amount)}).
        </h2>
        <div class="insight-grid">
          <div class="insight-stat">
            <div class="insight-stat-label">Günlük Ortalama</div>
            <div class="insight-stat-val">${formatTL(dailyAvg, true)}</div>
          </div>
          <div class="insight-stat">
            <div class="insight-stat-label">İşlem Sayısı</div>
            <div class="insight-stat-val">${expenses.length} kayıt</div>
          </div>
          <div class="insight-stat">
            <div class="insight-stat-label">${isCurrentMonth ? 'Kalan Günlük Limit' : 'Ay Sonu Durum'}</div>
            <div class="insight-stat-val">${
              isCurrentMonth
                ? (limit > 0 ? formatTL(safeDaily, true) : 'Sınır yok')
                : (limit > 0 ? (grandTotal <= limit ? 'Güvenli' : 'Aşıldı') : 'Sınır yok')
            }</div>
          </div>
        </div>
      `;
    }

    // 2) Halka (Donut) Grafik + Sıralı Kategori Çubukları
    const donutWrap = document.getElementById('charts-donut-wrap');
    const rankingWrap = document.getElementById('charts-category-ranking');

    if (items.length === 0) {
      donutWrap.innerHTML = `
        <div class="empty-state" style="width:100%">
          <strong>Kategori grafiği için harcama bekleniyor</strong>
          Harcamalarınızı ekledikçe hangi kategoriye ne kadar para gittiğini halka grafikte tek bakışta göreceksiniz.
        </div>`;
      rankingWrap.innerHTML = '';
    } else {
      const size = 210;
      const r = 74;
      const stroke = 28;
      const circ = 2 * Math.PI * r;
      let offset = 0;

      const slices = items.map((it, idx) => {
        const dash = (it.pct / 100) * circ;
        const gap = items.length > 1 ? 2.5 : 0;
        const segLen = Math.max(1, dash - gap);
        const svgSlice = `
          <circle
            class="donut-slice"
            cx="${size / 2}" cy="${size / 2}" r="${r}"
            fill="none"
            stroke="${escapeHTML(it.category.color)}"
            stroke-width="${stroke}"
            stroke-dasharray="${segLen.toFixed(2)} ${(circ - segLen).toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            transform="rotate(-90 ${size / 2} ${size / 2})"
            data-idx="${idx}"
            style="cursor:pointer;transition:opacity 0.15s"
          />
        `;
        offset += dash;
        return svgSlice;
      }).join('');

      donutWrap.innerHTML = `
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Kategori dağılım halka grafiği">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#F0F3EF" stroke-width="${stroke}"/>
          ${slices}
          <text id="donut-center-title" x="${size / 2}" y="${size / 2 - 8}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#66756C">Toplam Harcama</text>
          <text id="donut-center-val" x="${size / 2}" y="${size / 2 + 13}" text-anchor="middle" font-size="16" font-weight="800" fill="#15251C">${escapeHTML(formatTL(grandTotal, true))}</text>
          <text id="donut-center-sub" x="${size / 2}" y="${size / 2 + 30}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#8C9A91">${items.length} kategori</text>
        </svg>
      `;

      const centerTitle = donutWrap.querySelector('#donut-center-title');
      const centerVal = donutWrap.querySelector('#donut-center-val');
      const centerSub = donutWrap.querySelector('#donut-center-sub');

      donutWrap.querySelectorAll('.donut-slice').forEach((slice) => {
        const activate = () => {
          const it = items[Number(slice.dataset.idx)];
          centerTitle.textContent = `${it.category.icon} ${it.category.name}`;
          centerVal.textContent = formatTL(it.amount, true);
          centerSub.textContent = `%${it.pct.toFixed(1)} · ${it.count} işlem`;
        };
        slice.addEventListener('mouseenter', activate);
        slice.addEventListener('click', activate);
      });

      rankingWrap.innerHTML = items.map((it, idx) => `
        <div class="ranking-row">
          <div class="ranking-top">
            <span class="ranking-name">
              <span>${idx + 1}.</span>
              <span>${escapeHTML(it.category.icon)} ${escapeHTML(it.category.name)}</span>
            </span>
            <span class="ranking-values">
              ${formatTL(it.amount)}
              <span class="ranking-pct">%${it.pct.toFixed(1)}</span>
            </span>
          </div>
          <div class="ranking-bar-bg">
            <div class="ranking-bar-fill" style="width:${Math.max(3, it.pct).toFixed(1)}%;background:${escapeHTML(it.category.color)}"></div>
          </div>
        </div>
      `).join('');
    }

    // 3) Detaylı Trend Grafiği
    renderTrendChart(document.getElementById('charts-trend-detail'), activeMonth, {
      tall: true,
      idPrefix: 'dt'
    });

    // 4) Günlük Yoğunluk Çubuk Grafiği
    renderDailyBarsChart(document.getElementById('charts-daily-bars'), activeMonth);

    // 5) Son 6 Ay Karşılaştırması
    renderSixMonthCompare(document.getElementById('charts-monthly-compare'), activeMonth);
  }

  function renderDailyBarsChart(container, monthKey) {
    const expenses = getMonthExpenses(monthKey);
    if (expenses.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Günlük veri yok</strong>
          Harcama eklendikçe en çok harcama yaptığınız günler burada öne çıkacak.
        </div>`;
      return;
    }

    const { year, month } = parseMonthKey(monthKey);
    const daysInMonth = getDaysInMonth(year, month);
    const daily = new Array(daysInMonth + 1).fill(0);
    for (const e of expenses) {
      const d = Number(e.date.slice(8, 10));
      if (d >= 1 && d <= daysInMonth) daily[d] += e.amount;
    }

    const maxDaily = Math.max(...daily, 1);
    const peakDay = daily.indexOf(maxDaily);
    const W = 380;
    const H = 132;
    const padL = 8;
    const padR = 8;
    const padT = 18;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const step = plotW / daysInMonth;
    const barW = Math.max(4, step - 3);

    const bars = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const val = daily[d];
      const h = val > 0 ? Math.max(4, (val / maxDaily) * plotH) : 2;
      const x = padL + (d - 1) * step + (step - barW) / 2;
      const y = padT + plotH - h;
      const fill = val === 0 ? '#ECEFE9' : d === peakDay ? '#E24B4B' : '#2BB85E';
      bars.push(`
        <rect class="daily-bar-rect" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${fill}" data-day="${d}" data-val="${val}" style="cursor:pointer"/>
      `);
    }

    const mShort = MONTHS_SHORT_TR[month - 1];
    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Günlük harcama yoğunluğu">
        <text x="${W - padR}" y="12" text-anchor="end" font-size="10" font-weight="700" fill="#C23333">
          Zirve: ${peakDay} ${mShort} (${escapeHTML(formatTL(maxDaily, true))})
        </text>
        ${bars.join('')}
        <text x="${padL}" y="${H - 5}" font-size="10" fill="#7D8B82">1 ${mShort}</text>
        <text x="${(W / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="10" fill="#7D8B82">15</text>
        <text x="${W - padR}" y="${H - 5}" text-anchor="end" font-size="10" fill="#7D8B82">${daysInMonth} ${mShort}</text>
      </svg>
      <div class="chart-tooltip" hidden></div>
    `;

    const tip = container.querySelector('.chart-tooltip');
    container.querySelectorAll('.daily-bar-rect').forEach((rect) => {
      const show = () => {
        const d = rect.dataset.day;
        const v = Number(rect.dataset.val);
        tip.hidden = false;
        tip.innerHTML = `<span><strong>${d} ${mShort}</strong> harcaması</span><strong>${formatTL(v)}</strong>`;
      };
      rect.addEventListener('mouseenter', show);
      rect.addEventListener('click', show);
    });
  }

  function renderSixMonthCompare(container, focusMonthKey) {
    const keys = [];
    for (let i = -5; i <= 0; i++) {
      keys.push(shiftMonthKey(focusMonthKey, i));
    }

    const rows = keys.map((k) => {
      const cfg = getMonthConfig(k);
      const limit = getEffectiveLimit(cfg);
      const total = getMonthExpenses(k).reduce((s, e) => s + e.amount, 0);
      const { month } = parseMonthKey(k);
      return { key: k, label: MONTHS_SHORT_TR[month - 1], total, limit };
    });

    const maxVal = Math.max(...rows.map((r) => Math.max(r.total, r.limit)), 100);
    const hasAnyData = rows.some((r) => r.total > 0 || r.limit > 0);

    if (!hasAnyData) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Karşılaştırma verisi henüz oluşmadı</strong>
          Aylar ilerledikçe veya geçmiş aylara kayıt girdikçe son 6 aylık karşılaştırmayı burada göreceksiniz.
        </div>`;
      return;
    }

    const W = 380;
    const H = 148;
    const padL = 12;
    const padR = 12;
    const padT = 22;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const colW = plotW / rows.length;
    const barW = Math.min(34, colW * 0.56);

    const barsHTML = rows.map((r, idx) => {
      const cx = padL + idx * colW + colW / 2;
      const barH = r.total > 0 ? Math.max(4, (r.total / maxVal) * plotH) : 3;
      const barY = padT + plotH - barH;
      const isOver = r.limit > 0 && r.total > r.limit;
      const fill = r.total === 0 ? '#E7EBE6' : isOver ? '#E24B4B' : '#2BB85E';
      const limitY = r.limit > 0 ? padT + plotH - (r.limit / maxVal) * plotH : null;
      const isActive = r.key === focusMonthKey;

      return `
        <g class="month-bar-group" data-month="${r.key}" style="cursor:pointer">
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${barY.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6" fill="${fill}" opacity="${isActive ? 1 : 0.78}"/>
          ${limitY !== null ? `<line x1="${(cx - barW / 2 - 4).toFixed(1)}" y1="${limitY.toFixed(1)}" x2="${(cx + barW / 2 + 4).toFixed(1)}" y2="${limitY.toFixed(1)}" stroke="#15251C" stroke-width="1.8" stroke-dasharray="3 2"/>` : ''}
          ${r.total > 0 ? `<text x="${cx.toFixed(1)}" y="${Math.max(12, barY - 5).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="${isOver ? '#C23333' : '#15251C'}">${escapeHTML(formatTL(r.total, true))}</text>` : ''}
          <text x="${cx.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10.5" font-weight="${isActive ? 800 : 600}" fill="${isActive ? '#15251C' : '#7D8B82'}">${r.label}</text>
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Son 6 ay harcama karşılaştırması">
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#E7EBE6" stroke-width="1"/>
        ${barsHTML}
      </svg>
      <div class="card-hint" style="text-align:center;margin-top:4px">Kesikli çizgi: Aylık sınır · Geçmek için herhangi bir aya tıklayın</div>
    `;

    container.querySelectorAll('.month-bar-group').forEach((g) => {
      g.addEventListener('click', () => {
        activeMonth = g.dataset.month;
        syncQuickDateInput();
        renderAll();
      });
    });
  }

  // =========================================================
  // SEKME 3: YÖNLENDİRME VE SINIR AYARLARI
  // =========================================================
  function renderAllocationTab() {
    const cfg = getMonthConfig(activeMonth);
    const limit = getEffectiveLimit(cfg);
    const autoLimit = (cfg.income * cfg.allocation.spending) / 100;

    const incomeInput = document.getElementById('alloc-income-input');
    if (document.activeElement !== incomeInput) {
      incomeInput.value = cfg.income > 0 ? String(cfg.income).replace('.', ',') : '';
    }

    renderAllocationWidget(
      document.getElementById('detail-alloc-bar'),
      document.getElementById('detail-alloc-sliders'),
      cfg
    );

    const isManual = cfg.limitMode === 'manual';
    document.getElementById('limit-mode-badge').textContent = isManual ? 'Elle Belirlendi' : 'Otomatik';
    document.getElementById('mode-auto-btn').classList.toggle('active', !isManual);
    document.getElementById('mode-manual-btn').classList.toggle('active', isManual);

    const autoBox = document.getElementById('auto-limit-info');
    const manualForm = document.getElementById('manual-limit-form');
    const manualInput = document.getElementById('manual-limit-input');

    autoBox.hidden = isManual;
    manualForm.hidden = !isManual;

    if (!isManual) {
      autoBox.innerHTML = cfg.income > 0
        ? `Aylık gelirinizin (<strong>${formatTL(cfg.income)}</strong>) <strong>%${cfg.allocation.spending}</strong>'i harcama sınırınız olarak hesaplanıyor: <strong>${formatTL(autoLimit)}</strong>.`
        : `Otomatik hesaplama için yukarıdan aylık kazancınızı girin veya "Elle Belirle" seçeneğiyle doğrudan sınır tutarı yazın.`;
    } else if (document.activeElement !== manualInput) {
      manualInput.value = cfg.manualLimit > 0 ? String(cfg.manualLimit).replace('.', ',') : '';
    }

    const { year, month } = parseMonthKey(activeMonth);
    const days = getDaysInMonth(year, month);
    const dailyBox = document.getElementById('alloc-daily-budget-box');
    dailyBox.innerHTML = `
      <span>Sınırı aşmamak için günlük ortalama bütçe:</span>
      <strong>${limit > 0 ? formatTL(limit / days) : '₺0,00'}</strong>
    `;
  }

  // =========================================================
  // SEKME 4: HARCAMALAR & KATEGORİ YÖNETİMİ
  // =========================================================
  function renderExpensesTab() {
    const cfg = getMonthConfig(activeMonth);
    const limit = getEffectiveLimit(cfg);
    const { list, statusMap } = getMonthExpensesWithStatus(activeMonth, limit);

    // Filtre çipleri
    const chipsWrap = document.getElementById('expense-filter-chips');
    const chips = [
      `<button type="button" class="filter-chip ${expenseFilterCategory === 'all' ? 'active' : ''}" data-cat="all">Tümü</button>`,
      ...state.categories.map((c) => `
        <button type="button" class="filter-chip ${expenseFilterCategory === c.id ? 'active' : ''}" data-cat="${escapeHTML(c.id)}">
          ${escapeHTML(c.icon)} ${escapeHTML(c.name)}
        </button>
      `)
    ];
    chipsWrap.innerHTML = chips.join('');
    chipsWrap.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        expenseFilterCategory = btn.dataset.cat;
        renderExpensesTab();
      });
    });

    // Filtrele & Sırala
    const q = expenseSearchQuery.trim().toLocaleLowerCase('tr');
    let filtered = list.filter((exp) => {
      if (expenseFilterCategory !== 'all' && exp.categoryId !== expenseFilterCategory) return false;
      if (q) {
        const cat = getCategoryById(exp.categoryId);
        const hay = `${exp.note || ''} ${cat.name}`.toLocaleLowerCase('tr');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (expenseSort === 'date-asc') return a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0);
      if (expenseSort === 'amount-desc') return b.amount - a.amount;
      if (expenseSort === 'amount-asc') return a.amount - b.amount;
      return b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0);
    });

    document.getElementById('expenses-count-badge').textContent = `${filtered.length} kayıt`;

    const listEl = document.getElementById('all-expenses-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <strong>Gösterilecek harcama yok</strong>
          Bu ay için harcama ekleyin veya filtreyi temizleyin.
        </div>`;
    } else {
      listEl.innerHTML = filtered
        .map((exp) => renderExpenseItemHTML(exp, statusMap.get(exp.id)?.status || 'neutral', true))
        .join('');

      listEl.querySelectorAll('.edit-exp-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openEditExpenseModal(btn.dataset.id);
        });
      });
      listEl.querySelectorAll('.expense-item').forEach((row) => {
        row.style.cursor = 'pointer';
        row.addEventListener('click', () => openEditExpenseModal(row.dataset.id));
      });
    }

    renderCategoriesManager();
  }

  function renderCategoriesManager() {
    const listEl = document.getElementById('categories-manage-list');
    listEl.innerHTML = state.categories.map((cat) => {
      const bg = hexToRgba(cat.color, 0.16);
      const canDelete = state.categories.length > 1;
      return `
        <div class="cat-manage-row">
          <div class="cat-manage-left">
            <span class="cat-color-badge" style="background:${bg}">${escapeHTML(cat.icon)}</span>
            <span>${escapeHTML(cat.name)}</span>
          </div>
          <div class="cat-manage-actions">
            <button type="button" class="icon-action-btn cat-edit-btn" data-id="${escapeHTML(cat.id)}" title="Düzenle" aria-label="Kategoriyi düzenle">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
            </button>
            ${canDelete ? `
              <button type="button" class="icon-action-btn danger cat-del-btn" data-id="${escapeHTML(cat.id)}" title="Sil" aria-label="Kategoriyi sil">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.cat-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => startEditCategory(btn.dataset.id));
    });
    listEl.querySelectorAll('.cat-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => deleteCategory(btn.dataset.id));
    });

    renderColorSwatches();
  }

  function renderColorSwatches() {
    const wrap = document.getElementById('cat-color-swatches');
    wrap.innerHTML = CATEGORY_SWATCHES.map((hex) => `
      <button
        type="button"
        class="swatch-btn ${selectedCatColor === hex ? 'selected' : ''}"
        style="background:${hex}"
        data-color="${hex}"
        aria-label="Renk ${hex}"
      ></button>
    `).join('');

    wrap.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCatColor = btn.dataset.color;
        renderColorSwatches();
      });
    });
  }

  function startEditCategory(catId) {
    const cat = state.categories.find((c) => c.id === catId);
    if (!cat) return;
    document.getElementById('cat-edit-id').value = cat.id;
    document.getElementById('cat-name-input').value = cat.name;
    document.getElementById('cat-icon-select').value = cat.icon;
    selectedCatColor = cat.color;
    document.getElementById('cat-form-heading').textContent = 'Kategoriyi Düzenle';
    document.getElementById('cat-submit-btn').textContent = 'Güncelle';
    document.getElementById('cat-cancel-edit').hidden = false;
    renderColorSwatches();
    document.getElementById('cat-name-input').focus();
  }

  function resetCategoryForm() {
    document.getElementById('cat-edit-id').value = '';
    document.getElementById('cat-name-input').value = '';
    document.getElementById('cat-form-heading').textContent = 'Yeni Kategori Ekle';
    document.getElementById('cat-submit-btn').textContent = '+ Kategori Ekle';
    document.getElementById('cat-cancel-edit').hidden = true;
  }

  function deleteCategory(catId) {
    if (state.categories.length <= 1) return;
    const cat = state.categories.find((c) => c.id === catId);
    if (!cat) return;
    const fallback = state.categories.find((c) => c.id !== catId);
    state.expenses.forEach((e) => {
      if (e.categoryId === catId) e.categoryId = fallback.id;
    });
    state.categories = state.categories.filter((c) => c.id !== catId);
    if (expenseFilterCategory === catId) expenseFilterCategory = 'all';
    if (document.getElementById('cat-edit-id').value === catId) resetCategoryForm();
    saveState();
    renderAll();
    showToast(`"${cat.name}" kategorisi silindi.`);
  }

  // ----- Modallar -----
  function openEditExpenseModal(id) {
    const exp = state.expenses.find((e) => e.id === id);
    if (!exp) return;
    renderCategorySelects();
    document.getElementById('edit-expense-id').value = exp.id;
    document.getElementById('edit-expense-amount').value = String(exp.amount).replace('.', ',');
    document.getElementById('edit-expense-category').value = exp.categoryId;
    document.getElementById('edit-expense-note').value = exp.note || '';
    document.getElementById('edit-expense-date').value = exp.date;
    document.getElementById('edit-expense-modal').hidden = false;
  }

  function renderMonthPickerModal() {
    document.getElementById('picker-year-label').textContent = String(pickerYear);
    const grid = document.getElementById('picker-month-grid');

    const monthsWithData = new Set();
    state.expenses.forEach((e) => {
      if (e.date) monthsWithData.add(e.date.slice(0, 7));
    });
    Object.keys(state.months).forEach((k) => {
      const m = state.months[k];
      if (m && (m.income > 0 || m.manualLimit > 0)) monthsWithData.add(k);
    });

    grid.innerHTML = MONTHS_TR.map((name, idx) => {
      const key = toMonthKey(pickerYear, idx + 1);
      const isActive = key === activeMonth;
      const hasData = monthsWithData.has(key);
      return `
        <button type="button" class="month-cell ${isActive ? 'active' : ''}" data-month-key="${key}">
          ${name}
          ${hasData ? '<span class="data-dot" title="Kayıtlı veri var"></span>' : ''}
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.month-cell').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMonth = btn.dataset.monthKey;
        document.getElementById('month-picker-modal').hidden = true;
        syncQuickDateInput();
        renderAll();
      });
    });
  }

  // ----- Ana Çizim -----
  function renderAll() {
    renderHeader();
    renderCategorySelects();
    renderHeroCard();
    renderTrendChart(document.getElementById('summary-trend-chart'), activeMonth, { idPrefix: 'sm' });
    renderSummaryCategoryPills();
    renderSummaryAllocation();
    renderSummaryRecentExpenses();

    if (activeTab === 'charts') renderChartsTab();
    if (activeTab === 'allocation') renderAllocationTab();
    if (activeTab === 'expenses') renderExpensesTab();
  }

  // ----- Olay Dinleyicileri -----
  function bindEvents() {
    // Alt menü & yönlendirme butonları
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.addEventListener('click', (e) => {
      const goBtn = e.target.closest('[data-go-tab]');
      if (goBtn) switchTab(goBtn.dataset.goTab);

      const closeModalBtn = e.target.closest('[data-close-modal]');
      if (closeModalBtn) {
        document.getElementById(closeModalBtn.dataset.closeModal).hidden = true;
      }
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });

    const brandHome = document.getElementById('brand-home');
    brandHome.addEventListener('click', () => switchTab('summary'));
    brandHome.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchTab('summary');
      }
    });
    document.getElementById('hero-set-limit-btn').addEventListener('click', () => switchTab('allocation'));

    // Ay değiştirme
    document.getElementById('prev-month-btn').addEventListener('click', () => {
      activeMonth = shiftMonthKey(activeMonth, -1);
      syncQuickDateInput();
      renderAll();
    });
    document.getElementById('next-month-btn').addEventListener('click', () => {
      activeMonth = shiftMonthKey(activeMonth, 1);
      syncQuickDateInput();
      renderAll();
    });

    document.getElementById('open-month-picker').addEventListener('click', () => {
      pickerYear = parseMonthKey(activeMonth).year;
      renderMonthPickerModal();
      document.getElementById('month-picker-modal').hidden = false;
    });

    document.getElementById('picker-prev-year').addEventListener('click', () => {
      pickerYear -= 1;
      renderMonthPickerModal();
    });
    document.getElementById('picker-next-year').addEventListener('click', () => {
      pickerYear += 1;
      renderMonthPickerModal();
    });
    document.getElementById('picker-go-today').addEventListener('click', () => {
      activeMonth = getCurrentMonthKey();
      document.getElementById('month-picker-modal').hidden = true;
      syncQuickDateInput();
      renderAll();
    });

    // Hızlı Harcama Ekleme
    document.getElementById('quick-expense-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const amountEl = document.getElementById('expense-amount');
      const catEl = document.getElementById('expense-category');
      const noteEl = document.getElementById('expense-note');
      const dateEl = document.getElementById('expense-date');

      const amount = parseAmount(amountEl.value);
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast('Lütfen geçerli bir tutar girin.');
        amountEl.focus();
        return;
      }

      const expDate = dateEl.value || getTodayISO();
      const expMonth = expDate.slice(0, 7);

      state.expenses.push({
        id: generateId('exp'),
        amount,
        categoryId: catEl.value || state.categories[0].id,
        note: noteEl.value.trim(),
        date: expDate,
        createdAt: Date.now()
      });
      saveState();

      amountEl.value = '';
      noteEl.value = '';
      activeMonth = expMonth;

      const cfg = getMonthConfig(activeMonth);
      const limit = getEffectiveLimit(cfg);
      const newTotal = getMonthExpenses(activeMonth).reduce((s, item) => s + item.amount, 0);

      renderAll();
      if (limit > 0 && newTotal > limit) {
        showToast(`Harcama eklendi — Aylık sınır ${formatTL(newTotal - limit)} aşıldı!`);
      } else {
        showToast('Harcama eklendi.');
      }
    });

    // Özet Ekranında Hızlı Gelir Girişi
    const quickIncomeForm = document.getElementById('quick-income-form');
    const quickIncomeInput = document.getElementById('quick-income-input');

    document.getElementById('toggle-quick-income').addEventListener('click', () => {
      const cfg = getMonthConfig(activeMonth);
      quickIncomeForm.hidden = !quickIncomeForm.hidden;
      if (!quickIncomeForm.hidden) {
        quickIncomeInput.value = cfg.income > 0 ? String(cfg.income).replace('.', ',') : '';
        quickIncomeInput.focus();
      }
    });

    document.getElementById('cancel-quick-income').addEventListener('click', () => {
      quickIncomeForm.hidden = true;
    });

    quickIncomeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = parseAmount(quickIncomeInput.value);
      if (!Number.isFinite(val) || val < 0) {
        showToast('Geçerli bir gelir tutarı girin.');
        return;
      }
      updateMonthConfig(activeMonth, (cur) => ({ ...cur, income: val }));
      quickIncomeForm.hidden = true;
      renderAll();
      showToast('Aylık gelir güncellendi.');
    });

    // Yönlendirme Sekmesi: Gelir Kaydetme
    document.getElementById('alloc-income-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = parseAmount(document.getElementById('alloc-income-input').value);
      if (!Number.isFinite(val) || val < 0) {
        showToast('Geçerli bir gelir tutarı girin.');
        return;
      }
      updateMonthConfig(activeMonth, (cur) => ({ ...cur, income: val }));
      renderAll();
      showToast('Aylık kazanç kaydedildi.');
    });

    // Hazır Dağılım Şablonları
    document.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [savings, bills, spending, free] = btn.dataset.preset.split(',').map(Number);
        updateMonthConfig(activeMonth, (cur) => ({
          ...cur,
          allocation: { savings, bills, spending, free }
        }));
        renderAll();
        showToast('Dağılım oranları güncellendi.');
      });
    });

    // Sınır Modu Geçişi (Otomatik / Elle)
    document.querySelectorAll('[data-limit-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.limitMode;
        updateMonthConfig(activeMonth, (cur) => {
          const next = { ...cur, limitMode: mode };
          if (mode === 'manual' && !cur.manualLimit && cur.income > 0) {
            next.manualLimit = Math.round((cur.income * cur.allocation.spending) / 100);
          }
          return next;
        });
        renderAll();
      });
    });

    document.getElementById('manual-limit-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = parseAmount(document.getElementById('manual-limit-input').value);
      if (!Number.isFinite(val) || val < 0) {
        showToast('Geçerli bir sınır tutarı girin.');
        return;
      }
      updateMonthConfig(activeMonth, (cur) => ({
        ...cur,
        limitMode: 'manual',
        manualLimit: val
      }));
      renderAll();
      showToast('Özel aylık sınır uygulandı.');
    });

    // Harcama Arama & Sıralama
    document.getElementById('expense-search').addEventListener('input', (e) => {
      expenseSearchQuery = e.target.value;
      renderExpensesTab();
    });
    document.getElementById('expense-sort').addEventListener('change', (e) => {
      expenseSort = e.target.value;
      renderExpensesTab();
    });

    // Harcama Düzenleme & Silme Modalı
    document.getElementById('edit-expense-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('edit-expense-id').value;
      const amount = parseAmount(document.getElementById('edit-expense-amount').value);
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast('Geçerli bir tutar girin.');
        return;
      }
      const exp = state.expenses.find((x) => x.id === id);
      if (!exp) return;

      exp.amount = amount;
      exp.categoryId = document.getElementById('edit-expense-category').value;
      exp.note = document.getElementById('edit-expense-note').value.trim();
      exp.date = document.getElementById('edit-expense-date').value || exp.date;

      saveState();
      document.getElementById('edit-expense-modal').hidden = true;
      renderAll();
      showToast('Harcama güncellendi.');
    });

    document.getElementById('edit-expense-delete').addEventListener('click', () => {
      const id = document.getElementById('edit-expense-id').value;
      state.expenses = state.expenses.filter((x) => x.id !== id);
      saveState();
      document.getElementById('edit-expense-modal').hidden = true;
      renderAll();
      showToast('Harcama silindi.');
    });

    // Kategori Ekleme / Güncelleme
    document.getElementById('add-category-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = document.getElementById('cat-edit-id').value;
      const name = document.getElementById('cat-name-input').value.trim();
      const icon = document.getElementById('cat-icon-select').value;
      if (!name) {
        showToast('Kategori adı boş olamaz.');
        return;
      }

      if (editId) {
        const cat = state.categories.find((c) => c.id === editId);
        if (cat) {
          cat.name = name;
          cat.icon = icon;
          cat.color = selectedCatColor;
        }
        showToast('Kategori güncellendi.');
      } else {
        state.categories.push({
          id: generateId('cat'),
          name,
          icon,
          color: selectedCatColor
        });
        showToast(`"${name}" kategorisi eklendi.`);
      }

      saveState();
      resetCategoryForm();
      renderAll();
    });

    document.getElementById('cat-cancel-edit').addEventListener('click', resetCategoryForm);
  }

  // ----- Service Worker Kaydı (Yalnızca http/https üzerinden) -----
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ----- Başlat -----
  syncQuickDateInput();
  bindEvents();
  renderAll();
  registerServiceWorker();
})();
