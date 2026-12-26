// Light/dark switch. index.html applies the saved choice before the page is
// drawn; with no saved choice, the app follows the system setting.
import { s } from './dom.js';

const button = document.getElementById('theme');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

const ICONS = {
  light: () => [
    s('circle', { cx: 12, cy: 12, r: 4 }),
    s('path', { d: 'M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4' })],
  dark: () => [s('path', { d: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z' })],
};

const current = () => root.dataset.theme ?? (systemDark.matches ? 'dark' : 'light');
const other = () => (current() === 'dark' ? 'light' : 'dark');

function update() {
  const label = `Switch to ${other()} mode`;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.replaceChildren(s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ICONS[other()]()));
}

button.addEventListener('click', () => {
  root.dataset.theme = other();
  localStorage.setItem('kana.theme', root.dataset.theme);
  update();
});
// Keep focus where it was, so Space still flips the card after a mouse click here.
button.addEventListener('mousedown', (e) => e.preventDefault());
systemDark.addEventListener('change', update);
update();
