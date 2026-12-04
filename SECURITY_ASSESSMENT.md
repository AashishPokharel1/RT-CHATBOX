# RT-CHATBOX — Security Assessment Report

**Project:** Real-Time Messaging Application Security Hardening  
**Assessment date:** December 4, 2026  
**Assessment type:** Source-code review, dependency analysis, security hardening, and automated regression testing  
**Branch:** `security-improvements`

## 1. Executive Summary

RT-CHATBOX is a full-stack messaging application built with React, Express, MongoDB, and Socket.IO.

This project assessed security weaknesses in an existing application, implemented security controls, and evaluated their effectiveness through manual and automated testing.

The assessment concentrated on authentication, authorization, message confidentiality, real-time communication, and software supply-chain security.

Major improvements included JWT-based access controls, conversation membership enforcement, AES-256-GCM encryption at rest, authenticated Socket.IO communication, message replay prevention, and dependency updates.

The work represents a security-hardening exercise rather than a certified penetration test or a complete production-security audit.

## 2. Scope and Methodology

The assessment covered three application components:

| Component | Scope                                                                                |
| --------- | ------------------------------------------------------------------------------------ |
| Frontend  | React application, authentication state, messaging behavior, and dependencies        |
| Backend   | Express routes, JWT validation, database operations, access controls, and encryption |
| Socket.IO | Connection authentication, message-delivery authorization, and replay prevention     |

The methodology combined:

1. Manual review of authentication and message-handling code.
2. Identification of potential attack paths and trust-boundary violations.
3. Implementation of targeted security improvements.
4. Dependency vulnerability scanning using Yarn.
5. Functional regression testing with synthetic local accounts.
6. Automated security testing using Node.js's built-in test runner.

Tests were executed against a local MongoDB test database. Production infrastructure and external penetration testing were outside the assessment scope.

## 3. Security Findings and Remediation

### F-01 — Inadequate API Access Controls

**Original risk:** Unauthorized users could potentially access sensitive application resources when endpoints lacked appropriate authentication or authorization checks.

**Remediation:**

JWT authentication middleware was introduced for protected API endpoints.

The backend now derives the authenticated user's identity from a verified JWT rather than trusting client-supplied identity fields.

Conversation membership checks were added before allowing access to protected chat and message resources.

**Validation:** Automated tests verified rejection of missing, expired, malformed, unsupported-algorithm, and nonexistent-user JWTs.

**Result:** Tested authentication and message-access controls passed.

### F-02 — Insecure Message Encryption Design

**Original risk:** The application relied on a client-side encryption design involving user-specific keys that could be exposed through application responses.

This did not provide reliable end-to-end confidentiality.

**Remediation:**

The legacy key-distribution mechanism was removed.

Newly stored messages use AES-256-GCM encryption implemented with Node.js's cryptographic library.

The implementation uses random 96-bit initialization vectors and authenticated encryption tags.

Encryption keys are supplied through environment variables rather than hardcoded into source files.

**Validation:** Automated tests verified encryption and decryption, randomized ciphertext, Unicode handling, invalid-input rejection, tamper detection, and decryption failure with an incorrect key.

**Limitation:** Encryption occurs on the server. Consequently, this implementation provides encryption at rest, not end-to-end encryption.

Legacy messages in unsupported formats may remain unreadable.

### F-03 — Socket.IO Authentication and Authorization

**Original risk:** Trusting client-supplied identities or message payloads could permit unauthorized event delivery or identity impersonation.

**Remediation:**

JWT authentication was implemented for Socket.IO connections.

The server checks authenticated identity, saved message records, sender identity, and conversation membership before delivering protected messaging events.

Sensitive message content is retrieved through the authorized backend rather than trusted directly from client events.

**Validation:** Automated tests verified accepted and rejected connections under multiple authentication scenarios.

**Result:** All six Socket.IO authentication tests passed.

### F-04 — Message Replay and Duplicate Delivery

**Original risk:** Repeated submission of the same saved message identifier could trigger duplicate delivery attempts.

**Remediation:**

An atomic MongoDB update is used to claim a message for real-time processing.

Repeated claims against the same message are rejected.

Duplicate message emissions were also removed from the frontend.

**Validation:** An automated test submitted the same message identifier twice and verified one delivery and rejection of the replay.

**Limitation:** This mechanism provides at-most-once notification attempts under the tested conditions. It does not guarantee delivery after a process failure.

### F-05 — Vulnerable Dependencies

**Original risk:** Outdated direct and transitive dependencies exposed the project to publicly reported vulnerabilities.

**Remediation:**

Affected dependencies were investigated using Yarn audits and dependency-path inspection.

Selected packages and indirect dependencies were updated, including Express, Mongoose, bcrypt, Nodemailer, Vite, React Router, Socket.IO, and supporting packages.

**Recorded local audit results:**

| Component        |  Before |  After |
| ---------------- | ------: | -----: |
| Backend          |      81 |      2 |
| Frontend         |     111 |     18 |
| Socket.IO server |       8 |      0 |
| **Total**        | **200** | **20** |

The frontend's production-dependency audit separately reported two moderate findings.

These figures are historical audit snapshots, not a measure of overall security or proof that every remaining vulnerability is exploitable.

Dependency advisories and available patches can change over time.

## 4. Automated Security Validation

Five automated test files were implemented.

| Test suite                  | Passing tests |
| --------------------------- | ------------: |
| JWT authentication          |             6 |
| AES-256-GCM encryption      |             9 |
| Message authorization       |            10 |
| Socket.IO authentication    |             6 |
| Socket.IO replay prevention |             1 |
| **Total**                   |        **32** |

**Combined execution on December 4, 2026:**

- Tests executed: 32
- Passed: 32
- Failed: 0
- Skipped: 0

Command:

    node --test tests/*.test.cjs

The combined suite passed in the local development environment.

The tests cover selected security properties but are not an exhaustive assessment of all possible attacks.

## 5. Residual Risks and Limitations

| Risk                             | Assessment                                                                 | Recommended action                                                                         |
| -------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| JWT stored in localStorage       | Tokens may be exposed by successful XSS attacks                            | Review storage strategy, strengthen XSS defenses and apply appropriate CSP                 |
| Server-side message decryption   | Backend access could expose plaintext messages                             | Evaluate end-to-end encryption for stronger confidentiality requirements                   |
| Remaining dependency findings    | Some advisories remain unresolved                                          | Monitor advisories, update dependencies and validate applicability                         |
| React Router v6 advisories       | Two moderate production-dependency findings remain                         | Migrate to a patched v7 release after compatibility testing                                |
| MongoDB indirect `ip` dependency | One reported high finding remains in the backend audit                     | Reassess exposure and available fixes before deployment                                    |
| Replay protection                | Notifications may be lost after claiming a message                         | Consider reliable delivery acknowledgments or an outbox mechanism                          |
| Legacy encrypted messages        | Earlier message formats may not be recoverable                             | Design and test a migration strategy where feasible                                        |
| Email verification               | Real SMTP delivery was not validated because credentials were unconfigured | Test with dedicated development credentials or a safe email-testing service                |
| Production environment           | Deployment security was not assessed                                       | Review HTTPS, CORS, rate limiting, logging, secret management and deployment configuration |

The application should not be described as fully secure or production-ready based solely on the current assessment.

## 6. Verification Limitations

All automated testing was performed locally using synthetic accounts and a dedicated test database.

The assessment did not include an independent penetration test, external infrastructure assessment, production load testing, complete business-logic analysis, or comprehensive coverage of browser-based attack scenarios.

Passing security tests demonstrates that specific expected properties held under tested conditions.

It does not establish the absence of unknown vulnerabilities.

## 7. Recommended Future Improvements

**Priority 1 — Before public deployment**

Review outstanding dependency findings, verify secret handling, strengthen browser security controls, enforce production HTTPS, and evaluate authentication-token storage.

**Priority 2 — Security engineering improvements**

Expand negative authorization tests, add reliable message-delivery handling, examine race conditions, and strengthen input validation and abuse prevention.

**Priority 3 — Maintainability**

Integrate automated tests and dependency audits into CI, document environment setup, and implement periodic vulnerability reviews.

## 8. Conclusion

The RT-CHATBOX security-hardening project demonstrates a structured approach to improving an existing full-stack application.

The work combines vulnerability identification, secure implementation, cryptographic controls, dependency management, and automated validation.

The most important outcome is not simply the reduction in reported vulnerabilities, but the development and verification of stronger authentication, authorization, message protection, and real-time communication controls.

Remaining security limitations are documented to support transparent risk assessment and future engineering work.
