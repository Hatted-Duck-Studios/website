(() => {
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
