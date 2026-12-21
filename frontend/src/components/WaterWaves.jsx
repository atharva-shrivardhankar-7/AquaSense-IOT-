// Decorative animated water for banners: layered SVG waves, ripples and
// floating particles. Pure CSS animation (GPU transforms only), paused for
// users who prefer reduced motion. Hidden from screen readers.

// One wave tile is 1200 wide and repeats, so sliding it by -1200 loops seamlessly.
function wavePath(amp, y) {
  // Period 600: two full swells per banner width.
  const seg = (x) => `C${x + 100} ${y - amp} ${x + 200} ${y - amp} ${x + 300} ${y} S${x + 500} ${y + amp} ${x + 600} ${y}`;
  return `M0 ${y} ${seg(0)} ${seg(600)} ${seg(1200)} ${seg(1800)} V220 H0Z`;
}

const LAYERS = [
  { amp: 22, y: 112, cls: 'w1' },
  { amp: 26, y: 136, cls: 'w2' },
  { amp: 18, y: 160, cls: 'w3' },
  { amp: 14, y: 182, cls: 'w4' },
];

const PARTICLES = [
  [8, 9, 3], [18, 14, 2], [27, 7, 4], [36, 12, 2], [47, 10, 3], [58, 15, 2],
  [66, 8, 3], [74, 13, 2], [83, 11, 4], [91, 16, 2], [52, 6, 2], [12, 18, 3],
];

export default function WaterWaves() {
  return (
    <div className="water-waves" aria-hidden="true">
      <div className="ww-glow" />
      <svg className="ww-svg" viewBox="0 0 2400 220" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ww-g1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#22d3ee" stopOpacity="0.45" />
            <stop offset="1" stopColor="#0e7490" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="ww-g2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2dd4bf" stopOpacity="0.5" />
            <stop offset="1" stopColor="#0f766e" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="ww-g3" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#38bdf8" stopOpacity="0.55" />
            <stop offset="1" stopColor="#075985" stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="ww-g4" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5eead4" stopOpacity="0.6" />
            <stop offset="1" stopColor="#0b3b63" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        {LAYERS.map((l, i) => (
          <g key={l.cls} className={`ww-layer ${l.cls}`}>
            <path d={wavePath(l.amp, l.y)} fill={`url(#ww-g${i + 1})`} />
            <path d={wavePath(l.amp, l.y).split(' V')[0]} className="ww-crest" />
          </g>
        ))}
      </svg>
      <div className="ww-ripples">
        <span style={{ left: '72%', top: '38%' }} />
        <span style={{ left: '86%', top: '58%', animationDelay: '-2.2s' }} />
        <span style={{ left: '60%', top: '66%', animationDelay: '-4.1s' }} />
      </div>
      <div className="ww-particles">
        {PARTICLES.map(([left, dur, size], i) => (
          <span key={i} style={{ left: `${left}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${-i * 1.3}s` }} />
        ))}
      </div>
    </div>
  );
}
