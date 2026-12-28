// Why the server ended this phone's session ("session_revoked", utils/sessionService.js there).
// "logout" is this phone signing out; "account_deleted" reaches the phone that deleted the
// account, while every other phone gets "account_closed" first.
const OWN_DOING = ["logout", "account_deleted"];

/** True when the session was ended by something that didn't happen on this phone. */
export const endedElsewhere = (reason: string | null | undefined): boolean => !!reason && !OWN_DOING.includes(reason);
