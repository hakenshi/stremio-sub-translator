import type { FC } from "hono/jsx/dom";

interface TokenBarProps {
  input: number;
  output: number;
  reasoning: number;
  lg?: boolean;
}

export const TokenBar: FC<TokenBarProps> = ({ input, output, reasoning, lg }) => {
  const total = input + output + reasoning;
  const h = lg ? "h-2" : "h-1.5";

  if (total <= 0) {
    return <div class={`flex ${h} w-full rounded-full overflow-hidden bg-zinc-950 border border-zinc-800`} />;
  }

  const pIn = ((input / total) * 100).toFixed(2);
  const pOut = ((output / total) * 100).toFixed(2);
  const pThk = ((reasoning / total) * 100).toFixed(2);

  return (
    <div class={`flex ${h} w-full rounded-full overflow-hidden bg-zinc-950 border border-zinc-800 gap-px`}>
      <div class="bg-zinc-500" style={{ width: `${pIn}%` }} />
      <div class="bg-zinc-200" style={{ width: `${pOut}%` }} />
      <div class="bg-zinc-700" style={{ width: `${pThk}%` }} />
    </div>
  );
};
