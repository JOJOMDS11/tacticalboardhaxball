# Security policy

## Supported deployment

The actively maintained deployment is the production site and the room service described in the repository README. Keep dependencies updated and run the repository CI checks before deploying.

## Reporting a vulnerability

Please do not publish exploitable security details, credentials, room tokens, replay links, or personal data in a public GitHub issue or pull request.

Use the repository's **Security** tab and choose **Report a vulnerability** to send a private vulnerability report. If private vulnerability reporting is not enabled, the repository owner should enable it in **Settings → Code security and analysis → Private vulnerability reporting** before accepting public reports.

Include the affected component and commit, a concise impact description, and safe reproduction steps. Redact credentials, session cookies, presigned URLs, and real participant data. Allow the maintainer reasonable time to investigate and prepare a fix before any public disclosure.

## Credential handling

- Never commit environment files, API tokens, access keys, private keys, room session tokens, or production credentials.
- Do not use VITE_ variables for secrets; Vite exposes those values in browser assets.
- Keep POSTS_ADMIN_SECRET, Mercado Pago, Resend, and AWS credentials in their server-side secret stores only.
- If a credential may have been committed or exposed, revoke or rotate it at the issuing provider; deleting it from the latest commit is not sufficient.
