// Copyright (c) 2025 SquareBrowser Contributors
document.querySelector('.theme').addEventListener('click', () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('sb-theme', root.dataset.theme); } catch (e) { /* private mode */ }
});
