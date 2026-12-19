export const apiError = (e) => ({ message: String((e && e.message) || e) });
