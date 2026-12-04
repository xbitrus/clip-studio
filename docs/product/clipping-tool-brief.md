# Clipping tool: product brief

## Goal

Turn a long video into editable clips for social platforms in one connected workflow: import, discover or enter moments, edit, prepare post copy, and schedule.

## Required experience

1. Accept YouTube, X and Twitch links, as well as local video files. Show processing progress and clear errors. Find candidate clips with titles, timestamps and reasons; allow users to enter start and end times manually and select clips. Returning results in seconds is a product goal, not a guaranteed processing time.
2. Open each clip in a connected preview, timeline and transcript. Support precise trimming and caption corrections. Provide vertical 9:16, landscape 16:9 and square 1:1 formats, with framing adjustments and a preview for each.
3. Style on-video captions, and add editable names, titles and credits. Preserve these choices with the clip and its output versions.
4. Suggest editable social post captions for each clip. Keep these separate from on-video subtitles; retain the transcript as the source for reviewing quotations.
5. Offer an embedded ChatGPT experience with the selected clip and transcript as optional context, for ideas, copy and editing assistance. Make clear what context is sent.
6. Connect publishing accounts and let users schedule clips, edit or remove scheduled posts, and see delivery status. Store each scheduled time with its timezone and show failures and retries. Never represent a queued post as published until confirmed.

## What exists in the starting repository

This is a source-code assessment; the full media workflow has not yet been tested locally.

- Local upload and YouTube input exist. The downloader explicitly restricts URLs to YouTube; X and Twitch require new integrations.
- The Shorts workspace supports multiple manual ranges, marking in/out from the playhead, and separate editable projects. Its numeric state uses milliseconds; a user-friendly seconds/timecode input needs design and testing.
- Transcript entries can seek the source video. AI analysis produces scored timestamp ranges, summaries, hooks and conclusions. These are currently spread across workflows and need to be brought together and verified.
- Existing presets cover 9:16, 1:1, 4:5 and 16:9. Subtitle editing, templates and previews exist; Studio Designer also supports timed caption editing. Text layers can represent names and credits, but a dedicated workflow and per-format reframing need validation or implementation.
- Existing AI analysis does not provide platform-specific social post copy. The Designer assistant connects to a separately paired Codex or Claude conversation; it is not the requested embedded ChatGPT experience. No social publishing scheduler was found in the audited source.

## Delivery order

1. **Working foundation:** run PostgreSQL, processing, worker and isolated renderer; verify import, transcription, a manually selected clip and export end to end. Preserve source provenance and project ownership.
2. **Clip workspace:** combine source preview, candidate list, manual time entry, transcript and clip selection; support a complete YouTube and local-file workflow.
3. **Finishing:** unify trimming, format preview and framing, subtitle correction and styles, name/title and credit overlays, and export.
4. **Additional sources:** add X and Twitch ingestion with explicit validation, supported-source behavior and actionable errors.
5. **Creative assistance:** add editable per-clip social copy and an embedded ChatGPT panel with explicit context handling.
6. **Publishing:** add account connections, protected credentials, durable schedules and workers, timezone-aware scheduling, delivery status and safe retry/reconciliation.

## Engineering constraints

- Keep media processing and rendering asynchronous with visible job progress and recoverable errors. Validate clip bounds against measured media duration.
- The repository uses different time units in different paths: Studio uses milliseconds while some legacy caption/render paths use seconds. Define conversions at explicit boundaries and test them.
- Persist original source, clip ranges, captions, per-format framing and project revisions so edits remain reversible.
- AI suggestions require human review; latency depends on source length, processing and provider availability. Avoid promising instantaneous results without measurement.
- Publishing integrations depend on the destination platforms' current APIs and account eligibility; verify these when implementing them.

- Local source downloads check metadata and the finished file against 500 MiB. On Unix the downloader and its child processes also receive an OS-enforced per-file limit of at most 500 MiB (some shells impose a lower limit). This is not an aggregate temporary-disk quota; multiple files may coexist during merging. Windows currently relies on metadata and final-size checks.
