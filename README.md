# LAS CONNECT

Learning Activity Sheets (LAS) for the whole of Raymundo T. Tongson National High School, Grades 7 to 12. Teachers publish LAS, learners open or save them offline and send back their answers, and teachers check them.

It is a web app that installs on a phone (PWA). LAS CONNECT is a school-managed learning tool. It is not an official DepEd system.

**For school staff:** a step-by-step guide with pictures, for every user and for test day, is in [docs/LAS-CONNECT-testing-guide.pdf](docs/LAS-CONNECT-testing-guide.pdf).

**Contents:** [Supabase setup](#1-set-up-supabase-10-minutes) · [Deploy](#2-deploy) · [School setup](#3-set-up-the-school) · [Administrator](#4-administrator-guide) · [Subject head](#5-subject-head-guide) · [Teacher](#6-teacher-guide) · [Learner](#7-learner-guide) · [New school year](#8-new-school-year) · [Testing](#9-test-accounts) · [Backup](#10-backup-and-restore) · [Limits](#11-assumptions-and-known-limits) · [Ownership](#12-who-should-own-the-accounts) · [Developers](#13-for-developers)

## 1. Set up Supabase (10 minutes)

You need Node.js 20.19 or newer and a [Supabase](https://supabase.com) account.

1. **Create a new project.** Choose a region near the Philippines, such as Singapore. Keep the database password somewhere safe.
2. **Run the database file.** Open SQL Editor, paste all of [supabase/schema.sql](supabase/schema.sql) and run it once. It is made for an empty project. Do not run it on a project that already has the earlier two-class version. If you ran the four-quarter version, run [update-database.sql](supabase/update-database.sql) then [update-school-years.sql](supabase/update-school-years.sql), then [update-add-teachers.sql](supabase/update-add-teachers.sql), then [update-teacher-subjects.sql](supabase/update-teacher-subjects.sql), then [update-subject-heads.sql](supabase/update-subject-heads.sql), once each, instead. If you already ran some of them, run the rest in the same order. Each one can safely be run again.
3. **Set the staff code.** The first administrator signs up with it. Keep it private. Choose your own:

   ```sql
   insert into app_settings(key, value) values ('staff_code', 'CHANGE-THIS-CODE');
   ```

   To change it later: `update app_settings set value = 'NEW-CODE' where key = 'staff_code';`

4. **For testing only, turn off email confirmation** under Authentication > Sign In / Providers > Email. Turn it on again before real learners join.
5. **Connect the app.** Copy `.env.example` to `.env` and fill in the project URL and the **publishable** key from Project Settings > API Keys. Never use a secret or `service_role` key in this app.
6. **Start the app:** `npm install`, then `npm run dev`.
7. **Create the first administrator.** Choose **Create account** in the app and use the staff code as the class code. Then run this in SQL Editor and reload the app:

   ```sql
   update profiles set role = 'admin' where email = 'you@example.com';
   ```

8. **Allow password reset links.** Under Authentication > URL Configuration, set Site URL to your site address and add `https://YOUR-SITE/reset` and `http://localhost:5173/reset` to Redirect URLs.
9. **Connect a real email service** under Authentication > Emails > SMTP before learners join. Supabase's built-in sender allows only a few messages per hour, far too few for a whole school signing up.

## 2. Deploy

The app is a static site. The address must be HTTPS, or it cannot be installed or work offline. Vercel, Netlify and Cloudflare Pages all do this for you, and their settings files are included.

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Output folder | `dist` |
| Environment variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

The variables are read when the app is built, so deploy again after changing them. Then repeat step 8 above with the new address. When you publish an update, open apps show "A new version is available".

## 3. Set up the school

The administrator's Home screen lists most of these steps until the school is running.

1. **Check the term dates** (School > School years). The dates for 2026-2027 are filled in from published reports of DepEd Order No. 009, s. 2026. **Compare them with the order itself.**
2. **Check the subjects** (School > Subjects). Thirteen are included as a starting point for Grades 7 to 11. **Compare them with your own curriculum**, and add the Grade 12 subjects and electives.
3. **Add the sections** (School > Sections > Add sections). Type many at once, one name on each line. Every section gets a class for each subject of its grade.
4. **Add the teachers** (Users > Add teacher). Enter the name and email. The app fills in a temporary password. Choose **Create account** and give the teacher the message privately. At the first sign-in they choose their own password. If you turned email confirmation on, they first click the link in the email Supabase sends them.
5. **Assign teachers.** Open a section and choose the teacher of each class, and the adviser.
6. **Choose subject heads** (School > Subjects). Only the head of a subject approves its LAS. The administrator does not approve. Until a subject has a head, its LAS wait, and Home shows it under Needs attention.
7. **Give out class codes.** Choose **Print all class codes** for one page per section with its QR code, or let advisers show the code on their own Home screen.

## 4. Administrator guide

| To do this | Go to |
|---|---|
| See which LAS wait for a head | Lessons > Pending |
| Take down a LAS | Lessons > Published > Archive. It cannot be published again. Answers are kept. |
| Move a learner to another section | Users, then change Section |
| Add a teacher | Users > Add teacher |
| A teacher forgot their password | They choose **Forgot password?** on the sign-in screen |
| Correct a name | Users, then Edit name |
| Block an account | Users, then switch off Active |
| Change the term dates | School > School years |
| Add or open a school year | School > School years |
| See old class records | School > School year filter > a section > a subject |
| Replace a class code that leaked | School > the section > Make a new code |
| Remove or add a subject in one section | School > the section > Classes and teachers |
| See how each section is doing | Reports. Export it as CSV. |
| See who did what | Reports > Activity log |

You cannot demote or deactivate yourself. Administrators do not teach: they cannot make LAS, score answers, or be a class teacher, adviser or subject head. They can read every answer. A teacher who becomes an administrator leaves their classes.

## 5. Subject head guide

You have an extra **Approve** screen (on a phone: More > Approve) with the LAS of your subject.

1. Choose **Open and review** and read the LAS as learners will see it.
2. Choose **Approve & Publish**, or **Return** with a comment that says what to fix.

Your own LAS in your subject is published as soon as you submit it. The database records you as its reviewer.

## 6. Teacher guide

**Make a LAS**
1. Open **Create**, then **Type a LAS** or **Upload PDF** (up to 10 MB).
2. Choose your class under **Subject and grade**. Only the subjects and grades you teach are listed. Then complete the form.
3. For a typed LAS, the buttons add headings, lists and math. The preview shows what learners will see.
4. Choose **Save Draft** to continue later, or **Submit for Review**.

If it is returned, the comment shows on your Home screen. Fix the LAS and submit it again. A published LAS reaches every section of that grade that takes the subject, and cannot be edited.

**Check answers**
1. Open **Answers**. It shows what still needs checking in your classes.
2. Choose an answer, tap or type a score, and add feedback.
3. Choose **Save and next**, or press Ctrl + Enter.

Choose **Reopen for learner** on checked work to let the learner change it.

**See an old class:** open **Classes** and choose the school year.

**See a whole class:** open **Classes** and choose one. Every learner is a row and every sheet a column. A dash means nothing was sent. **Export CSV** gives you a class record for the term. The current term opens first.

**When a class changes teacher** (the administrator changes it in School > the section):
- The new teacher sees the whole class at once: past answers, scores and the class record, and checks what is still waiting.
- The previous teacher no longer sees that class. Scores they gave stay, and the class record still shows them.
- LAS made by the previous teacher stay published and keep working for every section of that grade.
- The previous teacher can still edit their drafts of that subject, but cannot start new ones for it.
- For a substitute, change the teacher for those weeks, then change it back. Only one teacher can check a class at a time.
- A new school year copies the teachers to the new sections. Closed years stay with the teacher who taught them.

Who approved or returned a LAS is recorded by the database and shown on the LAS. Who scored each answer is recorded too.

**If you are an adviser,** your section's class code and QR are on your Home screen.

## 7. Learner guide

**Get started**
1. Scan the QR code from your adviser, or open the site and choose **Create account**.
2. Enter your last name, first name, email, a password and the class code.

**Answer a sheet**
1. Home shows what to do next. Open it and read the lesson.
2. Type your answer, paste a video link, or do both. What you type is kept on your phone until you send it.
3. For a video, first upload it to YouTube (Unlisted), Google Drive (Anyone with the link can view), Facebook or TikTok. Paste the link and choose **Test link**.
4. Choose **Submit Work**.

**Your cloth.** Every sheet you send adds a band to your cloth, in the color of its subject. When the loom is full, you have sent everything.

**Study offline:** while you have internet, choose **Download for Offline** on a LAS and wait for **Available offline**.

| Label | Meaning |
|---|---|
| Pending sync | Saved on your phone but **not sent yet**. Connect to the internet and open the app. |
| Syncing | Being sent now. |
| Synced | Your teacher has it. |
| Sync failed | It could not be accepted. Open **My Work**, read the reason, then Edit or Discard. |

You can change your work until your teacher checks it. Do not clear your browser data while something is still waiting to be sent, because that deletes it.

**Install it:** on Android, open the site in Chrome and choose **Install app** at the bottom of Home, or use the browser menu. On an iPhone, open it in Safari, tap Share, then Add to Home Screen. Open it once with internet after installing.

## 8. New school year

Prepare the next year any time, even while this one is running. Nothing changes for learners until you open it.

1. **Add it.** Open School > **School years** > **Add school year**. Keep **Copy the sections and teachers** on to start from this year's sections. Each gets a new class code.
2. **Prepare it.** Set its term dates. Choose **View sections** to add or change sections, assign teachers and print the new class codes. The codes do not work yet.
3. **Open it when classes start.** Finish checking answers and make a [backup](#10-backup-and-restore), then choose **Open**. It cannot be undone.

When it opens:
- Every learner leaves their old section and joins the new one with its code. Nobody is promoted automatically.
- Published LAS stay, without their old due dates.
- The old year is closed. Its answers, scores and class records can still be read. They list the learners who sent at least one answer.

A learner who repeats a grade cannot send a new answer to a LAS that was already checked, unless the teacher reopens the old one.

## 9. Test accounts

Never use real learner data for testing. Use a separate Supabase project so real data and test data never mix. Make one administrator, two teachers and a few learners in two different sections, with addresses you own such as `yourname+teacher1@gmail.com`. Supabase may refuse `example.com` addresses.

## 10. Backup and restore

Free Supabase projects have no automatic backups you can restore, and they pause after a period without use. **For a whole school, plan for a paid project.** Check the current limits for storage, data transfer and backups on Supabase's pricing page.

**Every week, and before a new school year or running SQL:**
1. **The database.** With the [Supabase CLI](https://supabase.com/docs/guides/cli) (needs Docker) and the connection string from the Connect button:

   ```
   supabase db dump --db-url "CONNECTION-STRING" -f schema-backup.sql
   supabase db dump --db-url "CONNECTION-STRING" --data-only -f data-backup.sql
   ```

2. **The PDF files.** Database backups do not include them. Download the `las` bucket from Storage.

Backups contain learners' names, emails and scores. Keep them private. Try restoring once, into a test project, before you need it.

## 11. Assumptions and known limits

**How access works.** Every rule is enforced by the database, not only by the screens.

| Who | Sees |
|---|---|
| Learner | Published LAS for the subjects of their own section, and only their own answers |
| Teacher | All published LAS, their own LAS, and the answers of their own classes |
| Adviser | Also the names of the learners in their section |
| Subject head | Also LAS of their subject that are waiting for approval |
| Administrator | Everything |

**Choices made**
- If a class has no teacher yet, the author of the LAS can check its answers.
- A due date applies to every section of that grade.
- Each answer remembers the section and grade it was sent from, so records stay correct after a learner moves up.
- Each learner has one answer per LAS. Newer unsent work replaces older unsent work.
- Saving or approving is refused if the LAS changed after it was opened.
- Pictures in typed LAS show as links, because pictures from other sites would not work offline.

**Known limits**
- Anyone who has a class code can join that section. Make a new code if it spreads.
- The late check uses the phone's clock for work done offline. The time the server received it is always recorded.
- Anyone holding a PDF link can open it for up to one hour.
- People with LAS or answers cannot be deleted from Supabase until those are removed. Deactivate them instead.
- Unsent drafts stay on the device where they were typed.
- Learners need an email address to sign up.

**Before real learners join,** have the school's Data Protection Officer check the privacy notice in the app and whether parental consent is needed.

## 12. Who should own the accounts

The Supabase project, the hosting account and any domain name should belong to the school, registered to an official school email address. Do not keep them under a developer's, student's or single teacher's personal account. Give at least two trusted people access, and review that access each school year.

## 13. For developers

| Command | What it does |
|---|---|
| `npm run dev` | Start the app for development. Offline mode does not run here. |
| `npm run build` | Lint, type check and build into `dist` |
| `npm run preview` | Serve the build, including offline mode |
| `npm test` | Unit tests |

Screens are in `src/features`, shared parts in `src/components`, shared logic in `src/lib`. Labels and status colors are in `src/lib/labels.ts`. The fabric patterns, based on *hablon* weaving, are drawn by `src/lib/weave.ts`. The video link rule exists twice, in `src/lib/validators.ts` and `supabase/schema.sql`. Change both together.

Test results are in [docs/test-results.md](docs/test-results.md).
