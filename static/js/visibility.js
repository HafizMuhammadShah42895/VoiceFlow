/* Pause visual status motion when the workspace is hidden. */
(function () {
  function update() { document.documentElement.classList.toggle('view-hidden', document.hidden); }
  document.addEventListener('visibilitychange', update);
  update();
})();
