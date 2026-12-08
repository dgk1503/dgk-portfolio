'use client';
import { CSSProperties, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import Lenis from 'lenis';
import { createWormhole } from './Wormhole';
import { projects } from './projects';
import { DWELLS, INTERLUDES, TOTAL_VH, arcAt, clamp, dwellP, smooth } from './journey';

const Chars = ({ text, offset = 0 }: { text: string; offset?: number }) => (
  <>
    {Array.from(text).map((c, i) => (
      <span className="ch" aria-hidden="true" key={i} style={{ '--i': i + offset } as CSSProperties}>
        {c === ' ' ? ' ' : c}
      </span>
    ))}
  </>
);

const TICKS = [
  { label: 'Intro', range: [0, 0.1], at: 0 },
  { label: projects[0].name, range: [0.1, 0.275], at: dwellP(0) },
  { label: projects[1].name, range: [0.275, 0.46], at: dwellP(1) },
  { label: projects[2].name, range: [0.46, 0.65], at: dwellP(2) },
  { label: 'Contact', range: [0.65, 1], at: 1 },
] as const;

export default function Portfolio() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const loader = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [count, setCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [chapter, setChapter] = useState(-1); // -1 intro, 0..2 projects, 3 contact
  const [details, setDetails] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);

  const jump = (p: number, duration = 2.6) => {
    setMenu(false);
    const lenis = lenisRef.current;
    if (lenis) lenis.scrollTo(clamp(p) * lenis.limit, { duration, lock: false });
  };

  useEffect(() => {
    const el = root.current!;
    const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const qa = (s: string) => Array.from(el.querySelectorAll<HTMLElement>(s));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const forceHigh = new URLSearchParams(location.search).has('hq');
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);

    let alive = true;
    const lenis = new Lenis({ duration: 1.25, smoothWheel: !reduce, wheelMultiplier: 0.9 });
    lenis.stop();
    lenisRef.current = lenis;

    const hero = q('.hero');
    const inters = qa('.interlude');
    const overlays = qa('.project-overlay');
    const footer = q('.footer-scene');
    const wash = q('.wash');
    const depthEl = q('.depth-value');
    const percentEl = q('.percent-value');
    const tickFills = qa('.tick i');
    const tickBtns = qa('.tick');
    const labelEl = q('.hud-label');
    let lastLabel = '';
    const cursor = q('.cursor');
    const cursorLabel = q('.cursor-label');

    const state = { target: 0, p: 0, vel: 0, intro: reduce ? 1 : 0 };
    let chap = -2;
    let lastDepth = '';
    let lastPercent = '';

    /* ---------------- cursor + magnetic ---------------- */
    let setCursorX: (v: number) => void = () => {};
    let setCursorY: (v: number) => void = () => {};
    const cleanups: (() => void)[] = [];
    if (fine) {
      document.documentElement.classList.add('has-cursor');
      setCursorX = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3' });
      setCursorY = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3' });
      const move = (e: PointerEvent) => {
        setCursorX(e.clientX);
        setCursorY(e.clientY);
        if (!cursor.classList.contains('on')) cursor.classList.add('on');
        if (cursor.dataset.mode !== 'explore') {
          const t = e.target as HTMLElement;
          cursor.dataset.mode = t.closest && t.closest('a, button, [data-mag]') ? 'link' : 'idle';
        }
      };
      window.addEventListener('pointermove', move, { passive: true });
      cleanups.push(() => window.removeEventListener('pointermove', move));
      qa('[data-mag]').forEach((m) => {
        const mx = gsap.quickTo(m, 'x', { duration: 0.5, ease: 'power3' });
        const my = gsap.quickTo(m, 'y', { duration: 0.5, ease: 'power3' });
        const onMove = (e: PointerEvent) => {
          const r = m.getBoundingClientRect();
          mx((e.clientX - (r.left + r.width / 2)) * 0.3);
          my((e.clientY - (r.top + r.height / 2)) * 0.4);
        };
        const onLeave = () => { mx(0); my(0); };
        m.addEventListener('pointermove', onMove);
        m.addEventListener('pointerleave', onLeave);
        cleanups.push(() => { m.removeEventListener('pointermove', onMove); m.removeEventListener('pointerleave', onLeave); });
      });
    }

    /* ---------------- preloader ---------------- */
    const counter = { value: 0 };
    const initial = gsap.to(counter, { value: 86, duration: 2.6, ease: 'power2.out', onUpdate: () => setCount(Math.floor(counter.value)) });
    let scene: ReturnType<typeof createWormhole> | undefined;
    const finish = () => {
      if (!alive) return;
      initial.kill();
      gsap.to(counter, {
        value: 100, duration: 0.8, ease: 'power1.inOut', onUpdate: () => setCount(Math.floor(counter.value)),
        onComplete: () => {
          if (!alive) return;
          gsap.to(loader.current, {
            yPercent: -100, duration: 1.3, delay: 0.3, ease: 'power4.inOut',
            onStart: () => { if (alive) { setLoaded(true); } },
            onComplete: () => {
              if (!alive) return;
              loader.current && (loader.current.style.display = 'none');
              lenis.start();
            },
          });
          if (!reduce) gsap.to(state, { intro: 1, duration: 3.4, delay: 0.5, ease: 'expo.out' });
        },
      });
    };
    try {
      scene = createWormhole(canvas.current!, {
        reduce, forceHigh,
        onHover: (i) => {
          if (!fine) return;
          cursor.dataset.mode = i >= 0 ? 'explore' : 'idle';
          cursorLabel.textContent = i >= 0 ? 'About' : '';
        },
        onSelect: (i) => setDetails(i),
      });
      scene.ready.then(() => document.fonts.ready).then(finish).catch(() => { if (alive) setError(true); finish(); });
    } catch {
      setError(true);
      finish();
    }

    /* ---------------- per-frame DOM driven by progress ---------------- */
    const apply = (p: number, arc: number) => {
      const h = smooth(0, 0.05, p);
      hero.style.opacity = String(1 - h);
      hero.style.transform = `translate3d(0,${-h * 70}px,0) scale(${1 + h * 0.05})`;
      hero.style.visibility = h >= 1 ? 'hidden' : 'visible';

      INTERLUDES.forEach((it, i) => {
        const t = clamp((p - it.range[0]) / (it.range[1] - it.range[0]));
        const node = inters[i];
        const vis = t > 0 && t < 1;
        node.style.visibility = vis ? 'visible' : 'hidden';
        if (!vis) return;
        node.style.opacity = String(smooth(0, 0.3, t) * (1 - smooth(0.62, 0.98, t)));
        node.style.transform = `scale(${0.55 + t * 1.2})`;
      });

      let current = -1;
      overlays.forEach((node, i) => {
        const [d0, d1] = DWELLS[i];
        const show = smooth(d0 - 0.035, d0 + 0.012, p) * (1 - smooth(d1 - 0.025, d1 + 0.01, p));
        node.style.setProperty('--show', show.toFixed(3));
        node.style.visibility = show > 0.001 ? 'visible' : 'hidden';
        if (show > 0.5) current = i;
      });
      const washAmt = smooth(0.885, 0.935, p);
      wash.style.opacity = String(washAmt);
      const f = smooth(0.925, 0.975, p);
      footer.style.setProperty('--show', f.toFixed(3));
      footer.style.visibility = f > 0 ? 'visible' : 'hidden';
      (footer as HTMLElement & { inert: boolean }).inert = f < 0.5;
      if (f > 0.5) current = 3;

      if (current !== chap) { chap = current; setChapter(current); }
      const lbl = current >= 0 && current < 3 ? `0${current + 1} — ${projects[current].name}` : current === 3 || p > 0.93 ? 'Arrival' : p < 0.045 ? 'Introduction' : 'In transit';
      if (lbl !== lastLabel) { lastLabel = lbl; labelEl.textContent = lbl; }
      TICKS.forEach((t, i) => tickBtns[i].classList.toggle('current', p >= t.range[0] && (p < t.range[1] || i === TICKS.length - 1)));

      const depth = String(Math.round(arc * 2.4)).padStart(4, '0');
      if (depth !== lastDepth) { lastDepth = depth; depthEl.textContent = depth; }
      const pc = String(Math.round(p * 100)).padStart(3, '0');
      if (pc !== lastPercent) { lastPercent = pc; percentEl.textContent = pc; }
      TICKS.forEach((t, i) => tickFills[i].style.setProperty('--fill', clamp((p - t.range[0]) / (t.range[1] - t.range[0])).toFixed(3)));
    };

    const tick = (time: number, deltaTime: number) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000));
      lenis.raf(time * 1000);
      state.target = lenis.limit > 0 ? clamp(lenis.scroll / lenis.limit) : 0;
      const prev = state.p;
      state.p = reduce ? state.target : state.p + (state.target - state.p) * (1 - Math.exp(-dt * 7));
      const raw = Math.abs(state.p - prev) / dt;
      state.vel += (clamp(raw / 0.32) - state.vel) * (1 - Math.exp(-dt * 5));
      const arc = arcAt(state.p);
      apply(state.p, arc);
      scene?.render({ p: state.p, arc, vel: state.vel, time, dt, intro: state.intro });
    };
    gsap.ticker.add(tick);

    return () => {
      alive = false;
      initial.kill();
      gsap.killTweensOf(counter);
      gsap.killTweensOf(state);
      gsap.killTweensOf(loader.current);
      gsap.ticker.remove(tick);
      cleanups.forEach((c) => c());
      document.documentElement.classList.remove('has-cursor');
      lenis.destroy();
      scene?.dispose();
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (details !== null) {
      if (!dialog.open) dialog.showModal();
      lenisRef.current?.stop();
      document.documentElement.classList.remove('has-cursor');
    } else {
      if (dialog.open) dialog.close();
      if (loaded) lenisRef.current?.start();
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) document.documentElement.classList.add('has-cursor');
    }
  }, [details, loaded]);

  useEffect(() => {
    const c = root.current?.querySelector<HTMLElement>('.cursor');
    if (c) { c.dataset.mode = 'idle'; const l = c.querySelector('.cursor-label'); if (l) l.textContent = ''; }
  }, [menu, details]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const open = details !== null ? projects[details] : null;

  return (
    <main ref={root} className={`${loaded ? 'is-loaded' : ''} ${menu ? 'menu-open' : ''}`} style={{ '--accent': open?.accent ?? '#fff' } as CSSProperties}>
      <a className="skip" href="#contact">Skip to contact</a>
      <div ref={canvas} className="universe" aria-hidden="true" />

      <div className="preloader" ref={loader} role="status" aria-label={`Loading portfolio ${count} percent`}>
        <span className="wordmark">dgk<span className="period">.</span></span>
        <div className="loading-number">{String(count).padStart(3, '0')}<span>%</span></div>
        <div className="loading-bottom"><span>Entering the experience</span><span>Please hold</span></div>
        <div className="loading-line" style={{ transform: `scaleX(${count / 100})` }} />
      </div>

      <header className={loaded ? 'header ready' : 'header'}>
        <button className="wordmark" data-mag onClick={() => jump(0, 3.2)} aria-label="dgk — back to start">dgk<span className="period">.</span></button>
        <span className="header-caption">Independent developer</span>
        <button className="menu-toggle" data-mag onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="index-panel">
          {menu ? 'Close' : 'Index'}
          <span className={menu ? 'menu-icon open' : 'menu-icon'}><i /><i /></span>
        </button>
      </header>

      <nav id="index-panel" className={menu ? 'index-panel open' : 'index-panel'} aria-label="Project index" inert={!menu} data-ui>
        <ol>
          <li><button onClick={() => jump(0, 3)}><span className="n">00</span><span className="t">Introduction</span><span className="c">Start</span></button></li>
          {projects.map((p, i) => (
            <li key={p.name}><button onClick={() => jump(dwellP(i), 3)}><span className="n">0{i + 1}</span><span className="t">{p.name}</span><span className="c">{p.category.split(' · ')[0]}</span></button></li>
          ))}
          <li><button onClick={() => jump(1, 3.6)}><span className="n">04</span><span className="t">Get in touch</span><span className="c">Contact</span></button></li>
        </ol>
      </nav>

      <section className="hero" aria-label="Introduction">
        <div className="hero-kicker fx-in"><span className="small-cross">+</span> Selected work / dgk</div>
        <h1 aria-label="Independent by design.">
          <span className="line"><span className="word"><Chars text="Independent" /></span></span>
          <span className="line serif"><span className="word"><Chars text="by design." offset={4} /></span></span>
        </h1>
        <div className="hero-bottom fx-in">
          <p>I build digital things.<br />Come a little closer.</p>
          <button onClick={() => jump(dwellP(0), 4)} className="enter-button" data-mag>Scroll to explore <span className="scroll-glyph" /></button>
        </div>
        <span className="hero-side fx-in">Thoughtfully made. Freely explored.</span>
      </section>

      {INTERLUDES.map((it, i) => (
        <div className="interlude" key={i} aria-hidden="true">
          <p dangerouslySetInnerHTML={{ __html: it.text }} />
          <span className="mono">{it.next}</span>
        </div>
      ))}

      {projects.map((p, i) => (
        <section key={p.name} className="project-overlay" style={{ '--accent': p.accent } as CSSProperties} aria-label={p.name} aria-hidden={chapter !== i} inert={chapter !== i}>
          <span className="ghost-number" aria-hidden="true">0{i + 1}</span>
          <div className="p-copy">
            <div className="p-meta fx" style={{ '--d': 0 } as CSSProperties}><span className="idx">0{i + 1} / 03</span><span className="eyebrow">{p.category}</span></div>
            <h2 className="p-title" aria-label={p.name}>
              {p.name.split(' ').map((w, wi, arr) => (
                <span className="word" key={wi}><Chars text={w} offset={wi ? arr[0].length + 1 : 0} /></span>
              ))}
            </h2>
            <p className="p-note fx" style={{ '--d': 0.5 } as CSSProperties}>{p.note}</p>
            <div className="p-actions fx" style={{ '--d': 0.7 } as CSSProperties}>
              <a className="btn btn-solid" data-mag href={p.url} target="_blank" rel="noopener noreferrer"><span>Open site</span><span className="arrow">↗</span></a>
              <button className="btn btn-ghost" data-mag onClick={() => setDetails(i)}><span>About</span><span className="arrow">+</span></button>
            </div>
          </div>
          <div className="p-foot fx" style={{ '--d': 0.9 } as CSSProperties}><span className="live"><i /> Live</span><span>{p.host}</span></div>
        </section>
      ))}

      <div className="wash" aria-hidden="true" />

      <section className="footer-scene" id="contact" aria-label="Contact">
        <span className="eyebrow fx" style={{ '--d': 0 } as CSSProperties}>The next thing starts with a conversation</span>
        <h2 className="fx" style={{ '--d': 0.15 } as CSSProperties}>Make something<br /><em>worth exploring.</em></h2>
        <a className="email fx" data-mag style={{ '--d': 0.3 } as CSSProperties} href="mailto:dgkbusiness1503@gmail.com"><span>dgkbusiness1503@gmail.com</span><span className="arrow">↗</span></a>
        <div className="footer-links fx" style={{ '--d': 0.45 } as CSSProperties}>
          <a href="https://github.com/dgk1503/" target="_blank" rel="noopener noreferrer" data-mag>GitHub ↗</a>
          <button onClick={() => jump(0, 4.2)} data-mag>Back to the beginning ↑</button>
        </div>
        <div className="marquee" aria-hidden="true"><div>{[0, 1, 2, 3].map((k) => <span key={k}>Open Cafe <b>✦</b> Vault <b>✦</b> VSync <b>✦</b> </span>)}</div></div>
        <footer>
          <span>© {new Date().getFullYear()} dgk</span>
          <p>“Stay curious. Keep making.”</p>
          <span>Designed to be explored</span>
        </footer>
      </section>

      <div className="hud" data-ui>
        <span className="hud-label">Introduction</span>
        <div className="ticks">
          {TICKS.map((t, i) => (
            <button key={t.label} className="tick" aria-label={`Go to ${t.label}`} onClick={() => jump(t.at, 3)}><i /></button>
          ))}
        </div>
        <span className="hud-right"><span className="hud-depth">Depth <span className="depth-value">0000</span> m</span><span className="hud-pct"><span className="percent-value">000</span>/100</span></span>
      </div>

      {error && (
        <div className="render-error" role="alert">
          The 3D experience could not fully load. <button onClick={() => window.location.reload()}>Retry</button>
        </div>
      )}

      <ul className="sr-only" aria-label="Projects">
        {projects.map((p) => <li key={p.name}><a href={p.url}>{p.name} — {p.description}</a></li>)}
      </ul>

      <div className="cursor" data-mode="idle" aria-hidden="true"><span className="cursor-label" /></div>
      <div className="scroll-track" style={{ height: `${TOTAL_VH}vh` }} aria-hidden="true" />

      <dialog ref={dialogRef} onClose={() => setDetails(null)} onCancel={() => setDetails(null)} onClick={(e) => { if (e.target === dialogRef.current) setDetails(null); }} style={{ '--accent': open?.accent ?? '#fff' } as CSSProperties} aria-label={open ? `${open.name} details` : 'Project details'}>
        {open && (
          <div className="details-inner">
            <button className="close-details" onClick={() => setDetails(null)} autoFocus aria-label="Close project details">Close ×</button>
            <div className="details-media"><img src={open.image} alt={`${open.name} homepage`} /></div>
            <div className="details-copy">
              <span className="eyebrow">{open.category}</span>
              <h2>{open.name}</h2>
              <p>{open.description}</p>
              <a className="btn btn-solid" href={open.url} target="_blank" rel="noopener noreferrer"><span>Visit website</span><span className="arrow">↗</span></a>
            </div>
          </div>
        )}
      </dialog>
    </main>
  );
}
