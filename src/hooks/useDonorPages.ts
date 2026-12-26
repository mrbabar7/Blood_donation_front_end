import { useEffect, useRef, useState } from "react";
import { createDonorPager, emptyDonorList, type DonorListState, type DonorPager, type FetchDonors } from "../utils/donorPager";

/**
 * A paged donor list (src/utils/donorPager.ts) for the screen. `key` names what is looked
 * for: another key cancels the list and starts a new one at its first page; null means
 * there is nothing to look for yet.
 */
export function useDonorPages<T extends { _id: string }>(key: string | null, fetchDonors: FetchDonors<T>) {
  const fetcher = useRef(fetchDonors);
  fetcher.current = fetchDonors;
  const [state, setState] = useState<DonorListState<T>>(emptyDonorList);
  const pager = useRef<DonorPager<T> | null>(null);
  useEffect(() => {
    setState(emptyDonorList());
    if (key === null) return;
    // The request of this key, also when the screen has moved on
    const mine = createDonorPager<T>(fetcher.current, setState);
    pager.current = mine;
    void mine.load();
    return () => {
      mine.close();
      if (pager.current === mine) pager.current = null;
    };
  }, [key]);
  const [api] = useState(() => ({
    retry: () => void pager.current?.load(),
    refresh: () => void pager.current?.load(true),
    nearEnd: () => pager.current?.nearEnd(),
    showMore: () => void pager.current?.showMore(),
    fill: async (enough: (donors: T[]) => boolean): Promise<T[] | null> => (await pager.current?.fill(enough)) ?? null,
    patch: (id: string, change: Partial<T>) => pager.current?.patch(id, change),
  }));
  return { ...state, ...api };
}
