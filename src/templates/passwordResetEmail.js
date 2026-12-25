const actionEmail = require('./actionEmail');

module.exports = ({ name, email, resetUrl }) =>
    actionEmail({
        subject: 'Reset Your Sevalog Password',
        title: 'Password Reset Request',
        name,
        intro: `We received a request to reset the password of the account ${email}. Open this link to set a new password:`,
        button: 'Reset Password',
        url: resetUrl,
        validity: 'This link expires in 15 minutes and can only be used once.',
        ignore: 'If you did not request this, you can ignore this email. Your password stays the same.',
    });
