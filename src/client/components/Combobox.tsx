import { useEffect, useMemo, useRef, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Check, ChevronsUpDown, Plus, Search, X } from "lucide";
import { Icon } from "./Icon";

export interface ComboboxOption {
  value: string;
  label: string;
  group?: string;
  badge?: string;
  hint?: string;
}

interface ComboboxProps {
  value: string;
  options: ComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCustom?: boolean;
  searchable?: boolean;
  maxWidth?: string;
}

const rootCls = css`
  position: relative;
  width: 100%;
`;

const triggerCls = css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-deep);
  color: var(--ink);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease;
  &:hover {
    border-color: var(--border-hi);
  }
`;

const triggerOpen = css`
  border-color: var(--accent);
  background: var(--surface);
`;

const triggerText = css`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
`;

const popoverCls = css`
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 60;
  border-radius: 10px;
  border: 1px solid var(--border-hi);
  background: var(--surface);
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.78);
  overflow: hidden;
`;

const searchBar = css`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 11px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-deep);
`;

const searchInput = css`
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  outline: none;
  &::placeholder {
    color: var(--subtle);
  }
`;

const listBox = css`
  max-height: 276px;
  overflow-y: auto;
  padding: 5px;
`;

const groupLabel = css`
  padding: 8px 9px 4px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--subtle);
`;

const optBtn = css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-soft);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background 90ms ease, color 90ms ease;
`;

const optActive = css`
  background: var(--elevated);
  color: var(--ink);
`;

const optSelected = css`
  color: var(--ink);
  font-weight: 500;
`;

const badgeCls = css`
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 500;
  flex-shrink: 0;
`;

const groupTag = css`
  font-size: 12px;
  color: var(--subtle);
  flex-shrink: 0;
`;

export const Combobox: FC<ComboboxProps> = ({
  value,
  options,
  onChange,
  placeholder = "Selecionar...",
  searchPlaceholder = "Filtrar ou digitar...",
  emptyText = "Nenhuma opção encontrada",
  allowCustom = false,
  searchable = true,
  maxWidth,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.group && o.group.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  const trimmedQuery = query.trim();
  const exactExists = useMemo(
    () =>
      Boolean(trimmedQuery) &&
      options.some((o) => o.value.toLowerCase() === trimmedQuery.toLowerCase()),
    [options, trimmedQuery]
  );

  const showCustomRow = allowCustom && Boolean(trimmedQuery) && !exactExists;

  const { groupedSections, flatItems } = useMemo(() => {
    const hasGroups = filtered.some((o) => Boolean(o.group));
    const sections: Array<{ group: string; items: Array<{ opt: ComboboxOption; idx: number }> }> = [];
    const flat: Array<{ kind: "option"; opt: ComboboxOption } | { kind: "custom"; val: string }> = [];

    if (!hasGroups) {
      const items = filtered.map((opt, idx) => {
        flat.push({ kind: "option", opt });
        return { opt, idx };
      });
      sections.push({ group: "", items });
    } else {
      const map = new Map<string, ComboboxOption[]>();
      for (const opt of filtered) {
        const g = opt.group || "Outros";
        const arr = map.get(g) ?? [];
        arr.push(opt);
        map.set(g, arr);
      }
      for (const [group, opts] of map.entries()) {
        const items = opts.map((opt) => {
          const idx = flat.length;
          flat.push({ kind: "option", opt });
          return { opt, idx };
        });
        sections.push({ group, items });
      }
    }

    if (showCustomRow) {
      flat.push({ kind: "custom", val: trimmedQuery });
    }
    return { groupedSections: sections, flatItems: flat };
  }, [filtered, showCustomRow, trimmedQuery]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const selIdx = options.findIndex((o) => o.value === value);
    setHighlightIdx(selIdx >= 0 ? selIdx : 0);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-idx="${highlightIdx}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightIdx, open]);

  const pickValue = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
  };

  const handleKeyNav = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatItems.length > 0) setHighlightIdx((i) => (i + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatItems.length > 0)
        setHighlightIdx((i) => (i - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = flatItems[highlightIdx];
      if (!target) return;
      pickValue(target.kind === "option" ? target.opt.value : target.val);
    }
  };

  const showSearch = searchable && (options.length > 6 || allowCustom);

  return (
    <div ref={wrapRef} class={rootCls} style={maxWidth ? { maxWidth } : undefined}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        class={cx(triggerCls, open && triggerOpen)}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setOpen(true);
          } else if (open) {
            handleKeyNav(e);
          }
        }}
      >
        <span class={triggerText}>
          {selectedOption ? (
            <>
              {selectedOption.group && <span class={groupTag}>{selectedOption.group} /</span>}
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {selectedOption.label}
              </span>
              {selectedOption.badge && <span class={badgeCls}>{selectedOption.badge}</span>}
            </>
          ) : value ? (
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {value}
            </span>
          ) : (
            <span style={{ color: "var(--subtle)" }}>{placeholder}</span>
          )}
        </span>
        <span style={{ color: "var(--subtle)", display: "grid", placeItems: "center", flexShrink: 0 }}>
          <Icon icon={ChevronsUpDown} size={14} />
        </span>
      </button>

      {open && (
        <div class={popoverCls}>
          {showSearch && (
            <div class={searchBar}>
              <span style={{ color: "var(--subtle)", display: "grid", placeItems: "center" }}>
                <Icon icon={Search} size={13} />
              </span>
              <input
                ref={inputRef}
                class={searchInput}
                value={query}
                placeholder={searchPlaceholder}
                onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
                onKeyDown={handleKeyNav}
                autocomplete="off"
              />
              {query && (
                <button
                  type="button"
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "var(--subtle)",
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                    padding: "2px",
                  }}
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                >
                  <Icon icon={X} size={13} />
                </button>
              )}
            </div>
          )}

          <div ref={listRef} class={listBox} role="listbox">
            {flatItems.length === 0 ? (
              <div style={{ padding: "18px 10px", textAlign: "center", fontSize: "12.5px", color: "var(--subtle)" }}>
                {emptyText}
              </div>
            ) : (
              <>
                {groupedSections.map((sec) => (
                  <div key={sec.group || "__all"}>
                    {sec.group && <div class={groupLabel}>{sec.group}</div>}
                    {sec.items.map(({ opt, idx }) => {
                      const isSel = opt.value === value;
                      const isHl = idx === highlightIdx;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSel}
                          data-idx={idx}
                          class={cx(optBtn, isHl && optActive, isSel && optSelected)}
                          onMouseEnter={() => setHighlightIdx(idx)}
                          onClick={() => pickValue(opt.value)}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              minWidth: 0,
                              flex: 1,
                            }}
                          >
                            <span
                              style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {opt.label}
                            </span>
                            {opt.badge && <span class={badgeCls}>{opt.badge}</span>}
                          </span>
                          {isSel && (
                            <span style={{ color: "var(--accent)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                              <Icon icon={Check} size={14} strokeWidth={2.4} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}

                {showCustomRow && (
                  <button
                    type="button"
                    role="option"
                    data-idx={filtered.length}
                    class={cx(optBtn, highlightIdx === filtered.length && optActive)}
                    style={{
                      marginTop: filtered.length > 0 ? "4px" : "0",
                      borderTop: filtered.length > 0 ? "1px solid var(--border)" : "0",
                      borderRadius: filtered.length > 0 ? "0 0 6px 6px" : "6px",
                      color: "var(--accent)",
                    }}
                    onMouseEnter={() => setHighlightIdx(filtered.length)}
                    onClick={() => pickValue(trimmedQuery)}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
                      <Icon icon={Plus} size={13} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        Usar “{trimmedQuery}”
                      </span>
                    </span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
