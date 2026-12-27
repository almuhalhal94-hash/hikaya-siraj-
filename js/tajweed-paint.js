// تلوين مواضع أحكام التجويد في الكلمة المكتوبة: cols = [[الحكم، من حرف، إلى حرف]…]
export function paintWord(el, word, cols, rules) {
  el.textContent = '';
  let at = 0;
  for (const [c, a, b] of [...cols].sort((x, y) => x[1] - y[1])) {
    if (a < at) continue;
    if (a > at) el.append(word.slice(at, a));
    const s = document.createElement('span'); s.className = 'tj-c'; s.style.color = rules[c].color; s.textContent = word.slice(a, b);
    el.append(s); at = b;
  }
  if (at < word.length) el.append(word.slice(at));
}
