import { INK } from './ink';

export interface BarItem {
  id: string;
  label: string;
  value: number;
  /** Text shown at the end of the row, e.g. «12 uds · 4 veces». */
  valueText: string;
}

/**
 * Ranked horizontal bars (largest first) with names on the left and values
 * at the right. Used for product ranking and category/supplier shares.
 */
export function BarList({ items, onSelect }: { items: BarItem[]; onSelect?: (id: string) => void }) {
  const max = Math.max(0, ...items.map((i) => i.value)) || 1;
  return (
    <ol className="space-y-1.5">
      {items.map((it, idx) => (
        <li key={it.id}>
          <button
            type="button"
            onClick={() => onSelect?.(it.id)}
            disabled={!onSelect}
            className="w-full grid grid-cols-[1.25rem_minmax(0,9rem)_1fr] sm:grid-cols-[1.25rem_minmax(0,11rem)_1fr] items-center gap-2 text-left py-0.5 rounded disabled:cursor-default active:bg-gray-50"
          >
            <span className="text-[11px] tabular-nums text-right" style={{ color: INK.muted }}>
              {idx + 1}
            </span>
            <span className="text-sm truncate" style={{ color: INK.text }} title={it.label}>
              {it.label}
            </span>
            <span className="flex items-center gap-2 min-w-0">
              <span className="flex-1 min-w-0">
                <span
                  className="block h-3.5"
                  style={{
                    width: `${Math.max(1.5, (it.value / max) * 100)}%`,
                    background: INK.series,
                    borderRadius: '0 4px 4px 0',
                  }}
                />
              </span>
              <span className="text-xs tabular-nums whitespace-nowrap" style={{ color: INK.muted }}>
                {it.valueText}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
