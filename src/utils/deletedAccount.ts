// The server names everyone whose account was deleted with exactly these words
// (utils/deletedAccount.js there). The app shows them in its own language.
export const DELETED_ACCOUNT = "Deleted account";

export const isDeletedAccount = (name?: string | null): boolean => name === DELETED_ACCOUNT;

/** `word` is the text of `deletedAccount` in the app's language. */
export const shownName = (name: string, word: string): string => (isDeletedAccount(name) ? word : name);
