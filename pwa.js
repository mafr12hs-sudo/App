(() => {
  'use strict';
  let installEvent = null;
  const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const button = () => document.getElementById('sf-install-button');
  const help = () => document.getElementById('sf-install-help');
  const renderInstall = () => {
    const b = button(), h = help();
    if (!b || !h) return;
    if (installed()) {
      b.textContent = 'Aplicativo instalado';
      b.disabled = true;
      h.textContent = 'Você está usando a versão instalada da Sayford Gestão.';
    } else {
      b.disabled = false;
      b.textContent = 'Instalar aplicativo';
      h.textContent = installEvent
        ? 'Instale a Sayford Gestão na tela inicial deste dispositivo.'
        : 'No Android: abra o menu do Chrome e escolha Instalar app ou Adicionar à tela inicial. No iPhone: Safari → Compartilhar → Adicionar à Tela de Início.';
    }
  };
  const renderStatus = () => {
    const state = window.EC?.status?.() || { kind: 'waiting', label: 'Conectando', detail: 'Aguarde o carregamento da conta.' };
    const b = document.getElementById('sf-sync-indicator'), h = document.getElementById('sf-cloud-status');
    if (b) {
      b.textContent = state.label;
      b.dataset.state = state.kind;
      b.title = state.detail;
      b.disabled = !window.app;
    }
    if (h) h.textContent = state.detail;
  };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installEvent = event;
    renderInstall();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    renderInstall();
  });
  window.addEventListener('sf-sync-state', renderStatus);
  window.addEventListener('online', renderStatus);
  window.addEventListener('offline', renderStatus);
  document.addEventListener('visibilitychange', renderStatus);
  const boot = () => {
    button()?.addEventListener('click', async () => {
      if (installEvent) {
        const event = installEvent;
        installEvent = null;
        try { await event.prompt(); await event.userChoice; } catch (_) { /* browser may have already dismissed the prompt */ }
        renderInstall();
      } else {
        help()?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        help()?.focus();
      }
    });
    document.getElementById('sf-sync-indicator')?.addEventListener('click', () => window.app?.navigate('config'));
    renderInstall();
    renderStatus();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(err => console.warn('[Sayford PWA] Instalação indisponível', err.message));
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
