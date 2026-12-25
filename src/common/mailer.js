const nodemailer = require('nodemailer');
const { env } = require('../config/env');

const isConfigured = Boolean(env.email.user && env.email.password);

const transporter = isConfigured
    ? nodemailer.createTransport({
          host: env.email.host,
          port: env.email.port,
          secure: env.email.port === 465,
          auth: { user: env.email.user, pass: env.email.password },
      })
    : null;

/** Sends one email. Throws when delivery fails or email is not configured. */
async function sendMail({ to, subject, text, html }) {
    if (!transporter) throw new Error('Email is not configured (EMAIL_USER / EMAIL_PASSWORD).');
    return transporter.sendMail({ from: env.email.from || `"Sevalog Team" <${env.email.user}>`, to, subject, text, html });
}

module.exports = { isConfigured, sendMail };
