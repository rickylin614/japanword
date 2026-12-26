// Synchronous in <head>: apply preferences before rendering, including on legacy pages.
(() => {
  'use strict';
  const root = document.documentElement;
  const themes = new Map([
    ['light','原版・淺色'], ['dark','原版・深色'],
    ['sakura','櫻花日和'], ['indigo','深夜藍染'],
    ['paper','京都和紙'], ['coffee','喫茶黑糖'],
    ['sea','瀨戶內海'], ['plum','月下藤花'],
    ['citrus','柚子晨光'], ['ink','墨色高對比']
  ]);
  const largeKey = 'jp-large-reading';
  function restore() {
    let theme, large;
    try {
      theme = localStorage.getItem('theme');
      large = localStorage.getItem(largeKey);
    } catch { /* Private browsing can deny access. */ }
    root.dataset.theme = themes.has(theme) ? theme : 'light';
    root.toggleAttribute('data-large-reading',large === '1');
  }
  restore();

  const icon = paths => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const sun = icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>');
  const moon = icon('<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>');
  const palette = icon('<path d="M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6h2c5 0 3-12-6-12Z"/><circle cx="7" cy="12" r=".8"/><circle cx="10" cy="8" r=".8"/><circle cx="15" cy="8" r=".8"/>');
  const scenery = `<svg class="scenery" aria-hidden="true" viewBox="0 0 300 164" fill="var(--accent)">
    <circle cx="214" cy="58" r="41" fill="var(--sun)"/>
    <path opacity=".18" d="M0 120 64 80 128 115 219 93 300 65V164H0Z"/>
    <path d="M0 145Q77 115 123 45L149 45Q212 123 300 133V164H0Z" opacity=".84"/>
    <path fill="var(--panel)" d="M93 83 123 45H149L185 83 156 69 147 80 132 65 120 77 116 71Z"/>
    <path d="M0 117Q67 125 111 144T300 117V164H0Z"/>
    <path stroke="var(--panel)" stroke-width="4" stroke-linecap="round" d="M172 132h95m-42 10h65M30 115h50m-69 9h43"/>
  </svg>`;

  function mount(nav, quick = null) {
    const picker = document.createElement('button');
    picker.id = 'theme-picker';
    picker.type = 'button';
    picker.setAttribute('aria-haspopup','dialog');
    picker.innerHTML = palette + '主題';
    quick ||= document.createElement('button');
    quick.id ||= 'theme';
    quick.className = 'theme-quick';
    quick.type = 'button';
    nav.append(picker,quick);

    const dialog = document.createElement('dialog');
    dialog.className = 'theme-dialog';
    dialog.setAttribute('aria-labelledby','appearance-title');
    dialog.innerHTML = `<div class="theme-heading"><h2 id="appearance-title">閱讀外觀</h2>
      <button type="button" aria-label="關閉">${icon('<path d="m6 6 12 12M6 18 18 6"/>')}</button></div>
      <div class="theme-list" role="radiogroup" aria-label="選擇主題">
      ${[...themes].map(([id,label])=>`<label data-theme="${id}">
        <input type="radio" name="palette" value="${id}"><span class="theme-sample">${scenery}</span>
        <span>${label}</span></label>`).join('')}</div>
      <div class="theme-bottom"><label><input type="checkbox">放大教材文字</label>
      <button type="button" class="primary">完成</button></div>
      <p role="status"></p>`;
    document.body.append(dialog);
    document.querySelector('.hero-mark')?.insertAdjacentHTML('afterend',scenery);
    const large = dialog.querySelector('[type=checkbox]');
    const status = dialog.querySelector('[role=status]');
    function sync() {
      const id = root.dataset.theme;
      const dark = getComputedStyle(root).colorScheme === 'dark';
      quick.title = dark ? '切換至原版淺色' : '切換至原版深色';
      quick.setAttribute('aria-label',quick.title);
      quick.innerHTML = dark ? sun : moon;
      picker.title = '選擇主題，目前為' + themes.get(id);
      dialog.querySelector('[value="'+id+'"]').checked = true;
      large.checked = root.hasAttribute('data-large-reading');
    }
    function save(key,value) {
      sync();
      try {
        localStorage.setItem(key,value);
        status.textContent = '已儲存在此瀏覽器';
      } catch { status.textContent = '無法儲存，設定僅在本頁有效'; }
    }
    function select(id) {
      root.dataset.theme = id;
      save('theme',id);
    }
    quick.onclick = () => select(getComputedStyle(root).colorScheme === 'dark' ? 'light' : 'dark');
    picker.onclick = () => {
      dialog.showModal();
      dialog.querySelector('input:checked').focus();
    };
    dialog.onchange = ({target}) => {
      if (target === large) {
        root.toggleAttribute('data-large-reading',large.checked);
        save(largeKey,large.checked ? '1' : '0');
      } else select(target.value);
    };
    dialog.onclick = event => {
      if (event.target === dialog || event.target.closest('button')) dialog.close();
    };
    window.addEventListener('storage',({key}) => {
      if (key === 'theme' || key === largeKey || key === null) {
        restore();
        sync();
      }
    });
    window.addEventListener('pageshow',event=>{ if(event.persisted){ restore(); sync(); } });
    sync();
  }
  window.studyThemes = {mount};
})();
