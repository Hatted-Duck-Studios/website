(() => {
  if (!['/press-kit','/press-kit/'].includes(location.pathname)) return;
  const page = document.getElementById('lost');
  page.textContent = '';
  page.appendChild(document.getElementById('missing').content.cloneNode(true));
  page.className = '';
  const zero = document.getElementById('zero');
  zero.onclick = () => {
    if (zero.classList.contains('changed')) {
      location.assign('/archive/');
      return;
    }
    zero.classList.add('changed');
    zero.textContent = 'Ø';
    zero.setAttribute('aria-label','Ø');
  };
})();
