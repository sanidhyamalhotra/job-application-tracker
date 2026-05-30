# Job Application Tracker (Chrome Extension)

Automatically tracks job applications when you apply on **LinkedIn**, **Indeed**, **Greenhouse**, **Lever**, and many other sites. No manual clicking required.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select this folder
4. After installing, **reload the extension** if you had an older version

## How it works (automatic)

1. Browse to a job (e.g. LinkedIn job posting)
2. Click **Easy Apply** / **Submit application** as you normally would
3. The extension detects success and saves:
   - **Portal** (LinkedIn, Indeed, etc.)
   - **Company** and **role**
   - **Today’s date**
   - **Job URL**
   - **Resume file** if you uploaded one in the apply form
4. A brief toast confirms: *“Saved: Role at Company (LinkedIn)”*
5. After **10 days**, Chrome notifies you to follow up and update status

## Dashboard

Click the extension icon → opens the **full dashboard** with:

- **All applications** — every auto-saved job
- **By status** — filter Applied, Interview, Rejected, etc.
- **Resumes** — download any captured resume

Edit any row to update status after you hear back from a company.

## Settings

Gear → **Settings** in the dashboard (or extension options):

- Toggle auto-track on/off
- Change follow-up days (default **10**)
- Set reminder time of day

## Privacy

All data stays in your browser. Nothing is uploaded to a server.

## Reload after updates

`chrome://extensions` → click **Reload** on this extension.
