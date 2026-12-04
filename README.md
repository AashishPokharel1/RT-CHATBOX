# RT-CHATBOX — Security Hardening Project

A real-time messaging application developed using React, Node.js, Express, MongoDB, and Socket.IO.

This project documents a security assessment and hardening effort focused on authentication, authorization, message confidentiality, dependency vulnerabilities, and real-time communication security.

## Security Assessment

Read the [Security Assessment Report](SECURITY_ASSESSMENT.md) for detailed findings, remediation, automated testing results, and remaining security risks.

## Project Objectives

- Identify security weaknesses in an existing full-stack application.
- Implement secure authentication and access controls.
- Protect stored messages using authenticated encryption.
- Prevent unauthorized real-time messaging events.
- Reduce known dependency vulnerabilities.
- Verify security improvements through automated testing.

## Technology Stack

| Component               | Technologies                 |
| ----------------------- | ---------------------------- |
| Frontend                | React, Vite                  |
| Backend                 | Node.js, Express             |
| Database                | MongoDB, Mongoose            |
| Real-time communication | Socket.IO                    |
| Authentication          | JSON Web Tokens (JWT)        |
| Password hashing        | bcrypt                       |
| Encryption at rest      | AES-256-GCM                  |
| Testing                 | Node.js built-in test runner |

## Security Improvements

### 1. Authentication and Authorization

- JWT verification for protected API endpoints.
- JWT authentication for Socket.IO connections.
- Rejection of expired, invalid, and unsupported tokens.
- Database checks for authenticated user existence.
- Conversation membership validation.
- Prevention of sender identity impersonation.

### 2. Message Encryption

Messages are encrypted on the server using AES-256-GCM before being stored in MongoDB.

Security properties include:

- Random 96-bit initialization vectors.
- Authenticated encryption tags.
- Detection of ciphertext tampering.
- Encryption keys loaded from environment variables.

**Important:** This is server-side encryption at rest, not end-to-end encryption. The backend can decrypt messages.

### 3. Real-Time Messaging Security

- Authenticated Socket.IO connections.
- Server-side verification of saved messages.
- Sender and conversation membership checks.
- Replay protection using atomic MongoDB updates.
- Removal of duplicate client-side message emissions.

Replay protection provides at-most-once notification attempts, not guaranteed notification delivery.

### 4. Dependency Security

Security audits were conducted across the backend, frontend, and Socket.IO server.

| Component        | Initial findings | Findings after remediation |
| ---------------- | ---------------: | -------------------------: |
| Backend          |               81 |                          2 |
| Frontend         |              111 |                         18 |
| Socket.IO server |                8 |                          0 |

These numbers reflect local dependency audit results during development, not guarantees of application security.

Remaining findings require contextual risk assessment and ongoing monitoring.

## Automated Security Testing

The project includes 32 automated tests across five categories.

| Category                        | Tests |
| ------------------------------- | ----: |
| JWT authentication              |     6 |
| Encryption and tamper detection |     9 |
| Message authorization           |    10 |
| Socket.IO authentication        |     6 |
| Message replay prevention       |     1 |
| Total                           |    32 |

The complete test suite passed locally on December 4, 2026.

Run the suite from the `server` directory:

```bash
node --test tests/*.test.cjs
```

Integration tests require the local MongoDB test database, backend API, Socket.IO server, and preconfigured synthetic test accounts.

## Repository Structure

```text
RT-CHATBOX/
├── client/        # React frontend
├── server/        # Express API and security tests
│   ├── Controllers/
│   ├── middleware/
│   ├── Models/
│   ├── Routes/
│   ├── tests/
│   └── utils/
└── socket/        # Authenticated real-time server
```

## Security Limitations

This project is a security-hardening exercise, not a fully audited production system.

Known limitations include:

- Server-side message decryption is possible.
- JWTs stored in browser localStorage remain sensitive to XSS.
- Existing legacy messages may be unreadable after encryption migration.
- Real-time notification delivery is not guaranteed.
- Some dependency advisories remain unresolved.
- Production deployment and live email delivery have not been validated.

Further independent security testing and production hardening would be necessary before deployment.

## Development and Learning Outcomes

This project demonstrates practical experience in:

- Secure full-stack application development.
- JWT-based authentication and authorization.
- Cryptographic implementation and testing.
- Dependency vulnerability assessment.
- Real-time communication security.
- Automated security regression testing.
- Documenting and communicating residual security risks.

## Project Status

Security hardening and the initial automated test suite
were completed in December 2026.

All 32 automated security tests passed in the local test
environment.

The security assessment and source code are publicly
available in this repository.

Remaining security limitations and dependency findings
are documented in SECURITY_ASSESSMENT.md.

This project is a security-hardening exercise and has
not undergone an independent production security audit.
