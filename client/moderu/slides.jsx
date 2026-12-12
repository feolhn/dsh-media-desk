import React, { useLayoutEffect, useRef } from 'react'
import { BrandMark, logos } from './brand.jsx'

const brands = [
  [/deepseek|深度求索|^dsh/i, 'deepseek'], [/claude|anthropic/i, 'anthropic'],
  [/kimi|moonshot|月之暗面/i, 'moonshot-ai'], [/gpt|openai|codex/i, 'openai'],
  [/grok|xai/i, 'xai'], [/gemini|google|谷歌/i, 'google'],
  [/glm|智谱|z-ai/i, 'z-ai'], [/qwen|通义|阿里/i, 'alibaba'],
  [/minimax/i, 'minimax'], [/mimo|小米/i, 'xiaomi'], [/混元|腾讯|hunyuan/i, 'tencent']
]
const vendorOf = name => brands.find(([pattern]) => pattern.test(name))?.[1]

function ModelChip({ refName, label }) {
  const vendor = vendorOf(refName)
  return <span className="st-chip" data-vendor={vendor}>
    {vendor && <img width="16" height="16" src={logos[vendor]} alt="" />}
    <b>{label || refName}</b>
  </span>
}

export function SlideView({ slide: s }) {
  switch (s.kind) {
    case "cover": {
      const m = s.models?.[0] ? s.models[0] : undefined;
      const v = m ? vendorOf(m) : undefined;
      // 字号跟着最长的一行走，保证每行不折
      const longest = Math.max(...s.title.split("\n").map((l) => [...l].length));
      return (
        <div className="st-poster" data-slide data-vendor={v}>
          {v && (
            <img
              className="st-poster-mark"
              src={logos[v]}
              alt=""
            />
          )}
          {s.kicker && <span className="st-poster-kicker">{s.kicker}</span>}
          <h1 style={{ fontSize: Math.min(54, Math.floor(320 / longest)) }}>
            {s.title}
          </h1>
          <div className="st-poster-pill">
            {(s.sub ?? m) && <span>{s.sub ?? m}</span>}
            <span className="st-poster-pill-brand">
              <BrandMark size={11} />
              模志 <span className="px">Moderu</span>
            </span>
          </div>
        </div>
      );
    }
    case "list":
      return (
        <TextSlide title={s.title} sub={s.sub}>
          <div className="st-list">
            {s.items.slice(0, 6).map((it, i) => (
              <div key={i} className="st-item">
                <div className="st-item-head">
                  {it.model ? (
                    <ModelChip refName={it.model} label={it.label} />
                  ) : (
                    <b>{it.label}</b>
                  )}
                  {it.meta && <span className="muted small">{it.meta}</span>}
                </div>
                <p>{it.text}</p>
              </div>
            ))}
          </div>
        </TextSlide>
      );
    case "table":
      return (
        <TextSlide title={s.title} sub={s.sub}>
          <table className="st-table">
            <thead>
              <tr>
                {s.columns.slice(0, 4).map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.rows.slice(0, 8).map((r, i) => (
                <tr key={i}>
                  {r.slice(0, 4).map((cell, j) => (
                    <td key={j}>
                      {j === 0 && vendorOf(cell) ? (
                        <ModelChip refName={cell} />
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TextSlide>
      );
    case "timeline":
      return (
        <TextSlide title={s.title} sub={s.sub}>
          <ol className="st-timeline">
            {s.items.slice(0, 8).map((it, i) => (
              <li key={i}>
                <span className="num st-date">
                  {it.date.replace(/-/g, ".")}
                </span>
                <div>
                  {it.model ? (
                    <ModelChip refName={it.model} label={it.label} />
                  ) : (
                    <b>{it.label}</b>
                  )}
                  {it.text && <p>{it.text}</p>}
                </div>
              </li>
            ))}
          </ol>
        </TextSlide>
      );
    case "quote":
      return (
        <TextSlide title={s.title}>
          <blockquote
            className={`st-quote ${s.text.length > 50 ? "long" : ""}`}
          >
            <p>{s.text}</p>
            {s.by && <cite>— {s.by}</cite>}
          </blockquote>
        </TextSlide>
      );
  }
}

function Fit({ children }) {
  const box = useRef(null);
  const inner = useRef(null);
  useLayoutEffect(() => {
    const b = box.current;
    const el = inner.current;
    if (!b || !el) return;
    const fit = () => {
      let z = 1;
      const apply = () => {
        el.style.width = `${100 / z}%`;
        el.style.transform = z === 1 ? "" : `scale(${z})`;
      };
      apply();
      while (z > 0.7 && el.offsetHeight * z > b.clientHeight) {
        z = Math.round((z - 0.05) * 100) / 100;
        apply();
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.firstElementChild ?? el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="st-body">
      <div ref={inner} className="st-fit">
        {children}
      </div>
    </div>
  );
}

function TextSlide({ title, sub, children }) {
  return (
    <div className="share-card" data-slide>
      <div className="share-top"><BrandMark size={18} /><span className="share-brand-cn">模志</span><span className="px share-brand">Moderu</span></div>
      {title && <div className="share-cal-title">{title}</div>}
      {sub && <p className="muted small st-sub">{sub}</p>}
      <Fit>{children}</Fit>
      <div className="share-foot plain">像追番一样，记录你在用的大模型。</div>
    </div>
  );
}
