// Resolves the bare "expo-secure-store" import to the in-memory mock above.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "expo-secure-store") {
    return { url: new URL("./secureStoreMock.mjs", import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
