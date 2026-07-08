/**
 * 双色球号码预测系统
 * 优化版本：模块化、性能优化、可访问性增强
 */

// ========================
// 常量定义
// ========================
const RED_BALL_COUNT = 33;
const BLUE_BALL_COUNT = 16;
const SELECT_RED_COUNT = 6;
const HISTORY_MAX = 100;

// ========================
// 安全的 Storage 操作
// ========================
const SafeStorage = {
  get(key, defaultValue = null) {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : defaultValue;
    } catch (e) {
      console.warn('Storage get error:', e);
      return defaultValue;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('Storage set error:', e);
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      console.warn('Storage remove error:', e);
      return false;
    }
  }
};

// ========================
// 真实开奖数据后备（近20期）——仅在网络获取失败时使用
// 数据来源：彩吧助手 https://m.55128.cn/zt/ssq100qkjjg-100.htm
// ========================
const FALLBACK_REAL_DATA = [
  { period: '2026077', red: [1, 4, 5, 14, 18, 25], blue: 4, time: '2026-07-07 21:15' },
  { period: '2026076', red: [1, 3, 19, 20, 24, 25], blue: 7, time: '2026-07-05 21:15' },
  { period: '2026075', red: [8, 12, 18, 21, 24, 30], blue: 1, time: '2026-07-02 21:15' },
  { period: '2026074', red: [2, 23, 24, 26, 28, 32], blue: 4, time: '2026-06-30 21:15' },
  { period: '2026073', red: [9, 10, 13, 16, 19, 21], blue: 8, time: '2026-06-28 21:15' },
  { period: '2026072', red: [7, 8, 12, 15, 17, 21], blue: 1, time: '2026-06-25 21:15' },
  { period: '2026071', red: [3, 8, 19, 25, 31, 33], blue: 5, time: '2026-06-23 21:15' },
  { period: '2026070', red: [3, 6, 8, 14, 26, 27], blue: 8, time: '2026-06-21 21:15' },
  { period: '2026069', red: [12, 14, 16, 17, 18, 32], blue: 8, time: '2026-06-18 21:15' },
  { period: '2026068', red: [3, 5, 16, 18, 29, 32], blue: 4, time: '2026-06-16 21:15' },
  { period: '2026067', red: [4, 19, 27, 29, 30, 32], blue: 13, time: '2026-06-14 21:15' },
  { period: '2026066', red: [5, 11, 21, 23, 24, 29], blue: 16, time: '2026-06-11 21:15' },
  { period: '2026065', red: [7, 8, 16, 24, 30, 32], blue: 2, time: '2026-06-09 21:15' },
  { period: '2026064', red: [1, 9, 15, 18, 29, 33], blue: 15, time: '2026-06-07 21:15' },
  { period: '2026063', red: [2, 8, 25, 28, 30, 31], blue: 2, time: '2026-06-04 21:15' },
  { period: '2026062', red: [2, 4, 7, 14, 28, 29], blue: 9, time: '2026-06-02 21:15' },
  { period: '2026061', red: [1, 4, 5, 15, 23, 28], blue: 7, time: '2026-05-31 21:15' },
  { period: '2026060', red: [7, 9, 10, 16, 22, 27], blue: 11, time: '2026-05-28 21:15' },
  { period: '2026059', red: [8, 16, 26, 28, 29, 30], blue: 15, time: '2026-05-26 21:15' },
  { period: '2026058', red: [1, 4, 7, 21, 29, 30], blue: 1, time: '2026-05-24 21:15' }
];

// ========================
// 动态获取真实开奖数据
// ========================
const LotteryAPI = {
  CACHE_KEY: 'lotteryRealData',
  CACHE_DURATION: 4 * 60 * 60 * 1000, // 4小时缓存
  PROXY_URLS: [
    'https://api.allorigins.win/raw?url=',
    'https://corsproxy.io/?',
  ],
  TARGET_URL: 'https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&issueCount=20',

  /**
   * 从中彩网 API 动态获取近20期开奖数据
   * 优先级：缓存 → 直接请求 → CORS 代理 → 后备数据
   */
  async fetchRealData() {
    // 1. 检查缓存
    const cached = SafeStorage.get(this.CACHE_KEY);
    if (cached && cached.timestamp && (Date.now() - cached.timestamp < this.CACHE_DURATION)) {
      return cached.data;
    }

    // 2. 直接请求 API
    try {
      const res = await fetch(this.TARGET_URL, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const json = await res.json();
        const data = this.parseCWLData(json);
        if (data && data.length > 0) {
          this.saveCache(data);
          return data;
        }
      }
    } catch (e) {
      console.warn('Direct API fetch failed:', e.message);
    }

    // 3. 尝试 CORS 代理
    for (const proxy of this.PROXY_URLS) {
      try {
        const res = await fetch(proxy + encodeURIComponent(this.TARGET_URL), {
          signal: AbortSignal.timeout(8000)
        });
        if (res.ok) {
          const json = await res.json();
          const data = this.parseCWLData(json);
          if (data && data.length > 0) {
            this.saveCache(data);
            return data;
          }
        }
      } catch (e) {
        console.warn(`Proxy ${proxy} failed:`, e.message);
      }
    }

    // 4. 使用后备数据
    console.warn('All API fetch attempts failed, using fallback data');
    return FALLBACK_REAL_DATA;
  },

  /**
   * 解析中彩网 API 返回数据
   */
  parseCWLData(json) {
    if (!json || !json.result) return null;
    return json.result.map(item => {
      const red = item.red ? item.red.split(',').map(Number) : [];
      const blue = item.blue ? parseInt(item.blue) : 0;
      return {
        period: String(item.code || ''),
        red: red.slice(0, 6),
        blue: blue,
        time: item.date || ''
      };
    }).filter(d => d.red.length === 6 && d.blue > 0);
  },

  saveCache(data) {
    SafeStorage.set(this.CACHE_KEY, { data, timestamp: Date.now() });
  }
};

// ========================
// 状态管理
// ========================
const State = {
  predictionHistory: SafeStorage.get('predictionHistory', []),
  favorites: SafeStorage.get('favorites', []),
  realLotteryData: [],        // 真实开奖数据（动态获取）
  redBallFreq: {},
  blueBallFreq: {},
  isGenerating: false,
  realDataLoaded: SafeStorage.get('realDataLoaded', false),

  init() {
    for (let i = 1; i <= RED_BALL_COUNT; i++) this.redBallFreq[i] = 0;
    for (let i = 1; i <= BLUE_BALL_COUNT; i++) this.blueBallFreq[i] = 0;

    // 如果本地没有历史记录，加载后备数据作为初始展示
    if (this.predictionHistory.length === 0 && !this.realDataLoaded) {
      this.predictionHistory = FALLBACK_REAL_DATA.map((item, idx) => ({
        id: 1700000000000 + idx,
        red: item.red,
        blue: item.blue,
        time: item.time + ' 第' + item.period + '期'
      }));
      this.realDataLoaded = true;
      SafeStorage.set('predictionHistory', this.predictionHistory);
      SafeStorage.set('realDataLoaded', true);
    }

    this.predictionHistory.forEach(record => {
      record.red.forEach(num => this.redBallFreq[num]++);
      this.blueBallFreq[record.blue]++;
    });
  }
};

State.init();

// ========================
// 核心工具函数
// ========================

/**
 * 随机选择（性能优化版）
 */
function randomSelect(pool, count) {
  if (count <= 0) return [];
  if (count >= pool.length) return [...pool].sort((a, b) => a - b);

  const available = [...pool];
  const result = [];
  for (let i = 0; i < count; i++) {
    const index = Math.floor(Math.random() * available.length);
    result.push(available[index]);
    available[index] = available[available.length - 1];
    available.pop();
  }
  return result.sort((a, b) => a - b);
}

/**
 * 权重选择（性能优化：避免重复 reduce）
 */
function weightedSelect(pool, weights, count) {
  if (count <= 0) return [];
  if (count >= pool.length) return [...pool].sort((a, b) => a - b);

  const available = [...pool];
  const availWeights = [...weights];
  const result = [];

  for (let i = 0; i < count; i++) {
    let totalWeight = 0;
    for (let w of availWeights) totalWeight += w;

    let random = Math.random() * totalWeight;
    for (let j = 0; j < available.length; j++) {
      random -= availWeights[j];
      if (random <= 0) {
        result.push(available[j]);
        totalWeight -= availWeights[j];
        available[j] = available[available.length - 1];
        availWeights[j] = availWeights[availWeights.length - 1];
        available.pop();
        availWeights.pop();
        break;
      }
    }
  }
  return result.sort((a, b) => a - b);
}

/**
 * 获取用户设置
 */
function getSettings() {
  const excludeInput = document.getElementById('exclude-numbers').value;
  const includeInput = document.getElementById('include-numbers').value;

  const parseNums = (str) =>
    str ? str.split(',').map(n => parseInt(n.trim())).filter(n => !isNaN(n) && n >= 1 && n <= RED_BALL_COUNT) : [];

  return {
    exclude: parseNums(excludeInput),
    include: parseNums(includeInput),
    oddEvenBalance: document.getElementById('odd-even-balance').checked,
    sumRange: document.getElementById('sum-range').checked,
    noConsecutive: document.getElementById('no-consecutive').checked
  };
}

/**
 * 验证号码组合是否有效
 */
function isValidCombination(redBalls, settings) {
  if (redBalls.length < SELECT_RED_COUNT) return false;

  if (settings.sumRange) {
    const sum = redBalls.reduce((a, b) => a + b, 0);
    if (sum < 90 || sum > 120) return false;
  }

  if (settings.oddEvenBalance) {
    const oddCount = redBalls.filter(n => n % 2 === 1).length;
    if (oddCount < 2 || oddCount > 4) return false;
  }

  if (settings.noConsecutive) {
    for (let i = 0; i < redBalls.length - 1; i++) {
      if (redBalls[i + 1] - redBalls[i] === 1) return false;
    }
  }

  return true;
}

// ========================
// 生成逻辑
// ========================

function generateRedBalls(method, settings) {
  let pool = [];
  for (let i = 1; i <= RED_BALL_COUNT; i++) {
    if (!settings.exclude.includes(i)) pool.push(i);
  }

  let result = [...settings.include];
  let needed = SELECT_RED_COUNT - result.length;

  if (needed <= 0) return result.slice(0, SELECT_RED_COUNT).sort((a, b) => a - b);

  pool = pool.filter(n => !result.includes(n));

  if (pool.length < needed) {
    showError(`可用号码不足！排除了 ${settings.exclude.length} 个号码，但只剩 ${pool.length} 个可用（需要 ${needed} 个）。请减少排除号码。`);
    return [...result, ...pool].sort((a, b) => a - b);
  }

  switch (method) {
    case 'random':
      result = [...result, ...randomSelect(pool, needed)];
      break;

    case 'hot': {
      const hotWeights = pool.map(n => State.redBallFreq[n] + 1);
      result = [...result, ...weightedSelect(pool, hotWeights, needed)];
      break;
    }

    case 'cold': {
      const maxFreq = Math.max(...Object.values(State.redBallFreq));
      const coldWeights = pool.map(n => maxFreq - State.redBallFreq[n] + 1);
      result = [...result, ...weightedSelect(pool, coldWeights, needed)];
      break;
    }

    case 'balanced': {
      const zones = [[], [], []];
      pool.forEach(n => {
        if (n <= 11) zones[0].push(n);
        else if (n <= 22) zones[1].push(n);
        else zones[2].push(n);
      });

      let tempResult = [...result];
      let tempNeeded = needed;
      zones.forEach(zone => {
        if (tempNeeded > 0 && zone.length > 0) {
          const count = Math.min(Math.ceil(needed / 3), zone.length, tempNeeded);
          tempResult.push(...randomSelect(zone, count));
          tempNeeded -= count;
        }
      });
      result = tempResult;
      break;
    }

    case 'sum': {
      let sumAttempts = 0;
      do {
        result = [...settings.include, ...randomSelect(pool, needed)];
        sumAttempts++;
      } while (
        (result.reduce((a, b) => a + b, 0) < 90 || result.reduce((a, b) => a + b, 0) > 120)
        && sumAttempts < 50
      );
      break;
    }

    case 'zone': {
      const zoneResult = [...settings.include];
      let zoneNeeded = needed;
      const zones = [[], [], []];
      pool.filter(n => !zoneResult.includes(n)).forEach(n => {
        if (n <= 11) zones[0].push(n);
        else if (n <= 22) zones[1].push(n);
        else zones[2].push(n);
      });

      zones.forEach(zone => {
        if (zoneNeeded > 0 && zone.length > 0) {
          const count = Math.min(2, zone.length, zoneNeeded);
          zoneResult.push(...randomSelect(zone, count));
          zoneNeeded -= count;
        }
      });
      result = zoneResult;
      break;
    }

    case 'missing': {
      const missWeights = pool.map(n => {
        const freq = State.redBallFreq[n];
        return freq === 0 ? 10 : Math.max(1, 5 - Math.min(freq, 5));
      });
      result = [...result, ...weightedSelect(pool, missWeights, needed)];
      break;
    }

    case 'composite': {
      const compositeWeights = pool.map(n => {
        const freq = State.redBallFreq[n] || 0;
        const zone = n <= 11 ? 0 : (n <= 22 ? 1 : 2);
        const oddEven = n % 2 === 1 ? 1.1 : 1;
        const zoneBalance = [1.1, 1.0, 1.1][zone];
        return (freq + 1) * oddEven * zoneBalance;
      });
      result = [...result, ...weightedSelect(pool, compositeWeights, needed)];
      break;
    }
  }

  return result.slice(0, SELECT_RED_COUNT).sort((a, b) => a - b);
}

function generateBlueBall(method) {
  const pool = Array.from({ length: BLUE_BALL_COUNT }, (_, i) => i + 1);

  switch (method) {
    case 'hot': {
      const hotWeights = pool.map(n => State.blueBallFreq[n] + 1);
      return weightedSelect(pool, hotWeights, 1)[0];
    }
    case 'cold': {
      const maxFreq = Math.max(...Object.values(State.blueBallFreq));
      const coldWeights = pool.map(n => maxFreq - State.blueBallFreq[n] + 1);
      return weightedSelect(pool, coldWeights, 1)[0];
    }
    default:
      return randomSelect(pool, 1)[0];
  }
}

// ========================
// UI 交互
// ========================

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast ' + type;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function showError(message) {
  const errorEl = document.getElementById('error-msg');
  errorEl.textContent = message;
  errorEl.classList.add('show');
  setTimeout(() => errorEl.classList.remove('show'), 5000);
}

function hideError() {
  document.getElementById('error-msg').classList.remove('show');
}

function setGenerating(generating) {
  State.isGenerating = generating;
  const btn = document.getElementById('generate-btn');
  const btnMulti = document.getElementById('generate-multi-btn');
  if (btn) {
    btn.disabled = generating;
    btn.innerHTML = generating ? '<span class="spinner"></span>生成中...' : '生成号码';
  }
  if (btnMulti) btnMulti.disabled = generating;
}

function displayPrediction(redBalls, blueBall) {
  const container = document.getElementById('prediction-balls');
  container.innerHTML = '';

  redBalls.forEach((num, index) => {
    setTimeout(() => {
      const ball = document.createElement('div');
      ball.className = 'ball red';
      ball.setAttribute('role', 'img');
      ball.setAttribute('aria-label', `红球 ${String(num).padStart(2, '0')}`);
      ball.textContent = String(num).padStart(2, '0');
      container.appendChild(ball);
    }, index * 100);
  });

  setTimeout(() => {
    const sep = document.createElement('span');
    sep.className = 'separator';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '|';
    container.appendChild(sep);

    const ball = document.createElement('div');
    ball.className = 'ball blue';
    ball.setAttribute('role', 'img');
    ball.setAttribute('aria-label', `蓝球 ${String(blueBall).padStart(2, '0')}`);
    ball.innerHTML = `<span class="ball-label" aria-hidden="true">蓝</span>${String(blueBall).padStart(2, '0')}`;
    container.appendChild(ball);

    setGenerating(false);
  }, redBalls.length * 100 + 100);
}

function showAnalysis(redBalls, blueBall) {
  const analysisDiv = document.getElementById('analysis-result');
  const contentDiv = document.getElementById('analysis-content');

  const sum = redBalls.reduce((a, b) => a + b, 0);
  const oddCount = redBalls.filter(n => n % 2 === 1).length;
  const evenCount = SELECT_RED_COUNT - oddCount;

  const zones = [0, 0, 0];
  redBalls.forEach(n => {
    if (n <= 11) zones[0]++;
    else if (n <= 22) zones[1]++;
    else zones[2]++;
  });

  const hasConsecutive = redBalls.some((n, i) => i < 5 && redBalls[i + 1] - n === 1);

  contentDiv.innerHTML = `
    <div class="analysis-item"><span>和值</span><span style="color:var(--accent-blue);font-weight:bold">${sum}</span></div>
    <div class="analysis-item"><span>奇偶比</span><span style="color:var(--accent-blue);font-weight:bold">${oddCount}:${evenCount}</span></div>
    <div class="analysis-item"><span>三区比</span><span style="color:var(--accent-blue);font-weight:bold">${zones[0]}:${zones[1]}:${zones[2]}</span></div>
    <div class="analysis-item"><span>跨度</span><span style="color:var(--accent-blue);font-weight:bold">${redBalls[5] - redBalls[0]}</span></div>
    <div class="analysis-item"><span>连号</span><span style="color:${hasConsecutive ? 'var(--accent-red)' : 'var(--accent-green)'};font-weight:bold">${hasConsecutive ? '有' : '无'}</span></div>
    <div class="analysis-item"><span>蓝球</span><span style="color:var(--accent-blue);font-weight:bold">${String(blueBall).padStart(2, '0')}</span></div>
  `;
  analysisDiv.style.display = 'block';
}

// ========================
// 历史记录
// ========================

function saveToHistory(redBalls, blueBall) {
  const record = {
    id: Date.now(),
    red: redBalls,
    blue: blueBall,
    time: new Date().toLocaleString('zh-CN')
  };

  State.predictionHistory.unshift(record);
  if (State.predictionHistory.length > HISTORY_MAX) {
    State.predictionHistory.pop();
  }

  redBalls.forEach(n => State.redBallFreq[n]++);
  State.blueBallFreq[blueBall]++;

  SafeStorage.set('predictionHistory', State.predictionHistory);
  updateHistoryDisplay();
  updateFrequencyDisplay();
  updateTrendChart();
}

function updateHistoryDisplay() {
  const listDiv = document.getElementById('history-list');

  if (State.predictionHistory.length === 0) {
    listDiv.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:20px">暂无预测记录</p>';
    return;
  }

  listDiv.innerHTML = State.predictionHistory.map(record => {
    const isFav = State.favorites.some(f => f.id === record.id);
    return `
      <div class="history-item" data-id="${record.id}">
        <div class="history-balls">
          ${record.red.map(n => `<div class="mini-ball red">${String(n).padStart(2, '0')}</div>`).join('')}
          <span style="margin:0 5px">+</span>
          <div class="mini-ball blue">${String(record.blue).padStart(2, '0')}</div>
        </div>
        <div style="display:flex;align-items:center">
          <span class="history-time">${record.time}</span>
          <div class="history-actions">
            <button class="favorite-btn ${isFav ? 'active' : ''}" onclick="toggleFavorite(${record.id})" title="收藏" aria-label="${isFav ? '取消收藏' : '收藏'}">★</button>
            <button class="copy-btn" onclick="copyToClipboard('${record.red.join(',')}+${record.blue}')" aria-label="复制号码">复制</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function updateFrequencyDisplay() {
  const redFreqDiv = document.getElementById('red-freq');
  const blueFreqDiv = document.getElementById('blue-freq');

  const maxRedFreq = Math.max(...Object.values(State.redBallFreq), 1);
  const maxBlueFreq = Math.max(...Object.values(State.blueBallFreq), 1);

  const renderBars = (freqMap, maxFreq, barClass) =>
    Object.entries(freqMap).map(([num, freq]) => `
      <div class="freq-row">
        <span class="freq-num">${String(num).padStart(2, '0')}</span>
        <div class="freq-bar-container">
          <div class="freq-bar ${barClass}" style="width:${(freq / maxFreq) * 100}%"></div>
        </div>
        <span class="freq-count">${freq}</span>
      </div>
    `).join('');

  if (redFreqDiv) redFreqDiv.innerHTML = renderBars(State.redBallFreq, maxRedFreq, 'red-bar');
  if (blueFreqDiv) blueFreqDiv.innerHTML = renderBars(State.blueBallFreq, maxBlueFreq, 'blue-bar');
}

// ========================
// 走势图（基于真实开奖数据，与用户预测分离）
// ========================

function updateTrendChart() {
  const chartContainer = document.getElementById('trend-chart-container');
  const container = document.getElementById('trend-chart');

  if (!container || !chartContainer) return;
  if (!State.realLotteryData || State.realLotteryData.length < 2) {
    chartContainer.style.display = 'none';
    return;
  }

  chartContainer.style.display = 'block';
  renderTrendChart(State.realLotteryData, container);
}

function renderTrendChart(data) {
  const svg = document.getElementById('trend-chart');
  if (!svg || !data || data.length < 2) return;

  const isMobile = window.innerWidth <= 768;
  const recent = data.slice(0, 20).reverse();
  const sums = recent.map(r => r.red.reduce((a, b) => a + b, 0));
  const maxSum = Math.max(...sums, 130);
  const minSum = Math.min(...sums, 60);
  const range = maxSum - minSum || 1;

  // 手机端更紧凑
  const pointWidth = isMobile ? 28 : 40;
  const height = isMobile ? 180 : 220;
  const width = Math.max(isMobile ? 320 : 600, recent.length * pointWidth);
  const padding = { top: 25, right: 15, bottom: 35, left: 35 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const getX = i => padding.left + (i / (recent.length - 1)) * chartW;
  const getY = sum => padding.top + chartH - ((sum - minSum) / range) * chartH;

  // 构建折线路径和面积路径
  const points = recent.map((_, i) => [getX(i), getY(sums[i])]);
  const linePath = points.map((p, i) => (i === 0 ? 'M' : 'L') + p.join(',')).join(' ');
  const areaPath = `${linePath} L${getX(recent.length - 1)},${padding.top + chartH} L${getX(0)},${padding.top + chartH} Z`;

  // 网格线
  const gridCount = 5;
  let gridLines = '';
  for (let i = 0; i <= gridCount; i++) {
    const y = padding.top + (chartH / gridCount) * i;
    const val = Math.round(maxSum - (range / gridCount) * i);
    gridLines += `
      <line class="grid-line" x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" />
      <text class="axis-text-y" x="${padding.left - 6}" y="${y + 4}">${val}</text>
    `;
  }

  // 数据点和标签
  let dataPoints = '';
  let xLabels = '';
  recent.forEach((record, i) => {
    const x = getX(i);
    const y = getY(sums[i]);
    const label = record.period || '';
    const date = record.time ? record.time.split(' ')[0].slice(5) : '';

    const touchEvents = isMobile
      ? `ontouchstart="showChartTooltip(evt, '${label}', '${date}', ${sums[i]})"`
      : `onmouseenter="showChartTooltip(evt, '${label}', '${date}', ${sums[i]})" onmouseleave="hideChartTooltip()"`;
    dataPoints += `
      <circle class="data-point" cx="${x}" cy="${y}" r="${isMobile ? 3 : 4}"
        data-period="${label}" data-sum="${sums[i]}" data-date="${record.time || ''}"
        ${touchEvents} />
      <text class="data-label" x="${x}" y="${y - 10}">${sums[i]}</text>
    `;

    // 手机端每隔2个显示，桌面端每隔1个显示
    const labelStep = isMobile ? 3 : 2;
    if (i % labelStep === 0 || recent.length <= 8) {
      xLabels += `<text class="axis-text" x="${x}" y="${height - 8}">${label.slice(-3)}</text>`;
    }
  });

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent-blue)" stop-opacity="0.3"/>
        <stop offset="100%" stop-color="var(--accent-blue)" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${gridLines}
    <path class="trend-area" d="${areaPath}" fill="url(#areaGrad)" />
    <path class="trend-line" d="${linePath}" />
    ${dataPoints}
    ${xLabels}
    <!-- hover tooltip group -->
    <g id="chart-tooltip" style="opacity:0;transition:opacity 0.2s" pointer-events="none">
      <rect class="hover-bg" id="chart-tooltip-bg" x="0" y="0" width="140" height="50" rx="4" />
      <text class="hover-tooltip" id="chart-tooltip-text" x="0" y="0">
        <tspan id="chart-tooltip-line1" x="0" dy="0"></tspan>
        <tspan id="chart-tooltip-line2" x="0" dy="16"></tspan>
        <tspan id="chart-tooltip-line3" x="0" dy="16"></tspan>
      </text>
    </g>
  `;
}

let tooltipHideTimer = null;

function showChartTooltip(evt, period, date, sum) {
  const tooltip = document.getElementById('chart-tooltip');
  const line1 = document.getElementById('chart-tooltip-line1');
  const line2 = document.getElementById('chart-tooltip-line2');
  const line3 = document.getElementById('chart-tooltip-line3');
  if (!tooltip) return;

  // 清除之前的定时器
  if (tooltipHideTimer) {
    clearTimeout(tooltipHideTimer);
    tooltipHideTimer = null;
  }

  line1.textContent = `第 ${period} 期`;
  line2.textContent = `开奖日期: ${date || '未知'}`;
  line3.textContent = `和值: ${sum}`;

  const rect = evt.target.getBoundingClientRect();
  const svgRect = document.getElementById('trend-chart').getBoundingClientRect();
  const x = rect.left - svgRect.left + 12;
  const y = rect.top - svgRect.top - 55;

  tooltip.setAttribute('transform', `translate(${x}, ${y})`);
  tooltip.style.opacity = '1';

  // 手机端 3 秒后自动隐藏
  if (window.innerWidth <= 768) {
    tooltipHideTimer = setTimeout(hideChartTooltip, 3000);
  }
}

function hideChartTooltip() {
  const tooltip = document.getElementById('chart-tooltip');
  if (tooltip) tooltip.style.opacity = '0';
}

/**
 * 加载真实开奖数据并更新走势图
 */
async function loadRealLotteryData() {
  const chartContainer = document.getElementById('trend-chart-container');
  const chartTitle = chartContainer ? chartContainer.querySelector('.chart-title') : null;
  if (chartTitle) chartTitle.textContent = '真实开奖走势图（近20期）加载中...';

  const data = await LotteryAPI.fetchRealData();

  if (data && data.length > 0) {
    State.realLotteryData = data;
    if (chartTitle) chartTitle.textContent = `真实开奖走势图（近${data.length}期，数据来源：中彩网）`;
    renderTrendChart(data);
  } else {
    if (chartTitle) chartTitle.textContent = '走势图数据加载失败';
  }
}

// ========================
// 收藏功能
// ========================

function toggleFavorite(recordId) {
  const index = State.favorites.findIndex(f => f.id === recordId);
  if (index >= 0) {
    State.favorites.splice(index, 1);
    showToast('已取消收藏');
  } else {
    const record = State.predictionHistory.find(r => r.id === recordId);
    if (record) {
      State.favorites.push(record);
      showToast('已收藏');
    }
  }
  SafeStorage.set('favorites', State.favorites);
  updateHistoryDisplay();
  updateFavoritesDisplay();
}

function updateFavoritesDisplay() {
  const container = document.getElementById('favorites-list');
  if (!container) return;

  if (State.favorites.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:15px">暂无收藏</p>';
    return;
  }

  container.innerHTML = State.favorites.map(record => `
    <div class="history-item">
      <div class="history-balls">
        ${record.red.map(n => `<div class="mini-ball red">${String(n).padStart(2, '0')}</div>`).join('')}
        <span style="margin:0 5px">+</span>
        <div class="mini-ball blue">${String(record.blue).padStart(2, '0')}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <span class="history-time">${record.time}</span>
        <button class="favorite-btn active" onclick="toggleFavorite(${record.id})" title="取消收藏">★</button>
      </div>
    </div>
  `).join('');
}

// ========================
// 导出功能
// ========================

function exportToCSV() {
  if (State.predictionHistory.length === 0) {
    showToast('没有历史记录可导出', 'error');
    return;
  }

  const headers = ['时间', '红球1', '红球2', '红球3', '红球4', '红球5', '红球6', '蓝球'];
  const rows = State.predictionHistory.map(r => [
    r.time,
    ...r.red,
    r.blue
  ]);

  const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
  downloadFile(csv, '双色球历史记录.csv', 'text/csv');
  showToast('CSV 导出成功');
}

function exportToJSON() {
  if (State.predictionHistory.length === 0) {
    showToast('没有历史记录可导出', 'error');
    return;
  }

  const data = {
    exportTime: new Date().toISOString(),
    total: State.predictionHistory.length,
    records: State.predictionHistory
  };

  downloadFile(JSON.stringify(data, null, 2), '双色球历史记录.json', 'application/json');
  showToast('JSON 导出成功');
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ========================
// 剪贴板
// ========================

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('已复制到剪贴板');
  }).catch(() => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    showToast('已复制到剪贴板');
  });
}

// ========================
// 主题切换
// ========================

function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'light' ? 'dark' : 'light';
  html.setAttribute('data-theme', next);
  SafeStorage.set('theme', next);
  document.getElementById('theme-toggle').textContent = next === 'light' ? '暗色模式' : '亮色模式';
}

function loadTheme() {
  const saved = SafeStorage.get('theme', 'dark');
  document.documentElement.setAttribute('data-theme', saved);
  document.getElementById('theme-toggle').textContent = saved === 'light' ? '暗色模式' : '亮色模式';
}

// ========================
// 模态框
// ========================

function showModal(title, body, onConfirm) {
  const overlay = document.getElementById('modal-overlay');
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = body;

  const confirmBtn = document.getElementById('modal-confirm');
  confirmBtn.onclick = () => {
    hideModal();
    if (onConfirm) onConfirm();
  };

  overlay.classList.add('show');
}

function hideModal() {
  document.getElementById('modal-overlay').classList.remove('show');
}

// ========================
// 标签页
// ========================

function switchTab(event, tabId) {
  document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

  event.target.classList.add('active');
  document.getElementById(tabId).classList.add('active');
}

// ========================
// 主要操作
// ========================

function generatePrediction() {
  if (State.isGenerating) return;
  hideError();
  setGenerating(true);

  const method = document.getElementById('prediction-method').value;
  const settings = getSettings();

  let redBalls, blueBall;
  let attempts = 0;
  const maxAttempts = 100;

  do {
    attempts++;
    redBalls = generateRedBalls(method, settings);
  } while (!isValidCombination(redBalls, settings) && attempts < maxAttempts);

  blueBall = generateBlueBall(method);

  displayPrediction(redBalls, blueBall);
  saveToHistory(redBalls, blueBall);
  showAnalysis(redBalls, blueBall);

  document.getElementById('multi-prediction').style.display = 'none';
}

function generateMultiple() {
  if (State.isGenerating) return;
  hideError();
  setGenerating(true);

  const method = document.getElementById('prediction-method').value;
  const settings = getSettings();
  const noteCount = parseInt(document.getElementById('note-count').value) || 5;

  if (noteCount < 1 || noteCount > 20) {
    const errEl = document.getElementById('note-count-error');
    errEl.textContent = '最多 20 注';
    errEl.style.display = 'inline';
    errEl.classList.add('show');
    document.getElementById('note-count').focus();
    setGenerating(false);
    return;
  }

  // 清除输入框旁的错误提示
  const errEl = document.getElementById('note-count-error');
  if (errEl) {
    errEl.style.display = 'none';
    errEl.classList.remove('show');
  }

  const results = [];

  for (let i = 0; i < noteCount; i++) {
    let attempts = 0;
    let redBalls;

    do {
      attempts++;
      redBalls = generateRedBalls(method, settings);
    } while (!isValidCombination(redBalls, settings) && attempts < 100);

    const blueBall = generateBlueBall(method);
    results.push({ red: redBalls, blue: blueBall });

    redBalls.forEach(n => State.redBallFreq[n]++);
    State.blueBallFreq[blueBall]++;
  }

  displayPrediction(results[0].red, results[0].blue);
  saveToHistory(results[0].red, results[0].blue);
  showAnalysis(results[0].red, results[0].blue);

  const multiDiv = document.getElementById('multi-results');
  multiDiv.innerHTML = results.map((r, i) => `
    <div class="multi-result">
      <div class="multi-result-header">
        <span class="multi-index">第 ${i + 1} 注</span>
        <button class="copy-btn" onclick="copyToClipboard('${r.red.join(',')}+${r.blue}')">复制</button>
      </div>
      <div class="history-balls">
        ${r.red.map(n => `<div class="mini-ball red">${String(n).padStart(2, '0')}</div>`).join('')}
        <span style="margin:0 5px">+</span>
        <div class="mini-ball blue">${String(r.blue).padStart(2, '0')}</div>
      </div>
    </div>
  `).join('');

  document.getElementById('multi-prediction').style.display = 'block';
  updateFrequencyDisplay();
}

function clearHistory() {
  showModal(
    '确认清空',
    '确定要清空所有历史记录吗？此操作不可恢复。',
    () => {
      State.predictionHistory = [];
      for (let i = 1; i <= RED_BALL_COUNT; i++) State.redBallFreq[i] = 0;
      for (let i = 1; i <= BLUE_BALL_COUNT; i++) State.blueBallFreq[i] = 0;
      SafeStorage.remove('predictionHistory');
      SafeStorage.remove('realDataLoaded');
      State.realDataLoaded = false;
      updateHistoryDisplay();
      updateFrequencyDisplay();
      showToast('历史记录已清空');
    }
  );
}

// ========================
// 初始化
// ========================

document.addEventListener('DOMContentLoaded', () => {
  loadTheme();
  updateHistoryDisplay();
  updateFrequencyDisplay();
  updateFavoritesDisplay();

  // 动态加载真实开奖数据并渲染走势图（与用户预测历史分离）
  loadRealLotteryData();

  // 模态框取消按钮
  document.getElementById('modal-cancel').addEventListener('click', hideModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideModal();
  });

  // 键盘快捷键
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideModal();
    if (e.ctrlKey && e.key === 'Enter' && !State.isGenerating) {
      generatePrediction();
    }
  });
});
