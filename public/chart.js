import { h, s } from './dom.js';
import { percent } from './session.js';

const HEIGHT = 260;
const M = { top: 20, right: 52, bottom: 32, left: 44 };
const DAY = 86_400_000;

/** Line chart of success rate over time. `describe` gives the tooltip's second line. */
export function progressChart(sessions, describe) {
  const points = sessions.map((x) => ({
    time: Date.parse(x.finishedAt), value: percent(x.correct, x.total), session: x,
  }));
  const tooltip = h('div', { class: 'tooltip', role: 'status', hidden: true });
  const box = h('div', { class: 'chart' });

  function draw(width) {
    const t0 = points[0].time;
    const span = points.at(-1).time - t0;
    const plotW = width - M.left - M.right;
    const plotH = HEIGHT - M.top - M.bottom;
    const x = (t) => M.left + (span ? ((t - t0) / span) * plotW : plotW / 2);
    const y = (v) => M.top + (1 - v / 100) * plotH;

    const longSpan = span >= 5 * DAY;
    const fmt = new Intl.DateTimeFormat(undefined, longSpan
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const steps = span ? Math.max(1, Math.min(4, Math.floor(plotW / 160))) : 0;
    const ticks = Array.from({ length: steps + 1 }, (_, i) => t0 + (steps ? (span * i) / steps : 0));

    const crosshair = s('line', { class: 'crosshair', y1: M.top, y2: M.top + plotH, visibility: 'hidden' });
    const focusDot = s('circle', { class: 'dot', r: 6, visibility: 'hidden' });
    const last = points.at(-1);
    const showDots = points.length <= plotW / 16;
    let active = -1;

    const show = (i) => {
      active = i;
      const p = points[i];
      const px = x(p.time);
      crosshair.setAttribute('x1', px);
      crosshair.setAttribute('x2', px);
      focusDot.setAttribute('cx', px);
      focusDot.setAttribute('cy', y(p.value));
      for (const el of [crosshair, focusDot]) el.setAttribute('visibility', 'visible');
      tooltip.replaceChildren(
        h('strong', null, `${p.value}%`), ` ${p.session.correct} / ${p.session.total}`,
        h('div', null, describe(p.session)));
      tooltip.hidden = false;
      const half = tooltip.offsetWidth / 2;
      tooltip.style.left = `${Math.min(Math.max(px, half), width - half)}px`;
      const above = y(p.value) - tooltip.offsetHeight - 14;
      tooltip.style.top = `${above >= 0 ? above : y(p.value) + 14}px`;
    };
    const hide = () => {
      active = -1;
      tooltip.hidden = true;
      for (const el of [crosshair, focusDot]) el.setAttribute('visibility', 'hidden');
    };
    const nearest = (event) => {
      const px = event.clientX - box.getBoundingClientRect().left;
      let best = 0;
      points.forEach((p, i) => {
        if (Math.abs(x(p.time) - px) < Math.abs(x(points[best].time) - px)) best = i;
      });
      show(best);
    };

    const svg = s('svg', {
      width, height: HEIGHT, tabindex: 0, role: 'img',
      'aria-label': `Success rate over ${points.length} sessions, latest ${last.value}%. Use the arrow keys to read each session.`,
      onpointermove: nearest, onpointerdown: nearest, onpointerleave: hide,
      onfocus: () => active < 0 && show(points.length - 1), onblur: hide,
      onkeydown: (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        show(Math.min(Math.max(active + step, 0), points.length - 1));
      },
    },
      [0, 25, 50, 75, 100].map((v) => [
        s('line', { class: 'grid', x1: M.left, x2: M.left + plotW, y1: y(v), y2: y(v) }),
        s('text', { class: 'tick', x: M.left - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${v}%`),
      ]).flat(),
      ticks.map((t, i) => s('text', {
        class: 'tick', x: x(t), y: HEIGHT - 8,
        'text-anchor': steps && i === 0 ? 'start' : 'middle',
      }, fmt.format(t))),
      crosshair,
      s('polyline', { class: 'line', points: points.map((p) => `${x(p.time)},${y(p.value)}`).join(' ') }),
      (showDots ? points : [last]).map((p) => s('circle', { class: 'dot', r: 4.5, cx: x(p.time), cy: y(p.value) })),
      focusDot,
      s('text', { class: 'end-label', x: x(last.time) + 10, y: y(last.value) + 4 }, `${last.value}%`),
    );
    hide();
    box.replaceChildren(svg, tooltip);
  }

  let drawn = 0;
  new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width);
    if (width && width !== drawn) draw((drawn = width));
  }).observe(box);
  return box;
}
