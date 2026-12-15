import { css, keyframes } from "hono/jsx/dom/css";

export const pulseAnim = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
`;

export const spinAnim = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

export const globalStyles = css`
  :-hono-global {
    :root {
      color-scheme: dark;
      --bg: #0b0a09;
      --bg-deep: #070606;
      --surface: #121110;
      --elevated: #1a1816;
      --hover: #23201d;
      --border: #262320;
      --border-hi: #3a3630;
      --ink: #f2efe9;
      --ink-soft: #d9d3c9;
      --muted: #9c958b;
      --subtle: #6d675e;
      --accent: #c9a86a;
      --accent-soft: rgba(201, 168, 106, 0.14);
      --ok: #5e9474;
      --err: #be5a5a;
      --err-text: #df9090;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      scrollbar-width: thin;
      scrollbar-color: #2b2824 transparent;
    }

    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--ink);
      font-family: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-feature-settings: "cv02", "cv03", "cv04", "cv11";
      font-size: 14px;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }

    a { color: inherit; text-decoration: none; }
    button, input, select { font-family: inherit; }

    button:focus-visible,
    input:focus-visible,
    select:focus-visible,
    a:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
      }
    }
  }
`;

export const numCls = css`
  font-variant-numeric: tabular-nums;
`;

export const spinCls = css`
  animation: ${spinAnim} 1s linear infinite;
`;

export const dotCls = css`
  width: 6px;
  height: 6px;
  border-radius: 999px;
  display: inline-block;
  flex-shrink: 0;
  background: var(--subtle);
`;

export const dotDone = css`
  background: var(--ok);
`;

export const dotRunning = css`
  background: var(--accent);
  animation: ${pulseAnim} 1.4s ease-in-out infinite;
`;

export const dotErr = css`
  background: var(--err);
`;

export const btnBase = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
  &:hover {
    color: var(--ink);
    background: var(--elevated);
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

export const btnPrimary = css`
  background: var(--ink);
  color: var(--bg);
  font-weight: 600;
  &:hover {
    background: #ffffff;
    color: var(--bg);
  }
`;

export const btnSecondary = css`
  background: var(--elevated);
  border-color: var(--border);
  color: var(--ink-soft);
  &:hover {
    background: var(--hover);
    border-color: var(--border-hi);
    color: var(--ink);
  }
`;

export const btnDanger = css`
  background: rgba(190, 90, 90, 0.12);
  border-color: rgba(190, 90, 90, 0.32);
  color: var(--err-text);
  &:hover {
    background: rgba(190, 90, 90, 0.22);
    border-color: rgba(190, 90, 90, 0.5);
    color: #fff2f2;
  }
`;

export const segTrack = css`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--border);
`;

export const segItem = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 11px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 110ms ease, color 110ms ease;
  &:hover {
    color: var(--ink);
  }
`;

export const segItemActive = css`
  background: var(--hover);
  color: var(--ink);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
`;

export const iconBtn = css`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
  &:hover {
    background: var(--elevated);
    border-color: var(--border);
    color: var(--ink);
  }
`;

export const fieldCls = css`
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-deep);
  color: var(--ink);
  font-size: 13.5px;
  outline: none;
  transition: border-color 120ms ease, background 120ms ease;
  &:hover {
    border-color: var(--border-hi);
  }
  &:focus {
    border-color: var(--accent);
    background: var(--surface);
  }
  &::placeholder {
    color: var(--subtle);
  }
`;

export const selectCls = css`
  appearance: none;
  padding-right: 34px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239c958b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 11px center;
  cursor: pointer;
`;

export const emptyBox = css`
  border: 1px dashed var(--border-hi);
  border-radius: 14px;
  padding: 64px 24px;
  text-align: center;
  color: var(--muted);
  background: rgba(18, 17, 16, 0.5);
`;

/* Legacy aliases kept tidy for smooth imports */
export const pillBtn = btnBase;
export const pillBtnActive = btnPrimary;
export const pillBtnSecondary = btnSecondary;
export const pillBtnDanger = btnDanger;
