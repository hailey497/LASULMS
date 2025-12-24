
(function(){
  function ensureContainer(){
    let c = document.getElementById('toastContainer');
    if (c) return c;
    c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    document.body.appendChild(c);
    return c;
  }

  window.showToast = function(message, type = 'error', timeout = 4200){
    try{
      const container = ensureContainer();
      const toast = document.createElement('div');
      toast.className = 'toast ' + (type || 'error');
      toast.innerHTML = `
        <div class="toast-icon">${type === 'success' ? '✓' : type === 'info' ? 'i' : '!'}</div>
        <div class="toast-msg"></div>
        <div class="toast-close">×</div>
      `;
      toast.querySelector('.toast-msg').textContent = message;
      container.appendChild(toast);
      requestAnimationFrame(() => toast.classList.add('show'));
      toast.querySelector('.toast-close').addEventListener('click', ()=>{ toast.classList.remove('show'); setTimeout(()=>toast.remove(),220); });
      if (timeout>0) setTimeout(()=>{ toast.classList.remove('show'); setTimeout(()=>toast.remove(),220); }, timeout);
      return toast;
    } catch(e){ console.error('showToast failed', e); }
  };
})();
