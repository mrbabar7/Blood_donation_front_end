/** The server's rule for a contact number (utils/phone.js there): the usual local and international spellings. */
export const isPhone = (typed: string) => /^[+()\-\s\d]{7,20}$/.test(typed) && typed.replace(/\D/g, "").length >= 7;
