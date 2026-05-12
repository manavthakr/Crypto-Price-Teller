/* =============================================
   StockOS — Stock Market Dashboard
   app.js — Data engine, chart, UI logic
   ============================================= */

// ============================================================
//  DATA — Static stock definitions & seed prices
// ============================================================

const STOCKS = {
  AAPL:  { name: 'Apple Inc.',        base: 182.52, cap: '$2.84T', pe: '28.4x', sector: 'Technology',     exchange: 'NASDAQ' },
  TSLA:  { name: 'Tesla Inc.',        base: 248.42, cap: '$791B',  pe: '72.1x', sector: 'Consumer Disc.', exchange: 'NASDAQ' },
  MSFT:  { name: 'Microsoft Corp.',   base: 412.18, cap: '$3.06T', pe: '35.2x', sector: 'Technology',     exchange: 'NASDAQ' },
  NVDA:  { name: 'NVIDIA Corp.',      base: 875.39, cap: '$2.16T', pe: '65.8x', sector: 'Semiconductors', exchange: 'NASDAQ' },
  AMZN:  { name: 'Amazon.com Inc.',   base: 185.60, cap: '$1.97T', pe: '43.2x', sector: 'Consumer Disc.', exchange: 'NASDAQ' },
  GOOGL: { name: 'Alphabet Inc.',     base: 175.44, cap: '$2.18T', pe: '25.6x', sector: 'Technology',     exchange: 'NASDAQ' },
  JPM:   { name: 'JPMorgan Chase',    base: 198.22, cap: '$574B',  pe: '11.8x', sector: 'Financials',     exchange: 'NYSE'   },
  META:  { name: 'Meta Platforms',    base: 521.68, cap: '$1.32T', pe: '27.4x', sector: 'Technology',     exchange: 'NASDAQ' },
};

const MARQUEE_TICKERS = ['BTC', 'AAPL', 'TSLA', 'GOLD', 'SPY', 'NVDA', 'ETH', 'MSFT'];

const MARQUEE_PRICES = {
  BTC: 68420, AAPL: 182.52, TSLA: 248.42, GOLD: 2318.5,
  SPY: 519.8,  NVDA: 875.39, ETH:  3214.6, MSFT: 412.18,
};

const MARQUEE_CHGS = {
  BTC: 2.14, AAPL: 1.24, TSLA: -0.88, GOLD: 0.42,
  SPY: 0.71, NVDA: 3.22, ETH:  1.85,  MSFT: 0.56,
};

const MARKETSTACK_API_KEY = 'be483621e43332e748144e0358f0bafe';
const MARKETSTACK_BASE_URL = 'https://api.marketstack.com/v1';
const MARKETSTACK_SYMBOLS = ['AAPL', 'TSLA', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'JPM', 'META'];

const NEWS_API_KEY = 'ad2a5fe5e172464fa0d80ac4e6b483d0'; 
const NEWS_API_BASE_URL = 'https://newsapi.org/v2';

const SECTORS = [
  { n: 'Technology',  v:  1.84 },
  { n: 'Healthcare',  v: -0.42 },
  { n: 'Financials',  v:  0.91 },
  { n: 'Energy',      v: -1.23 },
  { n: 'Cons. Disc.', v:  2.12 },
  { n: 'Materials',   v: -0.18 },
  { n: 'Utilities',   v:  0.35 },
  { n: 'Real Estate', v: -0.78 },
];

const ALL_SYMBOLS = [
  { sym: 'AAPL',  name: 'Apple Inc.',            price: 182.52,  chg:  1.24 },
  { sym: 'MSFT',  name: 'Microsoft Corp.',       price: 412.18,  chg:  0.56 },
  { sym: 'GOOGL', name: 'Alphabet Inc.',         price: 175.44,  chg: -0.32 },
  { sym: 'AMZN',  name: 'Amazon.com Inc.',       price: 185.60,  chg:  1.88 },
  { sym: 'NVDA',  name: 'NVIDIA Corp.',          price: 875.39,  chg:  3.22 },
  { sym: 'TSLA',  name: 'Tesla Inc.',            price: 248.42,  chg: -0.88 },
  { sym: 'META',  name: 'Meta Platforms',        price: 521.68,  chg:  2.14 },
  { sym: 'BTC',   name: 'Bitcoin / USD',         price: 68420,   chg:  2.14 },
  { sym: 'ETH',   name: 'Ethereum / USD',        price: 3214.6,  chg:  1.85 },
  { sym: 'SPY',   name: 'SPDR S&P 500 ETF',      price: 519.8,   chg:  0.71 },
  { sym: 'QQQ',   name: 'Invesco NASDAQ ETF',    price: 442.3,   chg:  1.10 },
  { sym: 'JPM',   name: 'JPMorgan Chase',        price: 198.22,  chg:  0.44 },
  { sym: 'GS',    name: 'Goldman Sachs',         price: 468.80,  chg: -0.28 },
  { sym: 'GOLD',  name: 'Gold Spot / USD',       price: 2318.5,  chg:  0.42 },
];

// ============================================================
//  STATE
// ============================================================

let prices       = { ...MARQUEE_PRICES };
let chgs         = { ...MARQUEE_CHGS };
let volumes      = {};
let currentSymbol = 'AAPL';
let currentRange = '1W';
let chartData    = [];
let marketstackRetryUntil = 0;
const MARKETSTACK_REFRESH_MS = 5 * 60 * 1000; // 5 minutes

// News state
let newsArticles = [];
let currentNewsFilter = 'all';
let newsLoading = false;

// ============================================================
//  FORMATTERS
// ============================================================

const FMT = {
  currency: (v) =>
    '$' + new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(v),

  pct: (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + '%',

  large: (v) => {
    if (v >= 1e12) return (v / 1e12).toFixed(2) + 'T';
    if (v >= 1e9)  return (v / 1e9).toFixed(1)  + 'B';
    if (v >= 1e6)  return (v / 1e6).toFixed(1)  + 'M';
    return v.toLocaleString();
  },
};

// ============================================================
//  UTILITY HELPERS
// ============================================================

function jitter(base, pct = 0.005) {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

async function fetchMarketstackPrices(symbols) {
  if (!MARKETSTACK_API_KEY || MARKETSTACK_API_KEY.trim() === '' || MARKETSTACK_API_KEY.includes('REPLACE_WITH_YOUR_API_KEY')) {
    console.warn('Marketstack API key not set. Skipping live price fetch.');
    return;
  }

  if (Date.now() < marketstackRetryUntil) {
    console.warn('Skipping Marketstack fetch until retry timeout expires.');
    return;
  }

  const params = new URLSearchParams({
    access_key: MARKETSTACK_API_KEY,
    symbols: symbols.join(','),
    limit: '1',
    sort: 'desc',
  });

  const url = `${MARKETSTACK_BASE_URL}/eod?${params}`;
  const res = await fetch(url);

  if (!res.ok) {
    if (res.status === 429) {
      const retryHeader = res.headers.get('Retry-After');
      const retrySeconds = retryHeader ? parseInt(retryHeader, 10) : 300;
      marketstackRetryUntil = Date.now() + retrySeconds * 1000;
      console.warn(`Marketstack rate limit exceeded. Retrying after ${retrySeconds} seconds.`);
      refreshDateLine();
      return;
    }
    throw new Error(`Marketstack request failed with status ${res.status}`);
  }

  const json = await res.json();
  if (json.error) {
    throw new Error(`Marketstack API error: ${json.error.message || json.error}`);
  }

  if (!Array.isArray(json.data)) {
    throw new Error('Unexpected Marketstack response format');
  }

  json.data.forEach((item) => {
    if (!item || !item.symbol) return;
    const sym = item.symbol;

    if (item.close != null) {
      prices[sym] = item.close;
    }

    if (item.open != null && item.close != null) {
      chgs[sym] = ((item.close - item.open) / item.open) * 100;
    }

    if (item.volume != null) {
      volumes[sym] = item.volume;
    }
  });
}

async function loadMarketstackData() {
  try {
    await fetchMarketstackPrices(MARKETSTACK_SYMBOLS);
    buildMarquee();
    await updateChart();
    updateStats();
    buildWatchlist();
  } catch (err) {
    console.warn('Unable to load Marketstack data:', err);
  }
}

// ============================================================
//  CHART DATA GENERATOR
// ============================================================

/**
 * Fetch real historical chart data from Marketstack API
 */
async function fetchChartData(symbol, range) {
  if (!MARKETSTACK_API_KEY || MARKETSTACK_API_KEY.trim() === '' || MARKETSTACK_API_KEY.includes('be483621e43332e748144e0358f0bafe')) {
    console.warn('Marketstack API key not set. Using simulated data.');
    return generateSimulatedChartData(range, prices[symbol] || 100);
  }

  if (Date.now() < marketstackRetryUntil) {
    console.warn('Marketstack rate limited. Using simulated data.');
    return generateSimulatedChartData(range, prices[symbol] || 100);
  }

  try {
    const now = new Date();
    let endpoint, params;

    if (range === '1D') {
      // Use intraday data for 1D chart
      endpoint = 'intraday';
      const start = new Date(now);
      start.setHours(9, 30, 0, 0); // Market open
      params = {
        access_key: MARKETSTACK_API_KEY,
        symbols: symbol,
        interval: '5min',
        date_from: start.toISOString().split('T')[0],
        date_to: now.toISOString().split('T')[0],
        limit: 78,
        sort: 'ASC'
      };
    } else {
      // Use EOD data for longer periods
      endpoint = 'eod';
      const start = new Date(now);
      const days = range === '1W' ? 35 : range === '1M' ? 30 : 365;
      start.setDate(start.getDate() - days);

      params = {
        access_key: MARKETSTACK_API_KEY,
        symbols: symbol,
        date_from: start.toISOString().split('T')[0],
        date_to: now.toISOString().split('T')[0],
        sort: 'ASC'
      };
    }

    const url = `${MARKETSTACK_BASE_URL}/${endpoint}?${new URLSearchParams(params)}`;
    const res = await fetch(url);

    if (!res.ok) {
      if (res.status === 429) {
        marketstackRetryUntil = Date.now() + 300000; // 5 minutes
        console.warn('Chart data rate limited. Using simulated data.');
        refreshDateLine();
        return generateSimulatedChartData(range, prices[symbol] || 100);
      }
      throw new Error(`Marketstack chart request failed with status ${res.status}`);
    }

    const json = await res.json();
    if (json.error) {
      throw new Error(`Marketstack API error: ${json.error.message || json.error}`);
    }

    if (!Array.isArray(json.data) || json.data.length === 0) {
      console.warn('No chart data available. Using simulated data.');
      return generateSimulatedChartData(range, prices[symbol] || 100);
    }

    // Transform Marketstack data to chart format
    return json.data.map((item, index) => {
      const date = new Date(item.date);
      let label;

      if (range === '1D') {
        label = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } else {
        label = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
      }

      return {
        time: label,
        price: parseFloat(item.close || item.last || 0)
      };
    });

  } catch (err) {
    console.warn('Failed to fetch chart data:', err);
    return generateSimulatedChartData(range, prices[symbol] || 100);
  }
}

/**
 * Generate simulated OHLC-style time series for a given range (fallback)
 */
function generateSimulatedChartData(range, base) {
  const now = Date.now();
  const CONFIG = {
    '1D': { n: 78,  interval: 300_000,     volatility: 0.008 },
    '1W': { n: 35,  interval: 14_400_000,  volatility: 0.02  },
    '1M': { n: 30,  interval: 86_400_000,  volatility: 0.04  },
    '1Y': { n: 52,  interval: 604_800_000, volatility: 0.12  },
  };

  const { n, interval, volatility } = CONFIG[range];
  let p = base * (1 + (Math.random() - 0.5) * (volatility * 2));
  const data = [];

  for (let i = n; i >= 0; i--) {
    const t = new Date(now - i * interval);
    p = clamp(
      p * (1 + (Math.random() - 0.5) * volatility),
      base * 0.5,
      base * 1.8
    );

    const label =
      range === '1D'
        ? t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : t.toLocaleDateString([], { month: 'short', day: 'numeric' });

    data.push({ time: label, price: parseFloat(p.toFixed(2)) });
  }

  return data;
}

// ============================================================
//  SPARKLINE GENERATOR (watchlist mini-charts)
// ============================================================

function generateSparkline(sym, up) {
  const bars  = [];
  const trend = up ? 0.55 : 0.35;

  for (let i = 0; i < 10; i++) {
    const isUp = Math.random() < trend;
    const h    = 6 + Math.random() * 18;
    bars.push(
      `<div class="spark-bar ${isUp ? 'up' : 'dn'}" style="height:${h}px"></div>`
    );
  }

  return `<div class="sparkline">${bars.join('')}</div>`;
}

// ============================================================
//  MARQUEE TICKER
// ============================================================

function buildMarquee() {
  const items = MARQUEE_TICKERS.map((sym) => {
    const p   = prices[sym] || 100;
    const c   = chgs[sym]   || 0;
    const up  = c >= 0;
    const pStr =
      sym === 'BTC' || sym === 'ETH'
        ? FMT.currency(p)
        : p >= 100
        ? FMT.currency(p)
        : '$' + p.toFixed(2);

    return `
      <div class="ticker-item">
        <span class="t-sym" style="color:${up ? 'var(--green)' : 'var(--red)'}">${sym}</span>
        <span class="t-price">${pStr}</span>
        <span class="t-chg ${up ? 'up' : 'dn'}">
          ${up ? '▲' : '▼'}${Math.abs(c).toFixed(2)}%
        </span>
      </div>`;
  }).join('');

  // Duplicate items so the CSS marquee loops seamlessly
  document.getElementById('marqueeTrack').innerHTML = items + items;
}

/** Slightly randomise price on each polling tick */
function updateMarqueePrice(sym) {
  const change   = (Math.random() - 0.48) * 0.003;
  prices[sym]   *= (1 + change);
  chgs[sym]     += change * 100;
}

// ============================================================
//  SVG AREA CHART
// ============================================================

function buildChart(data, isUp) {
  const container = document.getElementById('mainChart');
  container.innerHTML = '';

  const width = container.offsetWidth || 700;
  const h     = 260;
  const pad   = { t: 20, r: 20, b: 36, l: 60 };
  const iw    = width - pad.l - pad.r;
  const ih    = h     - pad.t - pad.b;

  const vals  = data.map((d) => d.price);
  const mn    = Math.min(...vals) * 0.997;
  const mx    = Math.max(...vals) * 1.003;

  const xs = (i) => (i / (data.length - 1)) * iw;
  const ys = (v)  => ih - ((v - mn) / (mx - mn)) * ih;

  const col  = isUp ? '#10b981' : '#f43f5e';

  // SVG path strings
  const pathD = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(d.price).toFixed(1)}`)
    .join(' ');
  const fillD = pathD + ` L${iw},${ih} L0,${ih} Z`;

  // X-axis labels (skip to avoid crowding)
  const skipEvery = Math.max(1, Math.floor(data.length / 7));
  const xLabels   = data
    .filter((_, i) => i % skipEvery === 0 || i === data.length - 1)
    .map((d) => {
      const i = data.indexOf(d);
      return `<text x="${xs(i)}" y="${ih + 24}" text-anchor="middle" fill="#475569" font-size="10">${d.time}</text>`;
    })
    .join('');

  // Y-axis grid lines + labels
  const yTicks  = 5;
  const yLabels = Array.from({ length: yTicks + 1 }, (_, i) => {
    const v = mn + (mx - mn) * (i / yTicks);
    const y = ys(v);
    return `
      <line x1="0" y1="${y.toFixed(1)}" x2="${iw}" y2="${y.toFixed(1)}" stroke="#1e2d4a" stroke-width="1"/>
      <text x="-8" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#475569" font-size="10">$${v.toFixed(0)}</text>`;
  }).join('');

  container.innerHTML = `
    <svg width="100%" height="${h}" viewBox="0 0 ${width} ${h}" style="overflow:visible">
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stop-color="${col}" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="${col}" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <g transform="translate(${pad.l},${pad.t})">
        ${yLabels}
        <path d="${fillD}" fill="url(#areaGrad)"/>
        <path d="${pathD}" fill="none" stroke="${col}" stroke-width="2"
              stroke-linejoin="round" stroke-linecap="round"/>
        <circle
          cx="${xs(data.length - 1)}"
          cy="${ys(data[data.length - 1].price)}"
          r="4" fill="${col}" stroke="var(--bg2)" stroke-width="2"/>
        ${xLabels}
      </g>
    </svg>`;
}

async function updateChart() {
  const sym   = currentSymbol;
  chartData   = await fetchChartData(sym, currentRange);

  if (chartData.length === 0) {
    console.warn('No chart data available');
    return;
  }

  const first = chartData[0].price;
  const last  = chartData[chartData.length - 1].price;
  const isUp  = last >= first;

  buildChart(chartData, isUp);

  const chg   = ((last - first) / first * 100).toFixed(2);
  const badge = document.getElementById('chartChg');

  document.getElementById('chartSym').textContent = sym;
  document.getElementById('chartSymDesc').textContent = `${STOCKS[sym]?.name || sym} · ${STOCKS[sym]?.exchange || 'NASDAQ'}`;
  document.getElementById('chartPrice').textContent = FMT.currency(last);
  badge.textContent  = (isUp ? '+' : '') + chg + '%';
  badge.className    = 'chart-chg-badge ' + (isUp ? 'up' : 'dn');
  document.getElementById('chartH').textContent = FMT.currency(Math.max(...chartData.map((d) => d.price)));
  document.getElementById('chartL').textContent = FMT.currency(Math.min(...chartData.map((d) => d.price)));
  document.getElementById('chartVol').textContent = volumes[sym] != null ? FMT.large(volumes[sym]) : FMT.large((20 + Math.random() * 50) * 1e6);
}

async function selectSymbol(sym) {
  if (!sym) return;
  currentSymbol = sym;
  await updateChart();
  updateStats();
  loadNewsForSymbol(sym); // Load news for selected symbol
  closeSearchModal();
}

function updateStats() {
  const p  = prices[currentSymbol] || STOCKS[currentSymbol]?.base || 182.52;
  const el = document.getElementById('s-price');
  el.textContent = FMT.currency(p);
  const volEl = document.getElementById('s-vol');
  volEl.textContent = volumes[currentSymbol] != null ? FMT.large(volumes[currentSymbol]) : FMT.large((20 + Math.random() * 50) * 1e6);

  // Flash animation on update
  el.classList.add('flashing');
  setTimeout(() => el.classList.remove('flashing'), 600);
}

// ============================================================
//  QUICK STATS
// ============================================================

// ============================================================
//  WATCHLIST TABLE
// ============================================================

function buildWatchlist() {
  const rows = Object.keys(STOCKS).map((sym) => {
    const st  = STOCKS[sym];
    const p   = prices[sym] || jitter(st.base);
    const c   = chgs[sym] != null ? chgs[sym].toFixed(2) : (Math.random() * 6 - 2.5).toFixed(2);
    const up  = parseFloat(c) >= 0;
    const vol = FMT.large((5 + Math.random() * 60) * 1e6);

    return `
      <tr data-sym="${sym}">
        <td>
          <div class="wl-sym">${sym}</div>
          <div class="wl-name">${st.name}</div>
        </td>
        <td class="wl-price">${FMT.currency(p)}</td>
        <td><span class="wl-chg ${up ? 'up' : 'dn'}">${up ? '+' : ''}${c}%</span></td>
        <td>${generateSparkline(sym, up)}</td>
        <td style="font-size:12px;color:var(--muted);font-family:'DM Mono',monospace">${vol}</td>
        <td style="font-size:12px;color:var(--muted);font-family:'DM Mono',monospace">${st.cap}</td>
      </tr>`;
  }).join('');

  document.getElementById('watchlistBody').innerHTML = rows;
}

// ============================================================
//  SECTOR HEATMAP
// ============================================================

function buildHeatmap() {
  const cells = SECTORS.map((s) => {
    const up        = s.v >= 0;
    const intensity = Math.min(Math.abs(s.v) / 3, 1);
    const bg        = up
      ? `rgba(16,185,129,${0.1 + intensity * 0.5})`
      : `rgba(244,63,94,${0.1 + intensity * 0.5})`;
    const border    = up ? 'rgba(16,185,129,0.3)' : 'rgba(244,63,94,0.3)';
    const col       = up ? '#10b981' : '#f43f5e';

    return `
      <div class="heat-cell" style="background:${bg};border:1px solid ${border}">
        <div class="heat-label" style="color:${col}">${s.n}</div>
        <div class="heat-val"   style="color:${col}">${s.v >= 0 ? '+' : ''}${s.v.toFixed(2)}%</div>
      </div>`;
  }).join('');

  document.getElementById('heatmap').innerHTML = cells;
}

// ============================================================
//  CMD+K SEARCH MODAL
// ============================================================

function openSearchModal() {
  document.getElementById('searchModal').classList.add('open');
  document.getElementById('searchInput').focus();
  renderSearchResults('');
}

function closeSearchModal() {
  document.getElementById('searchModal').classList.remove('open');
  document.getElementById('searchInput').value = '';
}

function renderSearchResults(query) {
  const q        = query.toUpperCase();
  const filtered = q
    ? ALL_SYMBOLS.filter(
        (s) => s.sym.includes(q) || s.name.toUpperCase().includes(q)
      )
    : ALL_SYMBOLS;

  const html = filtered
    .map((s) => {
      const up = s.chg >= 0;
      return `
        <div class="search-result-item" data-sym="${s.sym}">
          <div>
            <div class="sr-sym">${s.sym}</div>
            <div class="sr-name">${s.name}</div>
          </div>
          <div class="sr-price">
            <div class="sr-p">${s.price >= 1000 ? FMT.currency(s.price) : '$' + s.price.toFixed(2)}</div>
            <div class="sr-chg ${up ? 'up' : 'dn'}">${up ? '+' : ''}${s.chg.toFixed(2)}%</div>
          </div>
        </div>`;
    })
    .join('');

  const results = document.getElementById('searchResults');
  results.innerHTML =
    html || '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">No results found</div>';

  results.querySelectorAll('.search-result-item').forEach((item) => {
    item.addEventListener('click', async () => {
      const sym = item.dataset.sym;
      if (sym) await selectSymbol(sym);
    });
  });
}

// ============================================================
//  DATE LINE HELPER
// ============================================================

function refreshDateLine() {
  const now = new Date();
  let text =
    now.toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    }) +
    ' · Last updated ' +
    now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (Date.now() < marketstackRetryUntil) {
    const remainingMs = marketstackRetryUntil - Date.now();
    const remainingMin = Math.ceil(remainingMs / 60000);
    text += ` · API rate limited (${remainingMin} min remaining)`;
  }

  document.getElementById('dateLine').textContent = text;
}

// ============================================================
//  LIVE POLLING TICK  (runs every N ms)
// ============================================================

function liveUpdate() {
  // Update all marquee prices
  MARQUEE_TICKERS.forEach(updateMarqueePrice);
  buildMarquee();

  // Nudge the live chart endpoint
  if (chartData.length > 0) {
    const last  = chartData[chartData.length - 1];
    last.price  = parseFloat((last.price * (1 + (Math.random() - 0.49) * 0.002)).toFixed(2));
    const first = chartData[0].price;
    const isUp  = last.price >= first;

    buildChart(chartData, isUp);

    const chg   = ((last.price - first) / first * 100).toFixed(2);
    const badge = document.getElementById('chartChg');
    document.getElementById('chartPrice').textContent = FMT.currency(last.price);
    badge.textContent = (isUp ? '+' : '') + chg + '%';
    badge.className   = 'chart-chg-badge ' + (isUp ? 'up' : 'dn');
  }

  updateStats();
  refreshDateLine();
}

// ============================================================
//  EVENT LISTENERS
// ============================================================

// Search pill click
document.getElementById('openSearch').onclick = openSearchModal;

// Close modal on backdrop click
document.getElementById('searchModal').onclick = (e) => {
  if (e.target === e.currentTarget) closeSearchModal();
};

// Live search filter
document.getElementById('searchInput').oninput = (e) => {
  renderSearchResults(e.target.value);
};

// Keyboard shortcuts: CMD+K to open, ESC to close
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    openSearchModal();
  }
  if (e.key === 'Escape') closeSearchModal();
});

document.getElementById('watchlistBody').onclick = async (e) => {
  const row = e.target.closest('tr[data-sym]');
  if (!row) return;
  await selectSymbol(row.dataset.sym);
};

// Time range tab clicks
document.getElementById('timeTabs').onclick = async (e) => {
  const tab = e.target.closest('.time-tab');
  if (!tab) return;
  document.querySelectorAll('.time-tab').forEach((t) => t.classList.remove('active'));
  tab.classList.add('active');
  currentRange = tab.dataset.r;
  await updateChart();
};

// News filter clicks
document.getElementById('newsFilters').onclick = (e) => {
  const filter = e.target.closest('.filter-btn');
  if (!filter) return;
  document.querySelectorAll('.filter-btn').forEach((btn) => btn.classList.remove('active'));
  filter.classList.add('active');
  currentNewsFilter = filter.dataset.filter;
  updateNewsFilters();
};

// Sidebar nav active state
document.querySelectorAll('.nav-item').forEach((item) => {
  item.onclick = () => {
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
    item.classList.add('active');
  };
});

// Redraw chart on window resize
window.addEventListener('resize', () => {
  if (chartData.length) {
    buildChart(
      chartData,
      chartData[chartData.length - 1].price >= chartData[0].price
    );
  }
});

// Expose search opener for inline onclick attributes in HTML
window.openSearchModal = openSearchModal;

// ============================================================
//  NEWS INTEGRATION
// ============================================================

/**
 * Fetch news articles from NewsAPI
 */
async function fetchNewsData(symbol) {
  if (!NEWS_API_KEY || NEWS_API_KEY.trim() === '' || NEWS_API_KEY.includes('YOUR_NEWSAPI_KEY')) {
    console.warn('NewsAPI key not set. Skipping news fetch.');
    return [];
  }

  if (newsLoading) return; // Prevent concurrent requests
  newsLoading = true;

  try {
    const query = symbol ? `${symbol} stock` : 'stock market';
    const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(query)}&sortBy=publishedAt&language=en&apiKey=${NEWS_API_KEY}`;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`NewsAPI request failed with status ${res.status}`);
    }

    const json = await res.json();
    if (json.status !== 'ok') {
      throw new Error(`NewsAPI error: ${json.message || 'Unknown error'}`);
    }

    return json.articles || [];
  } catch (err) {
    console.warn('Failed to fetch news:', err);
    return [];
  } finally {
    newsLoading = false;
  }
}

/**
 * Analyze sentiment of news article (simple keyword-based)
 */
function analyzeSentiment(title, description) {
  const text = (title + ' ' + (description || '')).toLowerCase();
  const positive = ['gain', 'rise', 'up', 'bull', 'buy', 'profit', 'growth', 'surge', 'rally', 'beat', 'strong', 'positive'];
  const negative = ['fall', 'drop', 'down', 'bear', 'sell', 'loss', 'decline', 'crash', 'plunge', 'miss', 'weak', 'negative'];

  let score = 0;
  positive.forEach(word => { if (text.includes(word)) score += 1; });
  negative.forEach(word => { if (text.includes(word)) score -= 1; });

  if (score > 0) return 'positive';
  if (score < 0) return 'negative';
  return 'neutral';
}

/**
 * Render news articles in the news panel
 */
function renderNews(articles) {
  const container = document.getElementById('newsList');
  if (!container) return;

  if (articles.length === 0) {
    container.innerHTML = '<div class="news-empty">No news articles found</div>';
    return;
  }

  const html = articles.map(article => {
    const sentiment = analyzeSentiment(article.title, article.description);
    const date = new Date(article.publishedAt).toLocaleDateString();
    const time = new Date(article.publishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    return `
      <div class="news-item" onclick="window.open('${article.url}', '_blank')">
        <div class="news-header">
          <h4 class="news-title">${article.title}</h4>
          <span class="news-sentiment ${sentiment}">${sentiment}</span>
        </div>
        <p class="news-description">${article.description || 'No description available'}</p>
        <div class="news-meta">
          <span class="news-source">${article.source.name}</span>
          <span class="news-date">${date} ${time}</span>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = html;

  // Update news count badge
  const badge = document.getElementById('newsCount');
  if (badge) {
    badge.textContent = articles.length;
  }
}

/**
 * Update news filters and re-render
 */
function updateNewsFilters() {
  const filtered = newsArticles.filter(article => {
    const sentiment = analyzeSentiment(article.title, article.description);
    if (currentNewsFilter === 'all') return true;
    return sentiment === currentNewsFilter;
  });

  renderNews(filtered);
}

/**
 * Load news for current symbol
 */
async function loadNewsForSymbol(symbol) {
  const articles = await fetchNewsData(symbol);
  newsArticles = articles.slice(0, 20); // Limit to 20 articles
  updateNewsFilters();
}

// ============================================================
//  INIT — Run everything on page load
// ============================================================

async function init() {
  refreshDateLine();
  buildMarquee();
  await updateChart();
  updateStats();
  buildWatchlist();
  buildHeatmap();
  loadMarketstackData();
  loadNewsForSymbol(currentSymbol); // Load initial news
  setInterval(loadMarketstackData, MARKETSTACK_REFRESH_MS);
}

init();

// Polling interval:
//   5_000  ms = 5  seconds  (good for demo/dev)
//   60_000 ms = 60 seconds  (use for production)
setInterval(liveUpdate, 5_000);
