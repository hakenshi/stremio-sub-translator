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
      --bg: #09090b;
      --surface: #111113;
      --elevated: #18181b;
      --hover: #222226;
      --border: #27272a;
      --border-hi: #3f3f46;
      --ink: #f4f4f5;
      --muted: #a1a1aa;
      --subtle: #71717a;
      --ok: #4b8b6b;
      --err: #b94a4a;
      --err-text: #dc8a8a;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      scrollbar-width: thin;
      scrollbar-color: #27272a transparent;
    }

    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--ink);
      font-family: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    a { color: inherit; text-decoration: none; }
    button, input, select { font-family: inherit; }
    button:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible {
      outline: 2px solid #d4d4d8;
      outline-offset: 2px;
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
  width: 7px;
  height: 7px;
  border-radius: 999px;
  display: inline-block;
  flex-shrink: 0;
  background: #52525b;
`;

export const dotDone = css`
  background: var(--ok);
`;

export const dotRunning = css`
  background: #e4e4e7;
  animation: ${pulseAnim} 1.2s ease-in-out infinite;
`;

export const dotErr = css`
  background: var(--err);
`;

export const pillBtn = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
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
`;

export const pillBtnActive = css`
  background: var(--ink);
  color: var(--bg);
  &:hover {
    background: #ffffff;
    color: var(--bg);
  }
`;

export const pillBtnSecondary = css`
  background: var(--elevated);
  border-color: var(--border);
  color: var(--ink);
  &:hover {
    background: var(--hover);
    border-color: var(--border-hi);
  }
`;

export const pillBtnDanger = css`
  background: rgba(185, 74, 74, 0.14);
  border-color: rgba(185, 74, 74, 0.35);
  color: #e5a3a3;
  &:hover {
    background: rgba(185, 74, 74, 0.24);
    color: #ffffff;
  }
`;

export const iconBtn = css`
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--muted);
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
  &:hover {
    background: var(--elevated);
    color: var(--ink);
  }
`;

export const fieldCls = css`
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--ink);
  font-size: 13.5px;
  outline: none;
  &:focus {
    border-color: #71717a;
  }
`;

export const emptyBox = css`
  border: 1px dashed var(--border);
  border-radius: 16px;
  padding: 56px 24px;
  text-align: center;
  color: var(--subtle);
`;
