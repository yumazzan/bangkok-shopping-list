const STORE_META = {
  all:      { label:'전체', icon:'▦', bg:'rgba(255,255,255,0.9)', fg:'#161616' },
  watsons:  { label:'왓슨스', icon:'💊', bg:'#fde3ec', fg:'#c22a70' },
  bigc:     { label:'빅씨마트', icon:'🛒', bg:'#dcf5e3', fg:'#1f8a4c' },
  cvs:      { label:'편의점', icon:'🏪', bg:'#dbe9fe', fg:'#2f5fd6' },
  market:   { label:'시장·기념품샵', icon:'🎁', bg:'#ffe7c7', fg:'#b8620b' },
  dept:     { label:'백화점', icon:'🏬', bg:'#ece1fb', fg:'#7440d6' },
};

const CUSTOM_STORE_PALETTE = [
  { bg:'#e0f2fe', fg:'#0369a1' },
  { bg:'#fef9c3', fg:'#854d0e' },
  { bg:'#fee2e2', fg:'#b91c1c' },
  { bg:'#dcfce7', fg:'#15803d' },
  { bg:'#f3e8ff', fg:'#7e22ce' },
  { bg:'#ffe4e6', fg:'#be123c' },
];

const KEYWORD_META = [
  { re:/마트|편의점/, icon:'🏪', bg:'#dbe9fe', fg:'#2f5fd6' },
  { re:/드럭|약국|잡화|화장품|뷰티/, icon:'💊', bg:'#fde3ec', fg:'#c22a70' },
  { re:/기념|선물/, icon:'🎁', bg:'#ffe7c7', fg:'#b8620b' },
  { re:/과일|시장|야시장|푸드/, icon:'🍉', bg:'#dcf5e3', fg:'#1f8a4c' },
  { re:/백화점|쇼핑몰|몰/, icon:'🏬', bg:'#ece1fb', fg:'#7440d6' },
];

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function metaFor(key) {
  if (STORE_META[key]) return {
    ...STORE_META[key],
    label: customStoreLabels[key] || STORE_META[key].label,
    icon: customStoreIcons[key] || STORE_META[key].icon,
  };
  const kw = KEYWORD_META.find(m => m.re.test(key));
  const c = kw || CUSTOM_STORE_PALETTE[hashStr(key) % CUSTOM_STORE_PALETTE.length];
  return { label: customStoreLabels[key] || key, icon: customStoreIcons[key] || (kw ? kw.icon : '🏷️'), bg: c.bg, fg: c.fg };
}

function allStoreKeys() {
  const known = Object.keys(STORE_META).filter(k => k !== 'all');
  const custom = [...new Set(items.map(it => it.store).filter(Boolean))].filter(k => !known.includes(k));
  return [...known, ...custom];
}

const params = new URLSearchParams(window.location.search);
const username = (window.BKK_USER || params.get('user') || '').trim();
const sharedItemId = (params.get('item') || '').trim();
if (!username) {
  window.location.href = 'index.html';
}
if(username==='시니')window.location.replace('https://picknote-market.vercel.app/notes/1'+(sharedItemId?'?item='+encodeURIComponent(sharedItemId):''));
let items = [];
let currentTab = 'all';
let editMode = false;
let cloneSourceItems = [];
const UI_PREFS_KEY = `bkk-shopping-ui:${username}`;
let siteTitle = '🛍️ 방콕 쇼핑리스트';
let displayName = username;
let customStoreIcons = {};
let customStoreLabels = {};
let uiSettingsItemId = null;
let uiPrefsSaveQueue = Promise.resolve();
let sharedItemOpened = false;
let purchasedItemIds = new Set();
let unpurchasedOnly = false;
const ITEMS_CACHE_NAME = 'bangkok-shopping-items-summary-v2';

try {
  const prefs = JSON.parse(localStorage.getItem(UI_PREFS_KEY) || '{}');
  if (typeof prefs.title === 'string' && prefs.title.trim()) siteTitle = prefs.title.trim();
  if (typeof prefs.displayName === 'string' && prefs.displayName.trim()) displayName = prefs.displayName.trim();
  if (prefs.icons && typeof prefs.icons === 'object') customStoreIcons = prefs.icons;
  if (prefs.labels && typeof prefs.labels === 'object') customStoreLabels = prefs.labels;
  if (Array.isArray(prefs.purchased)) purchasedItemIds = new Set(prefs.purchased);
} catch (_) {}

function saveUiPrefs() {
  const prefs = {
    title: siteTitle,
    displayName,
    icons: customStoreIcons,
    labels: customStoreLabels,
    purchased: [...purchasedItemIds],
  };
  localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  uiPrefsSaveQueue = uiPrefsSaveQueue
    .then(() => persistUiPrefs(prefs))
    .then(() => true)
    .catch(() => {
      showToast('설정 저장에 실패했어. 다시 시도해줘.');
      return false;
    });
  return uiPrefsSaveQueue;
}

async function persistUiPrefs(prefs) {
  const body = {
    store: '__settings__', name: '__ui_settings__', price: '',
    note: JSON.stringify(prefs), img: '', images: [], want_rating: 0,
  };
  const res = await fetch(
    uiSettingsItemId
      ? apiUrl(`/api/users/${encodeURIComponent(username)}/items/${uiSettingsItemId}`)
      : apiUrl(`/api/users/${encodeURIComponent(username)}/items`),
    {
      method: uiSettingsItemId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) throw new Error('settings save failed');
  const saved = await res.json();
  uiSettingsItemId = saved.id;
}

const SINI_RECOMMENDED_ITEMS = [
  { store: 'cvs', name: "G'nite 카모마일 검미 (수면 보조)", price: '약 40바트 (1포 4개입)', note: '블랙커런트·카모마일 맛, 기존 포도맛과 다른 라인' },
  { store: 'cvs', name: '텝타이 허브 치약 (농축 스피어민트)', price: '약 30~40바트 (추정, 70g)', note: '허브 향이 강한 태국 국민 치약' },
  { store: 'watsons', name: '비오레 UV 바디 톤업 세럼 (Lilac Luster SPF50+)', price: '325~329바트 (130ml)', note: '자외선 차단 + 톤업, 산뜻한 세럼 타입' },
  { store: 'bigc', name: 'BROM 카카오닙 다크초콜릿 (무설탕)', price: '약 89~120바트 (추정, 35g)', note: '몽크프룻으로 단맛, 위스키 안주로 인기' },
  { store: 'watsons', name: '버노바 젤 플러스 (알로에+센텔라)', price: '약 90~130바트 (추정, 70g)', note: '화상·자극 진정 쿨링젤, 피부 흡수력이 좋다는 후기' },
  { store: 'watsons', name: '바세린 헬시브라이트 선크림 세럼 (SPF50+ Extra Cooling)', price: '169바트 (300ml, 세일가)', note: '얼굴엔 밀린다는 후기, 바디용으로 추천' },
  { store: 'cvs', name: 'bio Sachmart 슈퍼 트리트먼트 크림 (블루 파우치)', price: '약 10~15바트 (1포 기준, 추정)', note: '파란색 파우치의 기적이라 불리는 헤어트리트먼트' },
  { store: 'bigc', name: 'Blue Elephant 그린 커리 페이스트', price: '59바트 (70g, 사진 확인)', note: '미쉐린 레스토랑 비밀 레시피로 소개된 화상형 액상 베이스. 프리미엄 마트·백화점 식품관' },
  { store: 'bigc', name: 'Kewpie 트러플 마요네즈', price: '약 65바트 (90g, 검색가)', note: '트러플 풍미의 튜브형 마요네즈. 빅씨 등 대형마트 가격은 시점별 변동 가능' },
  { store: 'bigc', name: 'Kewpie 스리라차 마요네즈', price: '약 50바트 (140g, 검색가)', note: '스리라차의 매콤함과 마요네즈의 고소함을 섞은 소스' },
  { store: 'bigc', name: 'Doi Kham 오렌지 마멀레이드 튜브', price: '85바트 (약 220g, 사진 매대가)', note: '깨질 걱정이 적은 튜브형 잼이라 귀국 선물로 적합' },
  { store: 'bigc', name: '바나나 타마린드 크리스피', price: '55바트 (90g, 사진 매대가)', note: '바삭한 바나나 사이에 새콤달콤한 타마린드를 넣은 태국 간식' },
  { store: 'bigc', name: 'Lobo 태국 커리 페이스트', price: '17~19바트 (1팩, 사진 확인)', note: '그린·마싸만·파낭 등 종류가 다양한 가볍고 부피 작은 페이스트' },
  { store: 'bigc', name: 'Roi Thai 커리 소스', price: '약 40바트 (1팩, 사진 확인)', note: '그린·마싸만·파낭 커리. 붓고 끓이는 액상형이라 조리가 간편' },
  { store: 'cvs', name: 'Muek Groob 마라맛 곤약 오징어 스낵', price: '25바트 (50g, 사진 매대가)', note: '오징어 모양 곤약 스낵. 쫄깃하고 매콤한 마라맛' },
  { store: 'bigc', name: 'Nok Thai 5Star4A 농축 허브 치약', price: '약 189바트 (100g, 검색가)', note: '잇몸·치석 케어용 농축 허브 치약. 완두콩 크기만 사용' },
  { store: 'market', name: 'Quincy Ginseng Soap 인삼 비누', price: '약 60~100바트 (추정)', note: '인삼 성분을 내세운 태국 비누. 매장·구성에 따라 가격 차이가 큼' },
  { store: 'cvs', name: '바삭한 팽이버섯 과자 오리지널', price: '약 20바트 (사진 매대가)', note: '팽이버섯을 통째로 바삭하게 튀긴 오리지널 맛 스낵' },
  { store: 'watsons', name: 'SASI All-Day Fixed 컴팩트 파우더', price: '약 59바트 (세일 매대가)', note: '휴대하기 좋은 컴팩트 파우더. 정상가·세일가는 매장별 변동 가능' },
];

// lightbox state
let lbItem = null;        // the item being viewed/edited (a live items[] entry, or a draft for a new item)
let lbIsNew = false;
let lbEditing = false;
let lbSlide = 0;
let lbWorkingImg = null;      // staged cover image while editing
let lbWorkingImages = null;   // staged extra-photo array while editing

function apiUrl(path) {
  return window.API_BASE.replace(/\/$/, '') + path;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._h);
  showToast._h = setTimeout(() => t.classList.remove('show'), 2200);
}

function starsText(n) {
  const filled = Math.max(0, Math.min(3, Number(n) || 0));
  return '★'.repeat(filled);
}

function galleryOf(item) {
  return [item.img, ...(item.images || [])].filter(Boolean);
}

function customConfirm(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirmOverlay';
    overlay.innerHTML = `
      <div class="confirmBox">
        <p>${escapeHTML(message)}</p>
        <div class="confirmBtns">
          <button class="btn" id="confirmCancel">취소</button>
          <button class="btn danger" id="confirmOk">삭제</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#confirmCancel').onclick = () => { overlay.remove(); resolve(false); };
    overlay.querySelector('#confirmOk').onclick = () => { overlay.remove(); resolve(true); };
  });
}

function openCloneDialog() {
  const overlay = document.createElement('div');
  overlay.className = 'cloneOverlay';
  overlay.id = 'cloneOverlay';
  overlay.innerHTML = `
    <div class="cloneBox" onclick="event.stopPropagation()">
      <h2>다른 목록에서 가져오기</h2>
      <p class="cloneHelp">사용자를 누른 뒤 복제할 카드를 선택해줘. 원본 목록은 변경되지 않아.</p>
      <div class="cloneStatus" id="cloneStatus">사용자 목록을 불러오는 중...</div>
      <div class="cloneUsers" id="cloneUsers"></div>
      <div class="cloneTools" id="cloneTools">
        <label><input type="checkbox" id="cloneSelectAll"> 전체 선택</label>
        <span id="cloneCount"></span>
      </div>
      <div class="cloneList" id="cloneList"></div>
      <div class="cloneBtns">
        <button class="btn" id="cloneCancelBtn">취소</button>
        <button class="btn primary" id="cloneConfirmBtn" disabled>선택 카드 가져오기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.onclick = closeCloneDialog;
  document.getElementById('cloneCancelBtn').onclick = closeCloneDialog;
  document.getElementById('cloneConfirmBtn').onclick = cloneSelectedCards;
  document.getElementById('cloneSelectAll').onchange = (e) => {
    document.querySelectorAll('.cloneCheck').forEach((box) => { box.checked = e.target.checked; });
    updateCloneSelection();
  };
  loadCloneUsers();
}

function closeCloneDialog() {
  document.getElementById('cloneOverlay')?.remove();
  cloneSourceItems = [];
}

async function loadCloneUsers() {
  const status = document.getElementById('cloneStatus');
  const usersEl = document.getElementById('cloneUsers');
  try {
    const res = await fetch(apiUrl('/api/user-profiles'));
    if (!res.ok) throw new Error('load failed');
    const users = (await res.json()).filter((profile) => profile.username !== username);
    if (!users.length) {
      status.textContent = '가져올 수 있는 다른 사용자가 아직 없어요.';
      return;
    }
    status.textContent = '가져올 사용자를 선택해줘.';
    usersEl.innerHTML = users.map((profile, index) =>
      `<button type="button" class="cloneUser" data-index="${index}">${escapeHTML(profile.displayName)}</button>`
    ).join('');
    usersEl.querySelectorAll('.cloneUser').forEach((button) => {
      const profile = users[Number(button.dataset.index)];
      button.onclick = () => loadCloneSource(profile.username, profile.displayName, button);
    });
  } catch (e) {
    status.textContent = '사용자 목록을 불러오지 못했어. 잠시 후 다시 시도해줘.';
  }
}

async function loadCloneSource(sourceUsername, sourceDisplayName, activeButton) {
  const status = document.getElementById('cloneStatus');
  const list = document.getElementById('cloneList');
  const tools = document.getElementById('cloneTools');

  document.querySelectorAll('.cloneUser').forEach((button) => button.classList.remove('active'));
  activeButton?.classList.add('active');

  status.textContent = '목록을 불러오는 중...';
  list.innerHTML = '';
  tools.style.display = 'none';
  document.getElementById('cloneConfirmBtn').disabled = true;

  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(sourceUsername)}/items`));
    if (!res.ok) throw new Error('load failed');
    cloneSourceItems = (await res.json()).filter(
      (item) => !(item.store === '__settings__' && item.name === '__ui_settings__')
    );
    if (!cloneSourceItems.length) {
      status.textContent = '가져올 카드가 없는 사용자예요.';
      return;
    }
    status.textContent = `${sourceDisplayName}님의 카드`;
    tools.style.display = 'flex';
    document.getElementById('cloneSelectAll').checked = false;
    list.innerHTML = cloneSourceItems.map((item, index) => `
      <label class="cloneItem">
        <input class="cloneCheck" type="checkbox" value="${index}" onchange="updateCloneSelection()">
        <span class="cloneItemText">
          <span class="cloneItemName">${escapeHTML(item.name)}</span>
          <span class="cloneItemMeta">${escapeHTML(metaFor(item.store).label)} · ${escapeHTML(formatBangkokPrice(item.price))}</span>
        </span>
      </label>
    `).join('');
    updateCloneSelection();
  } catch (e) {
    cloneSourceItems = [];
    status.textContent = '목록을 불러오지 못했어. 잠시 후 다시 시도해줘.';
  }
}

function updateCloneSelection() {
  const checked = document.querySelectorAll('.cloneCheck:checked').length;
  const total = document.querySelectorAll('.cloneCheck').length;
  document.getElementById('cloneCount').textContent = `${checked}/${total}개 선택`;
  document.getElementById('cloneConfirmBtn').disabled = checked === 0;
  document.getElementById('cloneSelectAll').checked = total > 0 && checked === total;
}

async function cloneSelectedCards() {
  const selected = [...document.querySelectorAll('.cloneCheck:checked')]
    .map((box) => cloneSourceItems[Number(box.value)])
    .filter(Boolean);
  const existingKeys = new Set(items.map((item) => `${item.store}\u0000${item.name}`));
  const toCopy = selected.filter((item) => !existingKeys.has(`${item.store}\u0000${item.name}`));
  const skipped = selected.length - toCopy.length;
  const button = document.getElementById('cloneConfirmBtn');
  button.disabled = true;
  button.textContent = '가져오는 중...';

  let copied = 0;
  for (const item of toCopy) {
    const body = {
      store: item.store,
      name: item.name,
      price: item.price || '',
      note: item.note || '',
      link: item.link || '',
      img: item.img || '',
      images: item.images || [],
      want_rating: item.want_rating || 0,
    };
    try {
      const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) copied += 1;
    } catch (e) { /* continue with remaining cards */ }
  }

  closeCloneDialog();
  await loadItems();
  const skippedText = skipped ? `, 중복 ${skipped}개 제외` : '';
  showToast(`${copied}개 카드를 가져왔어${skippedText}.`);
}

function applyLoadedItems(loadedItems, applyServerPrefs = true) {
  const settingsItem = loadedItems.find((item) => item.store === '__settings__' && item.name === '__ui_settings__');
  uiSettingsItemId = settingsItem?.id || uiSettingsItemId;
  if (applyServerPrefs && settingsItem?.note) {
    try {
      const prefs = JSON.parse(settingsItem.note);
      if (typeof prefs.title === 'string' && prefs.title.trim()) siteTitle = prefs.title.trim();
      if (typeof prefs.displayName === 'string' && prefs.displayName.trim()) displayName = prefs.displayName.trim();
      if (prefs.icons && typeof prefs.icons === 'object') customStoreIcons = prefs.icons;
      if (prefs.labels && typeof prefs.labels === 'object') customStoreLabels = prefs.labels;
      if (Array.isArray(prefs.purchased)) purchasedItemIds = new Set(prefs.purchased);
      localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
        title: siteTitle, displayName, icons: customStoreIcons,
        labels: customStoreLabels, purchased: [...purchasedItemIds],
      }));
    } catch (_) {}
  }
  items = loadedItems.filter((item) => !(item.store === '__settings__' && item.name === '__ui_settings__'));
}

async function readItemsCache() {
  if (!('caches' in window)) return null;
  try {
    const cache = await caches.open(ITEMS_CACHE_NAME);
    const response = await cache.match(apiUrl(`/api/users/${encodeURIComponent(username)}/items-summary`));
    return response ? response.json() : null;
  } catch (_) {
    return null;
  }
}

async function writeItemsCache(loadedItems) {
  if (!('caches' in window)) return;
  try {
    const cache = await caches.open(ITEMS_CACHE_NAME);
    const response = new Response(JSON.stringify(loadedItems), {
      headers: { 'Content-Type': 'application/json' },
    });
    await cache.put(apiUrl(`/api/users/${encodeURIComponent(username)}/items-summary`), response);
  } catch (_) {}
}

function finishItemsRender() {
  renderUsernameBar();
  render();
  if (sharedItemId && !sharedItemOpened && items.some((item) => item.id === sharedItemId)) {
    sharedItemOpened = true;
    openLightbox(sharedItemId);
  }
}

async function loadItems(preferCache = false) {
  let showedCachedItems = false;
  if (preferCache) {
    const cachedItems = await readItemsCache();
    if (Array.isArray(cachedItems) && cachedItems.length) {
      applyLoadedItems(cachedItems, false);
      finishItemsRender();
      showedCachedItems = true;
    }
  }
  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items-summary`));
    if (!res.ok) throw new Error('load failed');
    const loadedItems = await res.json();
    applyLoadedItems(loadedItems, true);
    writeItemsCache(loadedItems);
  } catch (e) {
    if (!showedCachedItems) {
      showToast('불러오기에 실패했어. 서버가 깨어나는 중일 수 있어 (최대 1분).');
      items = [];
    }
  }
  finishItemsRender();
}

async function applySiniUpdates() {
  let changed = false;
  const existingNames = new Set(items.map((item) => item.name));

  for (const item of SINI_RECOMMENDED_ITEMS) {
    if (existingNames.has(item.name)) continue;
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...item, img: '', images: [], want_rating: 0 }),
    });
    if (res.ok) changed = true;
  }

  const sasiLip = items.find((item) => item.name && item.name.includes('SASI') && item.name.includes('립밤'));
  if (sasiLip && sasiLip.price !== '44바트 (회원가, 매대 확인)') {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items/${sasiLip.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ price: '44바트 (회원가, 매대 확인)' }),
    });
    if (res.ok) changed = true;
  }

  if (changed) showToast('추천 상품과 가격 업데이트를 반영했어.');
  return changed;
}

function counts() {
  const c = { all: items.length };
  allStoreKeys().forEach(k => { c[k] = 0; });
  items.forEach(it => { c[it.store] = (c[it.store] || 0) + 1; });
  return c;
}

function renderTabs() {
  const c = counts();
  if (currentTab !== 'all' && !c[currentTab]) currentTab = 'all';
  const tabPillsEl = document.getElementById('tabPills');
  tabPillsEl.innerHTML = '';
  ['all', ...allStoreKeys().filter((key) => (c[key] || 0) > 0)].forEach(key => {
    const meta = metaFor(key);
    const active = currentTab === key;
    const div = document.createElement('div');
    div.className = 'tab' + (active ? ' active' : '');
    div.tabIndex=0; div.setAttribute('role','button'); div.setAttribute('aria-pressed',String(active));
    div.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();currentTab=key;render();}};
    if (key === 'all') {
      div.style.background = active ? '#161616' : '#f4f4f4';
      div.style.color = active ? '#fff' : '#555';
    } else {
      div.style.background = active ? meta.fg : meta.bg;
      div.style.color = active ? '#fff' : meta.fg;
    }
    div.innerHTML = `${editMode
      ? `<button class="tab-icon-edit" type="button" title="태그 이름과 아이콘 변경">${escapeHTML(meta.icon)}</button>`
      : `<span>${escapeHTML(meta.icon)}</span>`}<span>${escapeHTML(meta.label)}</span><span class="n">${c[key] || 0}</span>`;
    if (editMode) {
      div.querySelector('.tab-icon-edit').onclick = (event) => {
        event.stopPropagation();
        changeStoreTag(key, meta);
      };
    }
    div.onclick = () => { currentTab = key; render(); };
    tabPillsEl.appendChild(div);
  });
  const filterBtn = document.getElementById('purchaseFilterBtn');
  filterBtn.classList.toggle('active', unpurchasedOnly);
  filterBtn.textContent = '미구매';
}

function safeLink(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    return /^https?:$/.test(url.protocol) ? url.href : '';
  } catch (e) { return ''; }
}

function escapeHTML(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function escapeAttr(s) { return (s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

function viewCardHTML(item) {
  const meta = metaFor(item.store);
  const cover = galleryOf(item)[0] || '';
  return `
    <img src="${cover}" alt="" loading="lazy" decoding="async" onerror="this.remove()">
    <span class="tag" style="background:${meta.bg}; color:${meta.fg};">${meta.icon} ${meta.label}</span>
    ${safeLink(item.link) && !editMode ? `<a class="card-link" href="${escapeAttr(safeLink(item.link))}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="관련 링크 열기" aria-label="관련 링크 열기">🔗</a>` : ''}
    ${editMode ? `<div class="editbar">
      <button class="editbtn" onclick="event.stopPropagation(); openLightboxForEdit('${item.id}')" title="수정">✏️</button>
      <button class="editbtn" onclick="event.stopPropagation(); deleteItem('${item.id}')" title="삭제">🗑️</button>
    </div>` : ''}
    <div class="overlay">
      <div class="name">${escapeHTML(item.name)}</div>
      <div class="price-row">
        <div class="price">${escapeHTML(formatBangkokPrice(item.price))}</div>
        ${item.want_rating > 0 ? `<div class="rating">${starsText(item.want_rating)}</div>` : ''}
      </div>
      <div class="note">${escapeHTML(item.note)}</div>
    </div>
  `;
}

function render() {
  renderTabs();
  const grid = document.getElementById('grid');
  const emptyMsg = document.getElementById('emptyMsg');
  grid.innerHTML = '';

  let list = currentTab === 'all' ? items.slice() : items.filter(it => it.store === currentTab);
  if (unpurchasedOnly) list = list.filter((item) => !purchasedItemIds.has(item.id));

  if (list.length === 0) {
    emptyMsg.style.display = 'block';
    emptyMsg.textContent = unpurchasedOnly ? '미구매 상품이 없어요.' : '아직 항목이 없어요. ✚ 눌러서 추가해보세요.';
  } else {
    emptyMsg.style.display = 'none';
  }

  list.forEach(item => {
    const div = document.createElement('div');
    div.className = 'card view';
    div.tabIndex = 0;
    div.setAttribute('role','button');
    div.setAttribute('aria-label',item.name+' 상세 보기');
    div.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(item.id); } };
    div.innerHTML = viewCardHTML(item);
    div.onclick = () => openLightbox(item.id);
    grid.appendChild(div);
  });
}

async function deleteItem(id) {
  const ok = await customConfirm('이 항목을 삭제할까?');
  if (!ok) return;
  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items/${id}`), { method: 'DELETE' });
    if (!res.ok) throw new Error('delete failed');
    purchasedItemIds.delete(id);
    saveUiPrefs();
    await loadItems();
  } catch (e) {
    showToast('삭제에 실패했어. 다시 시도해줘.');
  }
}

// ---------- header editing ----------

function renderUsernameBar() {
  const bar = document.getElementById('usernameBar');
  bar.innerHTML = editMode
    ? `<input type="text" id="unInput" value="${escapeAttr(displayName)}" maxlength="40" aria-label="닉네임">`
    : `<span class="unText">${escapeHTML(displayName)}</span>`;

  const title = document.getElementById('siteTitle');
  if (editMode) {
    title.innerHTML = `<input class="title-edit-input" id="titleEditInput" value="${escapeAttr(siteTitle)}" maxlength="60" aria-label="페이지 제목">`;
  } else {
    title.textContent = siteTitle;
  }
}

async function saveHeaderEdits() {
  const titleInput = document.getElementById('titleEditInput');
  const input = document.getElementById('unInput');
  const newTitle = titleInput.value.trim();
  const newDisplayName = input.value.trim();
  if (!newTitle) { showToast('제목을 입력해줘.'); return false; }
  if (!newDisplayName) { showToast('이름을 입력해줘.'); return false; }
  if (newDisplayName.length > 40) { showToast('이름이 너무 길어요.'); return false; }
  siteTitle = newTitle;
  displayName = newDisplayName;
  const saved = await saveUiPrefs();
  if (!saved) return false;
  showToast('이름을 저장했어. URL과 상품은 그대로 유지돼.');
  return true;
}

function changeStoreTag(key, currentMeta) {
  document.getElementById('tagEditOverlay')?.remove();
  const overlay = document.createElement('div');
  overlay.className = 'confirmOverlay';
  overlay.id = 'tagEditOverlay';
  overlay.innerHTML = `
    <div class="confirmBox tagEditBox">
      <h2>태그 수정</h2>
      <div class="tagEditFields">
        <label>아이콘
          <input class="tagIconInput" id="tagIconInput" value="${escapeAttr(currentMeta.icon)}" maxlength="8">
        </label>
        <label>태그 이름
          <input id="tagLabelInput" value="${escapeAttr(currentMeta.label)}" maxlength="30">
        </label>
      </div>
      <div class="confirmBtns">
        <button class="btn" type="button" id="tagEditCancel">취소</button>
        <button class="btn primary" type="button" id="tagEditSave">저장</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const iconInput = document.getElementById('tagIconInput');
  const labelInput = document.getElementById('tagLabelInput');
  const saveBtn = document.getElementById('tagEditSave');
  const close = () => overlay.remove();

  overlay.onclick = (event) => { if (event.target === overlay) close(); };
  document.getElementById('tagEditCancel').onclick = close;
  saveBtn.onclick = async () => {
    const icon = iconInput.value.trim();
    const label = labelInput.value.trim();
    if (!icon) { showToast('아이콘을 입력해줘.'); iconInput.focus(); return; }
    if (!label) { showToast('태그 이름을 입력해줘.'); labelInput.focus(); return; }
    saveBtn.disabled = true;
    saveBtn.textContent = '저장 중...';
    customStoreIcons[key] = icon.slice(0, 8);
    customStoreLabels[key] = label.slice(0, 30);
    const saved = await saveUiPrefs();
    if (!saved) {
      saveBtn.disabled = false;
      saveBtn.textContent = '저장';
      return;
    }
    close();
    render();
    showToast('태그 이름과 아이콘을 저장했어.');
  };
  [iconInput, labelInput].forEach((input) => input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveBtn.click();
    if (event.key === 'Escape') close();
  }));
  labelInput.focus();
  labelInput.select();
}

// ---------- lightbox ----------

async function fetchFullItem(id) {
  const current = items.find((item) => item.id === id);
  if (!current) return null;
  if (!current._summary) return current;
  const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items/${id}`));
  if (!res.ok) throw new Error('item load failed');
  const fullItem = await res.json();
  const index = items.findIndex((item) => item.id === id);
  if (index >= 0) items[index] = fullItem;
  return fullItem;
}

function showLightboxLoading() {
  document.getElementById('lightbox').classList.add('show');
  document.getElementById('lightboxInner').innerHTML = '<div class="lightbox-loading">상품을 불러오는 중...</div>';
}

async function openLightbox(id) {
  showLightboxLoading();
  let item;
  try {
    item = await fetchFullItem(id);
  } catch (_) {
    closeLightbox();
    showToast('상품 상세 정보를 불러오지 못했어. 다시 시도해줘.');
    return;
  }
  if (!item) { closeLightbox(); return; }
  lbItem = item;
  lbIsNew = false;
  lbEditing = false;
  lbSlide = 0;
  document.getElementById('lightbox').classList.add('show');
  renderLightbox();
}

async function openLightboxForEdit(id) {
  showLightboxLoading();
  let item;
  try {
    item = await fetchFullItem(id);
  } catch (_) {
    closeLightbox();
    showToast('상품 정보를 불러오지 못했어. 다시 시도해줘.');
    return;
  }
  if (!item) { closeLightbox(); return; }
  lbItem = item;
  lbIsNew = false;
  lbEditing = true;
  lbSlide = 0;
  lbWorkingImg = item.img || '';
  lbWorkingImages = [...(item.images || [])];
  document.getElementById('lightbox').classList.add('show');
  renderLightbox();
}

function openLightboxForNew() {
  lbItem = { id: null, store: currentTab === 'all' ? 'watsons' : currentTab, name: '', price: '', note: '', link: '', want_rating: 0, img: '', images: [] };
  lbIsNew = true;
  lbEditing = true;
  lbSlide = 0;
  lbWorkingImg = '';
  lbWorkingImages = [];
  document.getElementById('lightbox').classList.add('show');
  renderLightbox();
}

function closeLightbox() {
  document.getElementById('lightbox').classList.remove('show');
  lbItem = null;
  lbIsNew = false;
  lbEditing = false;
  lbWorkingImg = null;
  lbWorkingImages = null;
  if (window.location.protocol !== 'file:' && window.location.search.includes('item=')) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('item');
    window.history.replaceState({}, '', cleanUrl);
  }
}

function currentGallery() {
  if (lbEditing) return [lbWorkingImg, ...(lbWorkingImages || [])].filter(Boolean);
  return galleryOf(lbItem);
}

function slideBy(delta) {
  const gallery = currentGallery();
  if (gallery.length < 2) return;
  lbSlide = (lbSlide + delta + gallery.length) % gallery.length;
  renderLightbox();
}

function slideTo(i) {
  lbSlide = i;
  renderLightbox();
}

// ---------- photo cropper ----------

let cropResolve = null;
let cropObjectUrl = null;
let cropImgNatural = null;
let cropScale = 1;
let cropMinScale = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let cropDrag = null;

function cropFrameSize() {
  const frame = document.getElementById('cropFrame');
  return { w: frame.clientWidth, h: frame.clientHeight };
}

function clampCropOffsets() {
  const { w: fw, h: fh } = cropFrameSize();
  const iw = cropImgNatural.w * cropScale;
  const ih = cropImgNatural.h * cropScale;
  cropOffsetX = Math.min(0, Math.max(fw - iw, cropOffsetX));
  cropOffsetY = Math.min(0, Math.max(fh - ih, cropOffsetY));
}

function applyCropTransform() {
  const cropImgEl = document.getElementById('cropImg');
  cropImgEl.style.width = (cropImgNatural.w * cropScale) + 'px';
  cropImgEl.style.height = (cropImgNatural.h * cropScale) + 'px';
  cropImgEl.style.transform = `translate(${cropOffsetX}px, ${cropOffsetY}px)`;
}

function resetCropFit() {
  if (!cropImgNatural) return;
  const { w: fw, h: fh } = cropFrameSize();
  cropMinScale = Math.max(fw / cropImgNatural.w, fh / cropImgNatural.h);
  cropScale = cropMinScale;
  cropOffsetX = (fw - cropImgNatural.w * cropScale) / 2;
  cropOffsetY = (fh - cropImgNatural.h * cropScale) / 2;
  document.getElementById('cropZoom').value = 0;
  applyCropTransform();
}

document.querySelectorAll('.aspectBtn').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.aspectBtn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('cropFrame').style.aspectRatio = btn.dataset.ratio;
    resetCropFit();
  };
});

function openCropper(file) {
  return new Promise((resolve) => {
    cropResolve = resolve;
    document.getElementById('cropOverlay').classList.add('show');
    document.getElementById('cropFrame').style.aspectRatio = '3/4.1';
    document.querySelectorAll('.aspectBtn').forEach((b) => b.classList.toggle('active', b.dataset.ratio === '3/4.1'));
    const cropImgEl = document.getElementById('cropImg');
    cropImgEl.onload = () => {
      cropImgNatural = { w: cropImgEl.naturalWidth, h: cropImgEl.naturalHeight };
      resetCropFit();
    };
    cropImgEl.onerror = () => { showToast('사진을 읽을 수 없어요. JPG, PNG, WebP로 다시 선택해 주세요.'); finishCropper(null); };
    cropObjectUrl = URL.createObjectURL(file);
    cropImgEl.src = cropObjectUrl;
  });
}

function finishCropper(dataUrl) {
  document.getElementById('cropOverlay').classList.remove('show');
  document.getElementById('cropImg').src = '';
  if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
  cropObjectUrl = null;
  const resolve = cropResolve;
  cropResolve = null;
  if (resolve) resolve(dataUrl);
}

document.getElementById('cropZoom').addEventListener('input', (e) => {
  const { w: fw, h: fh } = cropFrameSize();
  const t = Number(e.target.value) / 100;
  const newScale = cropMinScale * (1 + t * 2);
  const cx = (fw / 2 - cropOffsetX) / cropScale;
  const cy = (fh / 2 - cropOffsetY) / cropScale;
  cropScale = newScale;
  cropOffsetX = fw / 2 - cx * cropScale;
  cropOffsetY = fh / 2 - cy * cropScale;
  clampCropOffsets();
  applyCropTransform();
});

const cropFrameEl = document.getElementById('cropFrame');
cropFrameEl.addEventListener('pointerdown', (e) => {
  cropDrag = { x: e.clientX, y: e.clientY, ox: cropOffsetX, oy: cropOffsetY };
  cropFrameEl.setPointerCapture(e.pointerId);
});
cropFrameEl.addEventListener('pointermove', (e) => {
  if (!cropDrag) return;
  cropOffsetX = cropDrag.ox + (e.clientX - cropDrag.x);
  cropOffsetY = cropDrag.oy + (e.clientY - cropDrag.y);
  clampCropOffsets();
  applyCropTransform();
});
cropFrameEl.addEventListener('pointerup', () => { cropDrag = null; });
cropFrameEl.addEventListener('pointercancel', () => { cropDrag = null; });

document.getElementById('cropConfirmBtn').onclick = () => {
  const { w: fw, h: fh } = cropFrameSize();
  const OUTPUT_W = 720;
  const OUTPUT_H = Math.round((OUTPUT_W * fh) / fw);
  const sx = -cropOffsetX / cropScale;
  const sy = -cropOffsetY / cropScale;
  const sw = fw / cropScale;
  const sh = fh / cropScale;
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_W;
  canvas.height = OUTPUT_H;
  canvas.getContext('2d').drawImage(document.getElementById('cropImg'), sx, sy, sw, sh, 0, 0, OUTPUT_W, OUTPUT_H);
  const confirm = document.getElementById('cropConfirmBtn');
  confirm.disabled = true;
  document.getElementById('cropCancelBtn').disabled = true;
  canvas.toBlob(blob => {
    if (!blob) { confirm.disabled = false; document.getElementById('cropCancelBtn').disabled = false; showToast('사진 변환에 실패했어요. 다시 시도해 주세요.'); return; }
    const reader = new FileReader();
    reader.onload = () => { confirm.disabled = false; document.getElementById('cropCancelBtn').disabled = false; finishCropper(reader.result); };
    reader.onerror = () => { confirm.disabled = false; document.getElementById('cropCancelBtn').disabled = false; showToast('사진을 읽을 수 없어요.'); };
    reader.readAsDataURL(blob);
  }, 'image/webp', 0.78);
};
document.getElementById('cropCancelBtn').onclick = () => finishCropper(null);

async function addLightboxPhoto(input) {
  const files = Array.from(input.files || []);
  if (!files.length) return;
  preserveLightboxFormValues();
  input.value = '';
  for (const file of files) {
    const dataUrl = await openCropper(file);
    if (!dataUrl) continue;
    if (!lbWorkingImg) {
      lbWorkingImg = dataUrl;
    } else {
      lbWorkingImages.push(dataUrl);
    }
  }
  lbSlide = currentGallery().length - 1;
  renderLightbox();
}

function preserveLightboxFormValues() {
  if (!lbEditing || !lbItem) return;

  const storeSelect = document.getElementById('lb-store');
  const customStore = document.getElementById('lb-store-new');
  const selectedStore = storeSelect?.value;

  if (selectedStore === '__new__') {
    const customValue = customStore?.value.trim();
    if (customValue) lbItem.store = customValue;
  } else if (selectedStore) {
    lbItem.store = selectedStore;
  }

  const name = document.getElementById('lb-name');
  const price = document.getElementById('lb-price');
  const note = document.getElementById('lb-note');
  const link = document.getElementById('lb-link');
  const rating = document.getElementById('lb-rating');

  if (name) lbItem.name = name.value;
  if (price) lbItem.price = price.value;
  if (note) lbItem.note = note.value;
  if (link) lbItem.link = link.value;
  if (rating) lbItem.want_rating = Number(rating.value) || 0;
}

function removeLightboxPhoto(index) {
  preserveLightboxFormValues();
  const gallery = currentGallery();
  if (gallery.length <= 1) { showToast('사진이 최소 1장은 있어야 해.'); return; }
  if (index === 0) {
    lbWorkingImg = lbWorkingImages.shift() || '';
  } else {
    lbWorkingImages.splice(index - 1, 1);
  }
  lbSlide = Math.min(lbSlide, currentGallery().length - 1);
  renderLightbox();
}

function moveLightboxPhoto(index, delta) {
  preserveLightboxFormValues();
  const gallery = currentGallery();
  const target = index + delta;
  if (target < 0 || target >= gallery.length) return;
  [gallery[index], gallery[target]] = [gallery[target], gallery[index]];
  lbWorkingImg = gallery[0] || '';
  lbWorkingImages = gallery.slice(1);
  lbSlide = target;
  renderLightbox();
}

function onLbStoreChange(sel) {
  const newInput = document.getElementById('lb-store-new');
  if (sel.value === '__new__') {
    newInput.style.display = 'block';
    newInput.focus();
  } else {
    newInput.style.display = 'none';
  }
}

async function saveLightbox() {
  const storeSel = document.getElementById('lb-store').value;
  const name = document.getElementById('lb-name').value.trim();
  const price = document.getElementById('lb-price').value.trim();
  const note = document.getElementById('lb-note').value.trim();
  const link = document.getElementById('lb-link').value.trim();
  const want_rating = Number(document.getElementById('lb-rating').value);

  let store = storeSel;
  if (storeSel === '__new__') {
    store = document.getElementById('lb-store-new').value.trim();
    if (!store) { showToast('새 매장 이름을 입력해줘.'); return; }
  }

  if (!name) { showToast('상품명을 입력해줘.'); return; }

  const body = { store, name, price, note, link, want_rating };
  if (lbIsNew) {
    body.img = lbWorkingImg || '';
    body.images = lbWorkingImages || [];
  } else {
    // Skip resending photos that weren't touched — they're the biggest part of the payload.
    if ((lbWorkingImg || '') !== (lbItem.img || '')) body.img = lbWorkingImg || '';
    if (JSON.stringify(lbWorkingImages || []) !== JSON.stringify(lbItem.images || [])) {
      body.images = lbWorkingImages || [];
    }
  }

  const saveBtn = document.getElementById('lb-save-btn');
  const cancelBtn = document.getElementById('lb-cancel-btn');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '저장 중...'; }
  if (cancelBtn) cancelBtn.disabled = true;

  try {
    const res = await fetch(
      lbIsNew
        ? apiUrl(`/api/users/${encodeURIComponent(username)}/items`)
        : apiUrl(`/api/users/${encodeURIComponent(username)}/items/${lbItem.id}`),
      {
        method: lbIsNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    if (!res.ok) throw new Error('save failed');
    const saved = await res.json();
    const index = items.findIndex(item => item.id === saved.id);
    if (index >= 0) items[index] = saved;
    else items.unshift(saved);
    closeLightbox();
    render();
    void writeItemsCache(items);
    showToast('저장했어요.');
  } catch (e) {
    showToast('저장에 실패했어. 다시 시도해줘.');
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '저장'; }
    if (cancelBtn) cancelBtn.disabled = false;
  }
}

function cancelLightboxEdit() {
  if (lbIsNew) { closeLightbox(); return; }
  lbEditing = false;
  lbSlide = 0;
  lbWorkingImg = null;
  lbWorkingImages = null;
  renderLightbox();
}

function deleteFromLightbox() {
  if (!lbItem || lbIsNew) return;
  const id = lbItem.id;
  closeLightbox();
  deleteItem(id);
}

async function duplicateFromLightbox() {
  if (!lbItem || lbIsNew) return;
  const source = lbItem;
  const duplicateBtn = document.getElementById('lb-duplicate-btn');
  if (duplicateBtn) {
    duplicateBtn.disabled = true;
    duplicateBtn.textContent = '복제 중...';
  }

  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        store: source.store,
        name: source.name,
        price: source.price || '',
        note: source.note || '',
        link: source.link || '',
        img: source.img || '',
        images: source.images || [],
        want_rating: source.want_rating || 0,
      }),
    });
    if (!res.ok) throw new Error('duplicate failed');
    closeLightbox();
    await loadItems();
    showToast('카드를 복제했어.');
  } catch (e) {
    showToast('카드 복제에 실패했어. 다시 시도해줘.');
    if (duplicateBtn) {
      duplicateBtn.disabled = false;
      duplicateBtn.textContent = '복제';
    }
  }
}

async function shareFromLightbox() {
  if (!lbItem || lbIsNew) return;
  const shareUrl = apiUrl(`/share/${encodeURIComponent(username)}/${encodeURIComponent(lbItem.id)}`);
  const shareData = {
    title: lbItem.name,
    text: [lbItem.name, formatBangkokPrice(lbItem.price)].filter(Boolean).join(' · '),
    url: shareUrl,
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
    await navigator.clipboard.writeText(shareUrl);
    showToast('상품 링크를 복사했어.');
  } catch (error) {
    if (error?.name === 'AbortError') return;
    try {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      showToast('상품 링크를 복사했어.');
    } catch (_) {
      showToast('공유에 실패했어. 다시 시도해줘.');
    }
  }
}

async function setPurchased(itemId, purchased) {
  const wasPurchased = purchasedItemIds.has(itemId);
  if (purchased) purchasedItemIds.add(itemId);
  else purchasedItemIds.delete(itemId);
  render();
  renderLightbox();
  const saved = await saveUiPrefs();
  if (!saved) {
    if (wasPurchased) purchasedItemIds.add(itemId);
    else purchasedItemIds.delete(itemId);
    render();
    renderLightbox();
    return;
  }
  showToast(purchased ? '구매 완료로 표시했어.' : '미구매로 되돌렸어.');
}

function renderLightbox() {
  const el = document.getElementById('lightboxInner');
  if (!lbItem) { el.innerHTML = ''; return; }

  const gallery = currentGallery();
  const slide = Math.min(lbSlide, Math.max(0, gallery.length - 1));
  const meta = metaFor(lbItem.store);

  const mediaHTML = `
    <div class="lightbox-media">
      ${gallery.length > 1 ? `<button class="slide-nav prev" onclick="slideBy(-1)">‹</button>` : ''}
      <img src="${gallery[slide] || ''}" alt="">
      ${gallery.length > 1 ? `<button class="slide-nav next" onclick="slideBy(1)">›</button>` : ''}
      ${!lbEditing ? `<span class="lightbox-tag" style="background:${meta.bg}; color:${meta.fg};">${meta.icon} ${meta.label}</span>` : ''}
      ${gallery.length > 1 ? `<div class="slide-dots">${gallery.map((_, i) => `<span class="${i === slide ? 'active' : ''}"></span>`).join('')}</div>` : ''}
    </div>
  `;

  if (!lbEditing) {
    el.innerHTML = `
      <button class="lightbox-close" onclick="closeLightbox()">✕</button>
      ${mediaHTML}
      <div class="lightbox-info">
        <div class="name">${escapeHTML(lbItem.name)}</div>
        <div class="price-row">
          <div class="price">${escapeHTML(formatBangkokPrice(lbItem.price))}</div>
          ${lbItem.want_rating > 0 ? `<div class="rating">${starsText(lbItem.want_rating)}</div>` : ''}
        </div>
        <div class="note">${escapeHTML(lbItem.note)}</div>
        ${safeLink(lbItem.link) ? `<a class="item-link" onclick="event.stopPropagation()" href="${escapeAttr(safeLink(lbItem.link))}" target="_blank" rel="noopener noreferrer">🔗 관련 링크 열기</a>` : ''}
        <div class="lightbox-actions">
          <div class="lightbox-actions-left">
            <button class="btn primary" onclick="openLightboxForEdit('${lbItem.id}')">수정</button>
            <button class="btn" id="lb-duplicate-btn" onclick="duplicateFromLightbox()">복제</button>
            <button class="btn danger action-icon-btn" onclick="deleteFromLightbox()" title="삭제" aria-label="삭제">🗑️</button>
          </div>
          <div class="lightbox-actions-right">
            <button class="purchase-status-btn ${purchasedItemIds.has(lbItem.id) ? 'purchased' : ''}"
              onclick="setPurchased('${lbItem.id}', ${!purchasedItemIds.has(lbItem.id)})">
              ${purchasedItemIds.has(lbItem.id) ? '구매완' : '미구매'}
            </button>
            <button class="share-icon-btn" onclick="shareFromLightbox()" title="공유하기" aria-label="공유하기">🔗</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const storeOptions = allStoreKeys().map(k =>
    `<option value="${k}" ${lbItem.store === k ? 'selected' : ''}>${metaFor(k).label}</option>`
  ).join('') + `<option value="__new__">＋ 새 매장 추가</option>`;
  const ratingOptions = [0, 1, 2, 3].map((n) =>
    `<option value="${n}" ${Number(lbItem.want_rating || 0) === n ? 'selected' : ''}>${n === 0 ? '☆☆☆ (미지정)' : starsText(n)}</option>`
  ).join('');
  const thumbs = gallery.map((src, i) => `
    <div class="thumbwrap">
      <img src="${src}" alt="">
      <button class="rm" onclick="removeLightboxPhoto(${i})" title="삭제">✕</button>
      <button class="move prev" onclick="moveLightboxPhoto(${i}, -1)" title="앞으로 이동" ${i === 0 ? 'disabled' : ''}>‹</button>
      <button class="move next" onclick="moveLightboxPhoto(${i}, 1)" title="뒤로 이동" ${i === gallery.length - 1 ? 'disabled' : ''}>›</button>
    </div>
  `).join('');

  el.innerHTML = `
    <button class="lightbox-close" onclick="${lbIsNew ? 'closeLightbox()' : 'cancelLightboxEdit()'}">✕</button>
    ${mediaHTML}
    <div class="lightbox-info">
      <div class="editform">
        <label>사진</label>
        <div class="lightbox-thumbs">
          ${thumbs}
          <label class="addphoto">＋<input type="file" accept="image/*" multiple style="display:none;" onchange="addLightboxPhoto(this)"></label>
        </div>
        <label>매장</label>
        <select id="lb-store" onchange="onLbStoreChange(this)">${storeOptions}</select>
        <input type="text" id="lb-store-new" placeholder="새 매장 이름" style="display:none; margin-top:6px;">
        <label>상품명</label>
        <input type="text" id="lb-name" value="${escapeAttr(lbItem.name)}">
        <div class="row">
          <div>
            <label>가격</label>
            <input type="text" id="lb-price" value="${escapeAttr(lbItem.price)}">
          </div>
        </div>
        <label>구매욕구</label>
        <select id="lb-rating">${ratingOptions}</select>
        <label>메모</label>
        <textarea id="lb-note">${escapeHTML(lbItem.note)}</textarea>
        <label>관련 링크</label>
        <input type="url" id="lb-link" placeholder="https://..." value="${escapeAttr(lbItem.link || '')}">
        <div class="formbtns">
          <button class="btn primary" id="lb-save-btn" onclick="saveLightbox()">저장</button>
          <button class="btn" id="lb-cancel-btn" onclick="${lbIsNew ? 'closeLightbox()' : 'cancelLightboxEdit()'}">취소</button>
        </div>
      </div>
    </div>
  `;
}

document.addEventListener('keydown', (e) => {
  if (!document.getElementById('lightbox').classList.contains('show')) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') slideBy(-1);
  if (e.key === 'ArrowRight') slideBy(1);
});

// swipe between photos in the lightbox media area
let lbSwipe = null;
const lightboxInnerEl = document.getElementById('lightboxInner');
lightboxInnerEl.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.lightbox-media')) return;
  lbSwipe = { x: e.clientX, y: e.clientY };
});
lightboxInnerEl.addEventListener('pointerup', (e) => {
  if (!lbSwipe) return;
  const dx = e.clientX - lbSwipe.x;
  const dy = e.clientY - lbSwipe.y;
  lbSwipe = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    slideBy(dx < 0 ? 1 : -1);
  }
});
lightboxInnerEl.addEventListener('pointercancel', () => { lbSwipe = null; });

document.getElementById('editToggle').onclick = async () => {
  if (editMode && !(await saveHeaderEdits())) return;
  editMode = !editMode;
  document.getElementById('editToggle').classList.toggle('active', editMode);
  document.getElementById('editToggle').textContent = editMode ? '✅' : '✏️';
  renderUsernameBar();
  render();
};
document.getElementById('addBtn').onclick = openLightboxForNew;
document.getElementById('importCardsBtn').onclick = openCloneDialog;
document.getElementById('purchaseFilterBtn').onclick = () => {
  unpurchasedOnly = !unpurchasedOnly;
  render();
};

renderUsernameBar();
loadItems(true);

