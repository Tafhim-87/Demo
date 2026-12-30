# Decisions

MongoDB provides shared persistent storage on Vercel. SQLite remains available
for local development without an external service. Vercel requires MongoDB
and never falls back to a local file. Node scrypt protects passwords. External
message delivery is simulated. Demo content and artwork are placeholders.
