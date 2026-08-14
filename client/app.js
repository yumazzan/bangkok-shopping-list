const STORE_META = {
  all:      { label:'전체', icon:'▦', bg:'rgba(255,255,255,0.9)', fg:'#161616' },
  watsons:  { label:'왓슨스', icon:'💊', bg:'#fde3ec', fg:'#c22a70' },
  bigc:     { label:'빅씨마트', icon:'🛒', bg:'#dcf5e3', fg:'#1f8a4c' },
  cvs:      { label:'편의점', icon:'🏪', bg:'#dbe9fe', fg:'#2f5fd6' },
  market:   { label:'시장·기념품샵', icon:'🎁', bg:'#ffe7c7', fg:'#b8620b' },
  dept:     { label:'백화점', icon:'🏬', bg:'#ece1fb', fg:'#7440d6' },
};

const params = new URLSearchParams(window.location.search);
const username = (params.get('user') || '').trim();
if (!username) {
  window.location.href = 'index.html';
}
const userLabelEl = document.getElementById('userLabel');
userLabelEl.textContent = username + '님의 목록  ·  ';
const backLink = document.createElement('a');
backLink.href = 'index.html';
backLink.textContent = '다른 이름으로 열기';
userLabelEl.appendChild(backLink);
userLabelEl.appendChild(document.createTextNode('  ·  '));
const renameBtn = document.createElement('button');
renameBtn.className = 'linklike';
renameBtn.textContent = '이름 변경';
renameBtn.onclick = renameUser;
userLabelEl.appendChild(renameBtn);

let items = [];
let currentTab = 'all';
let editMode = false;
let editingId = null;
let newDraft = null;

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

async function loadItems() {
  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items`));
    if (!res.ok) throw new Error('load failed');
    items = await res.json();
  } catch (e) {
    showToast('불러오기에 실패했어. 서버가 깨어나는 중일 수 있어 (최대 1분).');
    items = [];
  }
  render();
}

function counts() {
  const c = { all: items.length };
  Object.keys(STORE_META).forEach(k => { if (k !== 'all') c[k] = 0; });
  items.forEach(it => { c[it.store] = (c[it.store] || 0) + 1; });
  return c;
}

function renderTabs() {
  const c = counts();
  const tabsEl = document.getElementById('tabs');
  tabsEl.innerHTML = '';
  Object.keys(STORE_META).forEach(key => {
    const meta = STORE_META[key];
    const active = currentTab === key;
    const div = document.createElement('div');
    div.className = 'tab';
    if (key === 'all') {
      div.style.background = active ? '#161616' : '#f4f4f4';
      div.style.color = active ? '#fff' : '#555';
    } else {
      div.style.background = active ? meta.fg : meta.bg;
      div.style.color = active ? '#fff' : meta.fg;
    }
    div.innerHTML = `<span>${meta.icon}</span><span>${meta.label}</span><span class="n">${c[key] || 0}</span>`;
    div.onclick = () => { currentTab = key; render(); };
    tabsEl.appendChild(div);
  });
}

function escapeHTML(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function escapeAttr(s) { return (s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

function editorCardHTML(item, isNew) {
  const storeOptions = Object.keys(STORE_META).filter(k => k !== 'all').map(k =>
    `<option value="${k}" ${item.store === k ? 'selected' : ''}>${STORE_META[k].label}</option>`
  ).join('');
  return `
    <div class="thumb" id="thumb-${item.id}">
      ${item.img ? `<img src="${item.img}" alt="">` : ''}
    </div>
    <div class="editform">
      <div class="filepick">
        <input type="file" accept="image/*" id="file-${item.id}">
      </div>
      <label>매장</label>
      <select id="store-${item.id}">${storeOptions}</select>
      <label>상품명</label>
      <input type="text" id="name-${item.id}" value="${escapeAttr(item.name)}">
      <div class="row">
        <div>
          <label>가격</label>
          <input type="text" id="price-${item.id}" value="${escapeAttr(item.price)}">
        </div>
      </div>
      <label>메모</label>
      <textarea id="note-${item.id}">${escapeHTML(item.note)}</textarea>
      <div class="formbtns">
        <button class="btn primary" onclick="saveEdit('${item.id}')">저장</button>
        ${isNew ? `<button class="btn" onclick="cancelNew()">취소</button>`
                : `<button class="btn" onclick="cancelEdit()">취소</button>`}
      </div>
    </div>
  `;
}

function viewCardHTML(item) {
  const meta = STORE_META[item.store] || { label: item.store, icon: '', bg: '#eee', fg: '#333' };
  return `
    <img src="${item.img}" alt="">
    <span class="tag" style="background:${meta.bg}; color:${meta.fg};">${meta.icon} ${meta.label}</span>
    ${editMode ? `<div class="editbar">
      <button class="editbtn" onclick="event.stopPropagation(); startEdit('${item.id}')" title="수정">✏️</button>
      <button class="editbtn" onclick="event.stopPropagation(); deleteItem('${item.id}')" title="삭제">🗑️</button>
    </div>` : ''}
    <div class="overlay">
      <div class="name">${escapeHTML(item.name)}</div>
      <div class="price">${escapeHTML(item.price)}</div>
      <div class="note">${escapeHTML(item.note)}</div>
    </div>
  `;
}

function render() {
  renderTabs();
  const grid = document.getElementById('grid');
  const emptyMsg = document.getElementById('emptyMsg');
  grid.innerHTML = '';

  document.getElementById('addBtn').style.display = editMode ? 'inline-block' : 'none';

  let list = currentTab === 'all' ? items.slice() : items.filter(it => it.store === currentTab);

  if (newDraft && (currentTab === 'all' || currentTab === newDraft.store)) {
    const div = document.createElement('div');
    div.className = 'card editing';
    div.innerHTML = editorCardHTML(newDraft, true);
    grid.appendChild(div);
  }

  if (list.length === 0 && !newDraft) {
    emptyMsg.style.display = 'block';
  } else {
    emptyMsg.style.display = 'none';
  }

  list.forEach(item => {
    const div = document.createElement('div');
    if (item.id === editingId) {
      div.className = 'card editing';
      div.innerHTML = editorCardHTML(item, false);
    } else {
      div.className = 'card view';
      div.innerHTML = viewCardHTML(item);
      div.onclick = () => openLightbox(item.id);
    }
    grid.appendChild(div);
  });

  if (newDraft) wireFilePicker(newDraft.id);
  if (editingId) wireFilePicker(editingId);
}

function wireFilePicker(id) {
  const input = document.getElementById(`file-${id}`);
  if (!input) return;
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const thumb = document.getElementById(`thumb-${id}`);
      thumb.innerHTML = `<img src="${ev.target.result}" alt="">`;
      thumb.dataset.img = ev.target.result;
    };
    reader.readAsDataURL(file);
  };
}

function startEdit(id) { editingId = id; newDraft = null; render(); }
function cancelEdit() { editingId = null; render(); }

async function saveEdit(id) {
  const store = document.getElementById(`store-${id}`).value;
  const name = document.getElementById(`name-${id}`).value.trim();
  const price = document.getElementById(`price-${id}`).value.trim();
  const note = document.getElementById(`note-${id}`).value.trim();
  const thumb = document.getElementById(`thumb-${id}`);
  const img = thumb.dataset.img;

  if (!name) { showToast('상품명을 입력해줘.'); return; }

  if (newDraft && newDraft.id === id) {
    try {
      const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store, name, price, note, img: img || '' }),
      });
      if (!res.ok) throw new Error('save failed');
      newDraft = null;
      await loadItems();
    } catch (e) {
      showToast('저장에 실패했어. 다시 시도해줘.');
    }
    return;
  }

  const body = { store, name, price, note };
  if (img) body.img = img;
  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items/${id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('save failed');
    editingId = null;
    await loadItems();
  } catch (e) {
    showToast('저장에 실패했어. 다시 시도해줘.');
  }
}

async function deleteItem(id) {
  if (!confirm('이 항목을 삭제할까?')) return;
  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/items/${id}`), { method: 'DELETE' });
    if (!res.ok) throw new Error('delete failed');
    await loadItems();
  } catch (e) {
    showToast('삭제에 실패했어. 다시 시도해줘.');
  }
}

async function renameUser() {
  const next = prompt('새 이름을 입력해줘', username);
  if (next === null) return;
  const newUsername = next.trim();
  if (!newUsername) { showToast('이름을 입력해줘.'); return; }
  if (newUsername.length > 40) { showToast('이름이 너무 길어요.'); return; }
  if (newUsername === username) return;

  try {
    const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(username)}/rename`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newUsername }),
    });
    if (res.status === 409) {
      showToast('이미 사용 중인 이름이에요. 다른 이름으로 해줘.');
      return;
    }
    if (!res.ok) throw new Error('rename failed');
    window.location.href = 'list.html?user=' + encodeURIComponent(newUsername);
  } catch (e) {
    showToast('이름 변경에 실패했어. 다시 시도해줘.');
  }
}

function startAdd() {
  const id = 'draft-' + Date.now();
  newDraft = { id, store: currentTab === 'all' ? 'watsons' : currentTab, name: '', price: '', note: '', img: '' };
  editingId = null;
  render();
}
function cancelNew() { newDraft = null; render(); }

function openLightbox(id) {
  const item = items.find(it => it.id === id);
  if (!item) return;
  const meta = STORE_META[item.store] || { label: item.store, icon: '', bg: '#eee', fg: '#333' };
  document.getElementById('lightbox-img').src = item.img;
  document.getElementById('lightbox-name').textContent = item.name;
  document.getElementById('lightbox-price').textContent = item.price;
  document.getElementById('lightbox-note').textContent = item.note;
  const tag = document.getElementById('lightbox-tag');
  tag.textContent = `${meta.icon} ${meta.label}`;
  tag.style.background = meta.bg;
  tag.style.color = meta.fg;
  document.getElementById('lightbox').classList.add('show');
}
function closeLightbox() { document.getElementById('lightbox').classList.remove('show'); }
document.getElementById('lightbox').onclick = closeLightbox;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

document.getElementById('editToggle').onclick = () => {
  editMode = !editMode;
  document.getElementById('editToggle').classList.toggle('active', editMode);
  document.getElementById('editToggle').textContent = editMode ? '✅' : '✏️';
  editingId = null;
  newDraft = null;
  render();
};
document.getElementById('addBtn').onclick = startAdd;

loadItems();
