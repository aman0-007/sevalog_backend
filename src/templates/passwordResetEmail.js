const { escapeHtml: esc } = require('../common/html');

module.exports = ({ name, email, resetUrl }) => ({
    subject: 'Reset Your Sevalog Password',
    text: `Hello ${name},

We received a request to reset your password for your Sevalog account.

Please use the following link to reset your password (valid for 15 minutes):
${resetUrl}

If you did not request this, you can safely ignore this email. Your password will remain unchanged.

Best regards,
Sevalog Team`,
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your Sevalog Password</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f8fafc; padding: 40px 15px;">
    <tr>
      <td align="center">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 540px; background-color: #ffffff; border-radius: 8px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 4px 12px rgba(15, 23, 42, 0.04); overflow: hidden; border: 1px solid #e2e8f0;">
          
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 4px; background: #2563eb;"></td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 28px 32px 20px 32px; border-bottom: 1px solid #f1f5f9;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 12px;">
                          <!-- Bulletproof Brand Badge (renders consistently in all email clients including Gmail) -->
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                            <tr>
                              <td align="center" style="width: 36px; height: 36px; background-color: #2563eb; border-radius: 8px; color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 18px; font-weight: 700; line-height: 36px; text-align: center;">
                                S
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td style="vertical-align: middle;">
                          <span style="font-size: 17px; font-weight: 700; letter-spacing: 0.5px; color: #0f172a;">SEVALOG</span>
                          <span style="display: block; font-size: 12px; color: #64748b; font-weight: 500;">Volunteer Management Portal</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 32px 32px 24px 32px;">
              <!-- Title with NO emoji or svg -->
              <h1 style="color: #0f172a; font-size: 19px; font-weight: 600; margin: 0 0 16px 0; line-height: 1.4;">Password Reset Request</h1>
              
              <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">
                Hello ${esc(name)},
              </p>
              
              <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 24px 0;">
                We received a request to reset the password for your account associated with <strong>${esc(email)}</strong>. Select the button below to proceed with setting a new password:
              </p>

              <!-- CTA Button -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 28px 0;">
                <tr>
                  <td>
                    <a href="${esc(resetUrl)}" target="_blank" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 12px 24px; border-radius: 6px; text-align: center;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Notice Box (Bulletproof email callout with left accent border) -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fefce8; border: 1px solid #fef08a; border-left: 4px solid #eab308; border-radius: 4px; margin: 24px 0 20px 0;">
                <tr>
                  <td style="padding: 12px 16px;">
                    <p style="margin: 0; font-size: 13px; color: #854d0e; line-height: 1.5;">
                      <strong style="color: #713f12;">Time limit:</strong> This link will expire in <strong>15 minutes</strong> and can only be used once.
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Direct URL Fallback -->
              <p style="color: #64748b; font-size: 13px; line-height: 1.5; margin: 24px 0 6px 0;">
                If the button above does not work, copy and paste this link into your web browser:
              </p>
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-family: Consolas, Monaco, monospace; font-size: 12px; color: #334155; word-break: break-all; margin-bottom: 24px;">
                <a href="${esc(resetUrl)}" target="_blank" style="color: #2563eb; text-decoration: none;">${esc(resetUrl)}</a>
              </div>

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top: 1px solid #f1f5f9; padding-top: 14px;">
                <tr>
                  <td>
                    <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 0;">
                      If you did not request a password reset, you can safely disregard this email. Your current password remains secure.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 32px; text-align: center;">
              <p style="color: #64748b; font-size: 12px; margin: 0 0 4px 0;">
                Sevalog &bull; Chembur Samithi
              </p>
              <p style="color: #94a3b8; font-size: 11px; margin: 0;">
                This is an automated system notification.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
});
