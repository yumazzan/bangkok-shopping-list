// 닉네임마다 고유 번호(10자리)를 만들어 주소에 붙이는 도우미
(function () {
  const MAP_KEY = 'bkk-code-map';
  async function codeFor(name) {
    const data = new TextEncoder().encode('bkk-list:' + name);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).slice(0, 5)
      .map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  function readMap() {
    try { return JSON.parse(localStorage.getItem(MAP_KEY) || '{}'); } catch (e) { return {}; }
  }
  function remember(code, name) {
    const map = readMap(); map[code] = name;
    try { localStorage.setItem(MAP_KEY, JSON.stringify(map)); } catch (e) {}
  }
  function lookup(code) { return readMap()[code] || ''; }
  window.BKK = { codeFor, remember, lookup };
})();
