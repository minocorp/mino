import { useVirtualizer } from "@tanstack/react-virtual";
import { cn } from "cn";
import { ChevronRight, FileText, Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@mino/ui/components/input-group";
import { Spinner } from "@mino/ui/components/spinner";
import { loadFileList, setFilterWanted, useFileList, useFiles, viewFile } from "@/entities/session";
import { fileName } from "@/shared/lib/path";
import { minoStore } from "@/shared/model/store";
import { FilePath } from "@/shared/ui/FilePath";
import { PanelNote } from "@/shared/ui/PanelNote";
import { describeFailure } from "../lib/failure";
import { buildTree, type FileRow, matchRows, treeRows } from "../model/fileRows";

const ROW_HEIGHT = 32;
const INDENT = 14;
const EDGE_PADDING = 8;
const NO_PATHS: string[] = [];

export function FileBrowser({
  item,
  query,
  version,
  isActive,
}: {
  item: InboxItem;
  query: string;
  version: string;
  isActive: boolean;
}) {
  const list = useFileList(item);
  const [failure, setFailure] = useState<string | null>(null);
  const [openFolders, setOpenFolders] = useState<ReadonlySet<string>>(new Set());
  const [cursor, setCursor] = useState({ query, index: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const isFilterWanted = useFiles((s) => s.isFilterWanted);
  const listId = useId();

  const paths = list?.paths ?? NO_PATHS;
  const isFiltering = query.trim() !== "";
  const tree = useMemo(() => buildTree(paths), [paths]);
  const rows = useMemo(
    () => (isFiltering ? matchRows(paths, query) : treeRows(tree, openFolders)),
    [isFiltering, paths, query, tree, openFolders],
  );
  const selected = !isFiltering ? -1 : cursor.query === query ? Math.min(cursor.index, rows.length - 1) : 0;

  useEffect(() => {
    if (!isActive) return;
    let isStale = false;
    loadFileList(item)
      .then(() => !isStale && setFailure(null))
      .catch((error) => !isStale && setFailure(describeFailure(error)));
    return () => {
      isStale = true;
    };
  }, [item.host, item.session.id, version, isActive]);

  useEffect(() => {
    if (!isActive || !isFilterWanted) return;
    inputRef.current?.focus();
    setFilterWanted(false);
  }, [isActive, isFilterWanted]);

  const activate = (row: FileRow) => {
    if (row.kind === "folder") setOpenFolders((folders) => folders.symmetricDifference(new Set([row.path])));
    else viewFile(row.path);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || !isFiltering) return;
    if (event.key === "ArrowDown") setCursor({ query, index: Math.min(selected + 1, rows.length - 1) });
    else if (event.key === "ArrowUp") setCursor({ query, index: Math.max(selected - 1, 0) });
    else if (event.key === "Enter" && rows[selected]) activate(rows[selected]);
    else if (event.key === "Escape") minoStore.getState().showFileList();
    else return;
    event.preventDefault();
  };

  return (
    <>
      <div className="shrink-0 border-b border-border p-1.5">
        <InputGroup>
          <InputGroupInput
            ref={inputRef}
            role="combobox"
            aria-label="Filter files"
            aria-expanded={isFiltering}
            aria-controls={listId}
            aria-activedescendant={rows[selected] && `${listId}-${selected}`}
            data-testid="files-filter"
            value={query}
            onChange={(event) => minoStore.getState().showFileList(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Filter files…"
          />
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
        </InputGroup>
      </div>
      {rows.length > 0 && (
        <FileRows id={listId} rows={rows} selected={selected} isFiltering={isFiltering} onActivate={activate} />
      )}
      {rows.length === 0 && (
        <PanelNote>
          {failure ?? (item.isOffline ? "This computer is offline" : list ? "No files" : <Spinner />)}
        </PanelNote>
      )}
      {list?.is_truncated && (
        <div className="shrink-0 border-t border-border px-3 py-2 text-xs text-muted-foreground">
          Showing the first {list.paths.length.toLocaleString("en")} files
        </div>
      )}
    </>
  );
}

function FileRows({
  id,
  rows,
  selected,
  isFiltering,
  onActivate,
}: {
  id: string;
  rows: FileRow[];
  selected: number;
  isFiltering: boolean;
  onActivate: (row: FileRow) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => rows[index].path,
    estimateSize: () => ROW_HEIGHT,
    overscan: 16,
  });

  useEffect(() => {
    if (selected >= 0) virtualizer.scrollToIndex(selected);
  }, [selected]);

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-1.5">
      <div
        id={id}
        role={isFiltering ? "listbox" : "tree"}
        aria-label="Files"
        className="relative"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map(({ index, key, start }) => {
          const row = rows[index];
          return (
            <button
              key={key}
              type="button"
              id={`${id}-${index}`}
              title={row.path}
              {...(row.kind === "match"
                ? { role: "option", "aria-selected": index === selected, "data-selected": index === selected }
                : { role: "treeitem", "aria-level": row.depth + 1 })}
              aria-expanded={row.kind === "folder" ? row.isOpen : undefined}
              onClick={() => onActivate(row)}
              className="row absolute inset-x-0 top-0 gap-1.5 pr-2"
              style={{
                height: ROW_HEIGHT,
                transform: `translateY(${start}px)`,
                paddingLeft: EDGE_PADDING + (row.kind === "match" ? 0 : row.depth * INDENT),
              }}
            >
              <RowContent row={row} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RowContent({ row }: { row: FileRow }) {
  if (row.kind === "match") return <FilePath path={row.path} />;
  return (
    <>
      <span className="flex size-3.5 shrink-0 items-center justify-center text-subtle-foreground">
        {row.kind === "folder" ? (
          <ChevronRight className={cn("size-3 transition-transform", row.isOpen && "rotate-90")} />
        ) : (
          <FileText className="size-3.5" />
        )}
      </span>
      <span className="truncate">{fileName(row.path)}</span>
    </>
  );
}
