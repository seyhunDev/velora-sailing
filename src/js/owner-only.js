// Yalnız site sahibine açık sayfa (kullanıcı 2026-11-30: "yelken ayarı şimdilik görünmesin, üzerinde çalışacağız").
// access.js'den sonra yüklenir. Sahip değilse ana sayfaya gider; giriş yapılmamışsa giriş ekranı açılır, girince yeniden bakılır.
// Sayfayı herkese açmak için: bu betiği sayfadan kaldır.
(function () {
  const H = document.documentElement;
  H.classList.add('owner-wait');
  const st = document.createElement('style');
  st.textContent = 'html.owner-wait body>*:not(.gate):not(.vboot):not(.ver-badge){visibility:hidden}';
  document.head.appendChild(st);
  function check() {
    const A = window.SailAccess;
    if (!A || !A.account()) return;                       // giriş bekleniyor
    if (A.isOwner()) H.classList.remove('owner-wait');
    else location.replace('./');
  }
  document.addEventListener('sail-access', check);
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', () => setTimeout(check, 0)) : setTimeout(check, 0);
})();
