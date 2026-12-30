# Security

## Report a problem

Please use **Report a vulnerability** on this repository's Security tab, which is private. Do not open a public issue. Include the steps to repeat it. The latest release is the one that gets fixes.

## What protects an account

- Passwords are hashed with bcrypt. A wrong password and an unknown email give the same answer.
- Emailed links are signed, expire, and work for one purpose only. A reset link stops working once it is used, and a reset signs out every other device.
- Resumes are outside the public folder and only their owner can open them.
- Every request for a loan, resume, estimate or budget checks who owns it.
- Page templates escape everything they are given. The content policy blocks inline scripts and scripts from other sites.
- Requests that change something are refused when they come from another site. Sign-in and paid features have rate limits.
- On a site without a database, the browser keeps an encrypted copy of the account. Only the server can read or change it, and holding a copy signs nobody in.
- Community posts never reveal their author.
- Deleting an account erases its rows, stored files and posts.

## What the owner must do

- Keep `.env` out of git. It is ignored by default.
- Use a long random `SESSION_SECRET`. The server refuses to start in production without one.
- Rate limits are counted in each server's memory, so on a host with many servers they are looser.
