const bcrypt = require('bcryptjs');

const ROUNDS = 12;
// Compared against when an account does not exist, so response time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync('no-such-account', ROUNDS);

const hashPassword = (password) => bcrypt.hash(password, ROUNDS);
const verifyPassword = (password, hash) => bcrypt.compare(password, hash || DUMMY_HASH);

module.exports = { hashPassword, verifyPassword };
