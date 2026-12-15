import type { FC } from "hono/jsx/dom";
import type { IconNode } from "lucide";

interface IconProps {
  icon: IconNode;
  size?: number;
  strokeWidth?: number;
  class?: string;
}

export const Icon: FC<IconProps> = ({
  icon,
  size = 16,
  strokeWidth = 1.8,
  class: className = "",
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width={strokeWidth}
    stroke-linecap="round"
    stroke-linejoin="round"
    class={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    {icon.map(([Tag, attrs], idx) => {
      const Elem = Tag as any;
      return <Elem key={idx} {...attrs} />;
    })}
  </svg>
);
