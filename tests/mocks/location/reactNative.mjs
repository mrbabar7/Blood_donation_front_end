export const Platform = { OS: "android" };
export const opened = [];
export const Linking = { openSettings: async () => void opened.push("app"), sendIntent: async (a) => void opened.push(a) };
