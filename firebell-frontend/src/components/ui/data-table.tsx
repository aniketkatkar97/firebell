import { createColumnHelper, tableFeatures, useTable, type RowData } from '@tanstack/react-table';
import { Fragment, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

export type Column<T> = {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** CSS width, e.g. "120px". Omit for a flexible column. */
  width?: string;
  /** Rendered as the card heading below 900 px, and holds the row link above it. */
  primary?: boolean;
  /** Dropped from the mobile card. */
  hideOnCard?: boolean;
  /** For a sortable column: the `aria-sort` of its header. */
  ariaSort?: 'ascending' | 'descending' | 'none';
};

const features = tableFeatures({});

/**
 * 44 px rows, sticky header, whole row clickable through a stretched real link in the primary
 * cell. Below 900 px every row becomes a card with a label for each field.
 */
export function DataTable<T extends RowData>({
  columns,
  data,
  getRowId,
  getRowHref,
  onRowOpen,
  ariaLabel,
  rowClassName,
  renderExpanded,
}: {
  columns: Column<T>[];
  data: T[];
  getRowId: (row: T) => string;
  getRowHref?: (row: T) => string;
  /** Opens something in place (a sheet) instead of navigating. */
  onRowOpen?: (row: T) => void;
  ariaLabel: string;
  rowClassName?: (row: T) => string | undefined;
  /** Detail shown under a row, full width. Return null while the row is collapsed. */
  renderExpanded?: (row: T) => ReactNode;
}) {
  const defs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return columns.map((c) =>
      helper.display({
        id: c.id,
        header: () => c.header,
        cell: (ctx) => c.cell(ctx.row.original),
      }),
    );
  }, [columns]);
  const table = useTable({
    features,
    columns: defs,
    data,
    getRowId: (row) => getRowId(row),
  });
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const rows = table.getRowModel().rows;

  const primaryContent = (row: T, col: Column<T>) => {
    const href = getRowHref?.(row);
    const content = col.cell(row);
    if (onRowOpen) {
      return (
        <button
          type="button"
          onClick={() => onRowOpen(row)}
          className="text-left font-medium text-ink after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"
        >
          {content}
        </button>
      );
    }
    if (!href) return content;
    return (
      <Link
        to={href}
        className="font-medium text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"
      >
        {content}
      </Link>
    );
  };

  return (
    <>
      <div className="overflow-clip rounded-md border border-line bg-surface max-md:hidden">
        <table aria-label={ariaLabel} className="w-full border-collapse text-left">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const col = byId.get(header.column.id);
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={col?.ariaSort}
                      style={{ width: col?.width }}
                      className={cn(
                        'label-caps sticky top-[52px] z-10 border-b border-line-2 bg-surface-2 px-3 py-[7px] font-normal',
                        col?.align === 'right' && 'text-right',
                      )}
                    >
                      <table.FlexRender header={header} />
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => {
              const expanded = renderExpanded?.(row.original);
              return (
                <Fragment key={row.id}>
                  <tr
                    className={cn(
                      'relative border-b border-line-2 transition-colors duration-150 last:border-0 hover:bg-surface-2',
                      rowClassName?.(row.original),
                    )}
                  >
                    {row.getAllCells().map((cell) => {
                      const col = byId.get(cell.column.id);
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'h-11 px-3 py-1.5 text-ink-2',
                            col?.align === 'right' && 'text-right',
                          )}
                        >
                          {col?.primary ? (
                            primaryContent(row.original, col)
                          ) : (
                            <table.FlexRender cell={cell} />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {expanded && (
                    <tr className="border-b border-line-2 bg-surface-2 last:border-0">
                      <td colSpan={columns.length} className="px-3 py-3">
                        {expanded}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul aria-label={ariaLabel} className="grid gap-2 md:hidden">
        {data.map((row) => {
          const primary = columns.find((c) => c.primary);
          return (
            <li
              key={getRowId(row)}
              className={cn(
                'relative grid gap-1.5 rounded-md border border-line bg-surface px-3.5 py-3',
                rowClassName?.(row),
              )}
            >
              {primary && <div className="font-medium">{primaryContent(row, primary)}</div>}
              <dl className="grid gap-1 text-sm">
                {columns
                  .filter((c) => !c.primary && !c.hideOnCard)
                  .map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3">
                      <dt className="text-ink-3">{c.header}</dt>
                      <dd className="relative z-[1] min-w-0 text-right text-ink-2">
                        {c.cell(row)}
                      </dd>
                    </div>
                  ))}
              </dl>
              {renderExpanded?.(row)}
            </li>
          );
        })}
      </ul>
    </>
  );
}
