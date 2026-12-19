// Minimal stand-in for the parts of @reduxjs/toolkit that donorSearchSlice uses, with the
// same semantics that matter here: pending -> fulfilled/rejected actions with meta.requestId,
// abort() => rejected action with meta.aborted (and no fulfilled), `condition`, rejectWithValue.
let n = 0;
const creator = (type) => Object.assign((payload, meta) => ({ type, payload, meta }), { type, toString: () => type });

export function createAsyncThunk(type, payloadCreator, options = {}) {
  const pending = creator(type + "/pending");
  const fulfilled = creator(type + "/fulfilled");
  const rejected = creator(type + "/rejected");
  const thunk = (arg) => (dispatch, getState) => {
    if (options.condition && options.condition(arg, { getState }) === false) {
      return Object.assign(Promise.resolve({ type: rejected.type, meta: { condition: true } }), { abort() {} });
    }
    const requestId = "req" + ++n;
    const ac = new AbortController();
    const abortP = new Promise((_, rej) =>
      ac.signal.addEventListener("abort", () => rej({ __aborted: true, reason: ac.signal.reason })),
    );
    abortP.catch(() => {});
    dispatch(pending(undefined, { requestId, arg }));
    const run = (async () => {
      let action;
      try {
        const out = await Promise.race([
          payloadCreator(arg, {
            dispatch, getState, signal: ac.signal, requestId,
            rejectWithValue: (v) => ({ __rejectWithValue: true, v }),
          }),
          abortP,
        ]);
        action = out && out.__rejectWithValue
          ? rejected(out.v, { requestId, arg, aborted: false, rejectedWithValue: true })
          : fulfilled(out, { requestId, arg });
      } catch (e) {
        action = e && e.__aborted
          ? rejected(undefined, { requestId, arg, aborted: true })
          : rejected(undefined, { requestId, arg, aborted: false });
      }
      dispatch(action);
      return action;
    })();
    run.abort = (reason) => ac.abort(reason);
    return run;
  };
  return Object.assign(thunk, { pending, fulfilled, rejected });
}

export function createSlice({ name, initialState, reducers, extraReducers }) {
  const map = {};
  const actions = {};
  for (const [key, fn] of Object.entries(reducers)) {
    const t = `${name}/${key}`;
    map[t] = fn;
    actions[key] = (payload) => ({ type: t, payload });
  }
  if (extraReducers) {
    const builder = { addCase(c, fn) { map[c.type ?? c] = fn; return builder; } };
    extraReducers(builder);
  }
  const reducer = (state = initialState, action) => {
    const fn = map[action.type];
    if (!fn) return state;
    const draft = structuredClone(state);
    const r = fn(draft, action);
    return r === undefined ? draft : r;
  };
  return { reducer, actions, name };
}

export function createSelector(inputs, fn) {
  return (s) => fn(...inputs.map((i) => i(s)));
}

export function makeStore(sliceReducer) {
  let state = { donorSearch: sliceReducer(undefined, { type: "@@init" }) };
  const store = {
    getState: () => state,
    dispatch(a) {
      if (typeof a === "function") return a(store.dispatch, store.getState);
      state = { donorSearch: sliceReducer(state.donorSearch, a) };
      return a;
    },
  };
  return store;
}

// Type-only names the slice imports without the `type` keyword (erased by TypeScript).
export const PayloadAction = undefined;
export const ThunkAction = undefined;
export const UnknownAction = undefined;
