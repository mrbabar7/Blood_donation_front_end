const T = (globalThis.__t ??= {});
export const seekerApi = {
  nearbyDonors(params, signal) {
    const t0 = performance.now();
    (T.netStarts ??= []).push(t0);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        (T.netDone ??= []).push(performance.now());
        resolve({ data: { donors: [{ _id: "net1" }, { _id: "net2" }], pagination: { hasMore: false, nextCursor: null } } });
      }, T.netDelay ?? 0);
      signal?.addEventListener("abort", () => { clearTimeout(timer); (T.netAborted ??= []).push(performance.now()); reject(new Error("aborted")); });
    });
  },
};
