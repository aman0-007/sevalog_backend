const actionEmail = require('./actionEmail');

module.exports = ({ name, email, verifyUrl }) =>
    actionEmail({
        subject: 'Confirm Your Email Address for Sevalog',
        title: 'Confirm Your Email Address',
        name,
        intro: `Open this link to confirm that ${email} belongs to you. After that you can sign up for events:`,
        button: 'Confirm Email',
        url: verifyUrl,
        validity: 'This link expires in 3 days. You can request a new one from your dashboard.',
        ignore: 'If you did not create a Sevalog account, you can ignore this email.',
    });
