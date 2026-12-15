import type { FC } from "hono/jsx/dom";

interface TokenBarProps {
  input: number;
  output: number;
  reasoning: number;
  lg?: boolean;
}

export const TokenBar: FC<TokenBarProps> = ({ input, output, reasoning, lg }) => {
  const total = input + output + reasoning;
  const h = lg ? "h-2.5" : "h-1.5";

  if (total <= 0) {
    return (
      <div class={`flex ${h} w-full rounded-full overflow-hidden bg-[#0E0F12] border border-[#242833]`} />
    );
  }

  const pIn = ((input / total) * 100).toFixed(2);
  const pOut = ((output / total) * 100).toFixed(2);
  const pThk = ((reasoning / total) * 100).toFixed(2);

  return (
    <div class={`flex ${h} w-full rounded-full overflow-hidden bg-[#0E0F12] border border-[#242833] gap-px`}>
      <div class="bg-sky-400" style={{ width: `${pIn}%` }} />
      <div class="bg-emerald-400" style={{ width: `${pOut}%` }} />
      <div class="bg-[#F5C451]" style={{ width: `${pThk}%` }} />
    </div>
  );
};
