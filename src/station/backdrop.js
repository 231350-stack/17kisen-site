// ─────────────────────────────────────────────
// 駅のページの背景：大きく描いた1本の路線（丸が駅、太い線が線路）
// となりの駅へ移るときは、進む向きへ流れて消え、反対側から入ってくる。下へ読むと、少し遅れてついてくる（マウスの画面だけ）
// ─────────────────────────────────────────────
import './backdrop.css';

const TOUCH = matchMedia('(pointer: coarse), (max-width: 720px)').matches;

export function mountBackdrop(page) {
  const bg = document.createElement('div');
  bg.className = 'backdrop';
  bg.setAttribute('aria-hidden', 'true');
  // 絵は1画面ぶん。指で送る画面では、ページのはじめと終わりに1枚ずつ置いて、ページと一緒に動かす（backdrop.css）
  bg.innerHTML = '<div><i></i><i></i><i></i><i></i></div>'.repeat(TOUCH ? 2 : 1);
  document.body.prepend(bg);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  roll(bg, page);
  if (!TOUCH) follow(bg);
}

// ページにつく is-leaving / is-entering（main.js の go）に合わせて動かす
function roll(bg, page) {
  new MutationObserver((records) => {
    bg.style.setProperty('--dir', getComputedStyle(page).getPropertyValue('--dir').trim() || '1');
    // ページは「出る→入る」を同じ瞬間に切り替えるので、記録から「入る」があったかを見る
    const entered = records.some((r) => (r.oldValue || '').includes('is-entering'));
    if (page.classList.contains('is-leaving')) bg.classList.add('is-out');
    else if (entered || bg.classList.contains('is-out')) {
      bg.classList.remove('is-out');
      bg.classList.add('is-in');
      void bg.offsetWidth;
      bg.classList.remove('is-in');
    }
  }).observe(page, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
}

function follow(bg) {
  let cur = scrollY;
  let raf = 0;
  const tick = () => {
    cur += (scrollY - cur) * 0.1;
    if (Math.abs(scrollY - cur) < 0.5) cur = scrollY;
    bg.style.setProperty('--sy', cur.toFixed(1));
    raf = cur === scrollY ? 0 : requestAnimationFrame(tick);
  };
  addEventListener('scroll', () => (raf ||= requestAnimationFrame(tick)), { passive: true });
}
