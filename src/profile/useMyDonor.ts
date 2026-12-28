import { useCallback, useEffect, useRef, useState } from "react";
import { donorApi } from "../api/donor";
import type { MyDonor } from "./donorDetails";

type Answer = { status: "loading" | "failed" | "unregistered" } | { status: "registered"; donor: MyDonor };

/** The person's own donor profile. A failed request is never "not a donor". */
export function useMyDonor(): Answer & { reload: () => void } {
  const [answer, setAnswer] = useState<Answer>({ status: "loading" });
  const live = useRef(true);
  const reload = useCallback(() => {
    setAnswer({ status: "loading" });
    donorApi
      .checkStatus({ fresh: true })
      .then((res): Answer => (res.data.registered ? { status: "registered", donor: res.data.donor } : { status: "unregistered" }))
      .catch((): Answer => ({ status: "failed" }))
      .then((next) => live.current && setAnswer(next));
  }, []);
  useEffect(() => {
    live.current = true;
    reload();
    return () => {
      live.current = false;
    };
  }, [reload]);
  return { ...answer, reload };
}
