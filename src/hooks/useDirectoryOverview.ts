import { useEffect, useRef, useState } from "react";
import { directoryApi, OrgType } from "../api/directory";

export const DIRECTORY_TYPES: OrgType[] = ["bloodbanks", "hospitals", "ambulances", "ngos"];

export type DirectoryHit = { _id: string; name: string; address?: string; type: OrgType };

// Non-blocking "N listed" counts for the four category cards. The cards render
// immediately; `null` means "not loaded yet" (or failed) and is never a reason to hide
// or disable navigation.
export function useDirectoryCounts(): Record<OrgType, number> | null {
  const [counts, setCounts] = useState<Record<OrgType, number> | null>(null);
  useEffect(() => {
    let alive = true;
    directoryApi
      .counts()
      .then((res) => {
        if (alive && res.data?.data) setCounts(res.data.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return counts;
}

const SEARCH_PER_TYPE = 5;

// "Search all" box: debounced, server-side, at most 5 hits per category. A response
// that arrives after the text changed again is dropped, so results never mix queries.
export function useDirectorySearch(query: string): { results: DirectoryHit[]; searching: boolean } {
  const text = query.trim();
  const [results, setResults] = useState<DirectoryHit[]>([]);
  const [searching, setSearching] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    if (!text) {
      setResults([]);
      setSearching(false);
      return;
    }
    setResults([]);
    setSearching(true);
    const timer = setTimeout(() => {
      Promise.all(
        DIRECTORY_TYPES.map((ty) =>
          directoryApi
            .list(ty, { limit: SEARCH_PER_TYPE, search: text })
            .then((res) => ((res.data.data ?? []) as Omit<DirectoryHit, "type">[]).map((e) => ({ ...e, type: ty })))
            .catch(() => [] as DirectoryHit[])
        )
      ).then((groups) => {
        if (id !== reqId.current) return;
        setResults(groups.flat());
        setSearching(false);
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [text]);

  return { results, searching };
}
