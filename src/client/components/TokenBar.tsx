import type { FC } from "hono/jsx/dom";

interface TokenBarProps {
  input: number;
  output: number;
  reasoning: number;
  lg?: boolean;
}

export const TokenBar: FC<TokenBarProps> = ({ input, output, reasoning, lg }) => {
  const total = input + output + reasoning;
  const cls = lg ? "tok-bar lg" : "tok-bar";

  if (total <= 0) {
    return <div class={cls} />;
  }

  const pIn = ((input / total) * 100).toFixed(2);
  const pOut = ((output / total) * 100).toFixed(2);
  const pThk = ((reasoning / total) * 100).toFixed(2);

  return (
    <div class={cls}>
      <div class="tb-in" style={{ width: `${pIn}%` }} />
      <div class="tb-out" style={{ width: `${pOut}%` }} />
      <div class="tb-think" style={{ width: `${pThk}%` }} />
    </div>
  );
};
