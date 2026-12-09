// Fixed shopping-budget estimate; recorded KRW amounts take precedence.
function formatBangkokPrice(value) {
  let text = String(value ?? '').trim();
  if (!text) return '가격 미기재';
  // 대만 달러(NT$)는 1 NT$ ≈ ₩40 기준으로 100원 단위 반올림해 한화를 덧붙입니다.
  if (/NT\$/i.test(text) && !text.includes('₩')) {
    const n = '[\\d,]+(?:\\.\\d+)?';
    const twd = new RegExp(`NT\\$\\s*(${n}(?:\\s*[~–-]\\s*${n})?)`, 'gi');
    return text.replace(twd, (m, r) => {
      const nums = r.replace(/,/g, '').split(/\s*[~–-]\s*/).map(Number);
      const krw = nums.map(v => Math.max(100, Math.round(v * 40 / 100) * 100).toLocaleString('ko-KR'));
      const sep = /~/.test(r) ? '~' : '–';
      return `${m} (약 ₩${krw.join(sep)})`;
    });
  }
  const number = '[\\d,]+(?:\\.\\d+)?';
  const range = `${number}(?:\\s*[~–-]\\s*${number})?`;
  const wonPattern = new RegExp(`(?:₩\\s*(${range})(천|만)?(?:\\s*원)?|(${range})(천|만)?\\s*원)`);
  const won = text.match(wonPattern);
  const pretty = n => Number(n).toLocaleString('ko-KR');
  const amount = s => s.replace(/,/g, '').split(/\s*[~–-]\s*/).map(Number);
  const recorded = won ? amount(won[1] || won[3]).map(n => n * ((won[2] || won[4]) === '천' ? 1000 : (won[2] || won[4]) === '만' ? 10000 : 1)) : null;
  if (won) text = text.replace(won[0], '').replace(/약\s*(?=[()])/g, '').replace(/\(\s*약?\s*\)/g, '').trim();
  text = text.replace(/^\((฿[^)]+)\)$/, '$1');
  const bahtPattern = new RegExp(`(?:약\\s*)?(?:฿\\s*(${range})|(${range})\\s*(?:바트|밧|THB))`, 'gi');
  if (/^(?:약\s*)?[\d,]+(?:\s*[~–-]\s*[\d,]+)?$/.test(text)) text += '바트';
  let count = 0;
  text = text.replace(bahtPattern, (_, prefix, suffix) => {
    const baht = amount(prefix || suffix);
    const krw = count++ === 0 && recorded ? recorded : baht.map(n => Math.round(n * 40 / 100) * 100);
    return `฿${baht.map(pretty).join('–')} (약 ₩${krw.map(pretty).join('–')})`;
  });
  if (!count) return String(value).trim();
  return text.replace(/\s+/g, ' ').trim();
}
if (typeof module !== 'undefined') module.exports = { formatBangkokPrice };
