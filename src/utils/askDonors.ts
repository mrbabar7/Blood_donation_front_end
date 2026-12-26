// Asks several donors for the same Unit, one request card each. Every donor has their own
// Idempotency-Key; when the answer is lost on the way, the same key is sent once more, so
// a donor is never asked twice. Pure: the API call and the key maker are passed in.
export type AskResult<C> = {
  sent: { id: string; card: C }[];
  /** Donors who were not asked, with the server's reason (null: no answer from the server). */
  failed: { id: string; code: string | null }[];
  /** The refusal of the donor limit, if it stopped the sending. */
  limited: unknown | null;
};

export async function askDonors<C>(ids: string[], send: (id: string, key: string) => Promise<C>, newKey: () => string): Promise<AskResult<C>> {
  const out: AskResult<C> = { sent: [], failed: [], limited: null };
  for (const id of [...new Set(ids)]) {
    if (out.limited) {
      out.failed.push({ id, code: "SEND_LIMIT_REACHED" });
      continue;
    }
    const key = newKey();
    try {
      let card: C;
      try {
        card = await send(id, key);
      } catch (err: any) {
        if (err?.response?.status) throw err;
        card = await send(id, key);
      }
      out.sent.push({ id, card });
    } catch (err: any) {
      const code = err?.response?.data?.code ?? null;
      if (code === "SEND_LIMIT_REACHED") out.limited = err;
      out.failed.push({ id, code });
    }
  }
  return out;
}

/** One donor for each open Unit, in order. A donor who is refused leaves their Unit open. */
export function fillUnits<C>(unitIds: string[], donorIds: string[], send: (unitId: string, donorId: string, key: string) => Promise<C>, newKey: () => string): Promise<AskResult<C>> {
  const donors = [...new Set(donorIds)].slice(0, unitIds.length);
  return askDonors(donors, (id, key) => send(unitIds[donors.indexOf(id)], id, key), newKey);
}
