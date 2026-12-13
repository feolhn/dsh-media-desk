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

function defaultSize(s) {
  if (s.kind !== 'cover') return 22
  const longest = Math.max(...s.title.split('\n').map(line => [...line].length))
  return Math.max(1, Math.min(54, Math.floor(320 / longest)))
}

export function SlideControls({ slide, change }) {
  const cover = slide.kind === 'cover'
  const vendor = vendorOf(slide.models?.[0])
  const adjust = (field, label, base, max) => {
    const size = slide[field] ?? base
    return <span className="mz-adjust">{label}
      <button aria-label={'缩小' + label} disabled={size <= 2} onClick={() => change({ [field]: size - 2 })}>−</button>
      <button title="恢复默认字号" aria-label={'重置' + label} onClick={() => change({ [field]: undefined })}>{size}px</button>
      <button aria-label={'放大' + label} disabled={size >= max} onClick={() => change({ [field]: Math.min(max, size + 2) })}>+</button>
    </span>
  }
  return <div className="mz-controls">
    {cover && <span className="mz-adjust">
      <button aria-pressed={slide.background === 'black' || !vendor} onClick={() => change({ background: 'black' })}>石墨黑</button>
      <button aria-pressed={slide.background !== 'black' && !!vendor} disabled={!vendor} title={vendor ? '显示厂商色和标志' : '需要可识别的 models 首项'} onClick={() => change({ background: 'brand' })}>厂商色</button>
    </span>}
    {slide.title && adjust('titleSize', '标题', defaultSize(slide), cover ? 72 : 36)}
    {!cover && adjust('bodySize', '正文', slide.kind === 'quote' ? (slide.text.length > 50 ? 20 : 24) : 13, 32)}
  </div>
}

function CoverTitle({ slide }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    let size = slide.titleSize ?? defaultSize(slide)
    el.style.fontSize = size + 'px'
    // 保留手动换行，避免大字把标题挤到标签或画布外。
    while (size > 1 && (el.scrollWidth > el.clientWidth || el.scrollHeight > 344)) {
      el.style.fontSize = --size + 'px'
    }
  }, [slide])
  return <h1 ref={ref}>{slide.title}</h1>
}

export function SlideView({ slide: s }) {
  switch (s.kind) {
    case "cover": {
      const m = s.models?.[0] ? s.models[0] : undefined;
      const v = m && s.background !== 'black' ? vendorOf(m) : undefined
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
          <CoverTitle slide={s} />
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
        <TextSlide slide={s}>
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
        <TextSlide slide={s}>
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
        <TextSlide slide={s}>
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
        <TextSlide slide={s}>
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
      while (z > 0.35 && el.offsetHeight * z > b.clientHeight) {
        z = Math.round((z - 0.05) * 100) / 100;
        apply();
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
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

function TextSlide({ slide, children }) {
  const { title, sub, titleSize, bodySize } = slide
  return (
    <div className="share-card" data-slide style={{ '--body-size': bodySize ? bodySize + 'px' : undefined }}>
      <div className="share-top"><BrandMark size={18} /><span className="share-brand-cn">模志</span><span className="px share-brand">Moderu</span></div>
      {title && <div className="share-cal-title" style={{ fontSize: titleSize }}>{title}</div>}
      {sub && <p className="muted small st-sub">{sub}</p>}
      <Fit>{children}</Fit>
      <div className="share-foot plain">像追番一样，记录你在用的大模型。</div>
    </div>
  );
}
