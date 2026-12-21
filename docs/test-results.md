# Test results

Whole-school version, tested on December 20, 2026 with the production build in desktop Chrome (phone sizes 390 and 320 pixels wide, and desktop 1366 × 900).

**How it was tested.** The app ran against a local stand-in, not the real Supabase project. The database was real PostgreSQL running `schema.sql`, so the access rules and functions were tested for real. The sign-in, storage and REST services around it were small test substitutes. Airplane mode was simulated in the browser. All people and answers were made up.

| What | Result |
|---|---|
| Database access rules (who can read or change what) | 161 of 161 pass |
| Updating an older database step by step to terms, names, school years, teacher accounts, own-class LAS and subject heads: same access rules, same structure as a new install | 161 of 161 pass |
| Terms and names: school year on every Home, term dates, correcting a name, search by last name | 25 of 25 pass |
| Teaching: create, approve by subject head, head publishes own LAS, administrator only archives, answer, check, class record, CSV, reopen | 59 of 59 pass |
| Offline: downloads, drafts, sending later, lost replies, late work, expired session, shared phone | 42 of 42 pass |
| Accounts, class codes, learner screens, Library, search, every screen at phone width | 63 of 63 pass |
| School setup: roles, subjects, sections, class codes, QR, printing, teachers, advisers, moving learners | 29 of 29 pass |
| School years: add ahead, prepare, open, rejoin, read closed years, administrator cannot score | 21 of 21 pass |
| Adding a teacher: account with a temporary password, own password at first sign-in, administrator stays signed in | 10 of 10 pass |
| Setup screen without keys, and the update banner | 4 of 4 pass |
| Unit tests | 72 of 72 pass |
| Lint, type check, build | Pass |
| Known vulnerabilities in what users download (`npm audit --omit=dev`) | 0 |

## Lighthouse 12, mobile, on this computer

| Screen | Performance | Accessibility | Best Practices |
|---|---|---|---|
| Sign in | 93 | 100 | 100 |
| Learner Home | 95 | 100 | 100 |
| Library | 96 | 100 | 100 |
| Lesson | 97 | 100 | 100 |

## Size of a whole school

The database was filled with 2,000 learners, 50 sections, 60 teachers, 370 classes, 592 LAS and 118,642 answers. These are typical times for one request on this computer:

| Screen | Time |
|---|---|
| Learner Home, Library and search | 8 to 15 ms |
| Teacher Classes, Answers and class record | 11 to 15 ms |
| Administrator Answers, Users and activity log | 8 to 15 ms |
| Administrator whole-school report | 207 ms |
| 40 learners opening their to-do list at the same moment | 222 ms for all 40 |

This shows the database design copes with the amount of data. It does not measure Supabase's servers, the internet connection or hundreds of learners signing in at once.

## Still to check on the real project

1. Sign up, confirm by email, and reset a password with a real email address.
2. Upload, open and download a real PDF close to 10 MB on mobile data.
3. Search in the Library and Users, because the test substitute read the search address instead of Supabase.
4. Install on an Android phone, then download a LAS, answer it in airplane mode and reconnect.
5. Scan a printed class code with a phone camera.
6. Try it with one section for a week before inviting the whole school.

`npm audit` without `--omit=dev` still lists 4 moderate advisories in the build tools. Those run only on a developer's computer.
