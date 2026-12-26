# NoticeAgent — SPEC

Mobile-friendly single-page app (no login). It reads a notice in Hindi, English or mixed and shows everything in English.

## Flow
1. Input (`/`): paste text, **Load Hindi sample** (dates are relative to today: board form deadline and Science Exhibition on today+1, venue "to be announced later"; PTM on today+6), upload a JPG, PNG, PDF or .txt file, or take a photo (`capture=environment`). Images get a preview.
2. **Analyse** → `POST /api/analyse` (multipart `text` + repeated `files`, up to 10 files, 15 MB each, 30 MB total). Text, photos, PDFs and .txt files can be mixed in one request, and are analysed TOGETHER as one result, so deadlines and clashes are found across all sources. The input shows a preview grid with a remove button on each file, and the camera button adds one photo at a time. Gemini `gemini-3.5-flash` reads images and PDFs directly through `FileContentWithMimeType`; .txt files are decoded to text. The returned JSON is normalised on the server: missing values become "Not mentioned", or null for date and time. Clashes are computed on the server (2+ deadlines on the same date; "Same date and same time" when the times match). Deadlines and tasks are sorted by date.
3. Results: Summary + **Listen** (`POST /api/tts`, ElevenLabs `elevenlabs/tts/eleven-v4` via Fal on the Universal Key, voice Rachel, returns base64 mp3, in-memory cache), Deadlines with a live countdown (red when under 24h, `data-urgent`), Clashes, Unclear points, an editable Task plan (title/date/time, add/delete, checkboxes + progress bar), Rules, Ask the Notice, Full translation + original.
4. **Approve** → reveals **Download calendar (.ics)** (built client-side from dated tasks) + **Share on WhatsApp** (`wa.me/?text=`).
5. Ask the Notice → `POST /api/ask {notice_id, question}` answers only from the stored notice ("Not mentioned in the notice." otherwise). History is stored in `notices.messages`.

## Data
Mongo `notices`: {id, original_text, translation, created_at, messages[], analysis (full Analysis), plan {tasks, done_ids, approved}, deleted_at?}.

## Notice history
The header **History** button opens a sheet (`GET /api/notices`: title, saved time, done/total, next date, approved). Open loads `GET /api/notices/{id}` with the full analysis, plan and chat. Task edits, checkboxes and Approve auto-save (600 ms debounce) via `PUT /api/notices/{id}/plan`. Remove is a SOFT delete (`DELETE /api/notices/{id}` sets `deleted_at`). There is no login, so anyone with the link sees the history.

## Errors
400 (empty input, bad file type, empty file), 413 (>15MB), 404 (unknown notice), 402/429/502 (AI). Shown in the `analysis-error` / `ask-error` / toast.

## GitHub issues (owner only)
After **Approve**, a "Send tasks to GitHub issues" button appears (only if `/api/github/status` reports configured). It opens a dialog that asks for the owner passcode (`OWNER_PASSCODE` in backend/.env). `POST /api/github/issues {passcode, notice_title, tasks[]}` creates one issue per task, one at a time, in `GITHUB_REPO` (vaibhavkumar9083-stack/noticeagent). It uses the Emergent GitHub connector (`GITHUB_CONNECTION_ID`; the token comes from the connectors access-token endpoint and is kept in memory). Issue title: "<task> (due YYYY-MM-DD HH:MM)". Labels (created in the repo if missing): `urgent` = due within 1 day or overdue, `this week` = 2-7 days away, none otherwise (APP_TZ=Asia/Kolkata). A wrong passcode returns 403; more than 30 tasks returns 400.
