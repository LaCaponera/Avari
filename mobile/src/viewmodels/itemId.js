// Item ids are positive integers (PostgreSQL bigserial), sent as strings.
export const isValidItemId = (id) => typeof id === 'string' && /^[1-9]\d{0,11}$/.test(id);
