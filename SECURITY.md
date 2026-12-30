# Security

Sessions use random tokens stored as hashes, HttpOnly SameSite cookies and server-side role and enrollment checks. Mutations validate input and reject mismatched browser origins. Login and admission endpoints have in-process rate limits. Set COOKIE_SECURE=true with HTTPS. Do not expose the demo publicly with default credentials.

For production, replace demo credentials, add distributed rate limits, durable transactional event queues, comprehensive audit logging, managed file scanning and independent security review. External video URLs are stored only in protected API responses. Back up SQLite with the SQLite online backup facility or stop the server and copy the database and WAL files together. Test restoration regularly.

On Vercel, keep MONGODB_URI in server-side environment variables and restrict the
Atlas user to the application database. Enable COOKIE_SECURE=true for HTTPS.
DEMO_MODE=true grants unauthenticated access to the demo admin account. Use it
only behind deployment protection. For public deployments, leave it disabled
and set a unique DEMO_PASSWORD before the first seed.
