import type { FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";

const barBase = css`
  display: flex;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--bg);
  border: 1px solid var(--border);
  gap: 1px;
`;

const barLg = css`
  height: 8px;
`;

const segIn = css`background: #71717a;`;
const segOut = css`background: #e4e4e7;`;
const segThink = css`background: #3f3f46;`;

interface TokenBarProps {
  input: number;
  output: number;
  reasoning: number;
  lg?: boolean;
}

export const TokenBar: FC<TokenBarProps> = ({ input, output, reasoning, lg }) => {
  const total = input + output + reasoning;
  const cls = cx(barBase, lg && barLg);

  if (total <= 0) return <div class={cls} />;

  return (
    <div class={cls}>
      <div class={segIn} style={{ width: `${((input / total) * 100).toFixed(2)}%` }} />
      <div class={segOut} style={{ width: `${((output / total) * 100).toFixed(2)}%` }} />
      <div class={segThink} style={{ width: `${((reasoning / total) * 100).toFixed(2)}%` }} />
    </div>
  );
};
