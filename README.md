# Dose & Protein

A private tracker for people on GLP-1 medication (semaglutide, tirzepatide and others).
It logs doses, protein, water, side effects and weight. All data stays on the phone.
There's no account, no server and nothing to pay for.

## What's in it

- **Today:** countdown to the next dose, protein ring with quick-add buttons, water glasses, a 0–4 side-effect check-in, weight and notes.
- **Doses:** log each shot with dose and injection site. It suggests the next site in rotation and flags dose step-ups.
- **Trends:** weight chart with dose changes marked, 14 days of protein, and a side-effect grid that shows how you feel after each dose.
- **Report:** a 30/60/90-day summary to print or save as PDF for doctor visits. Also exports a spreadsheet (CSV) and backup/restore files.
- **Settings:** medication, schedule, goals, lb/kg (switching converts saved weights) and a repeating calendar reminder (.ics).
- Installs to the home screen, works offline, and has a dark mode.

## Try it on this computer

```powershell
python -m http.server 8765 --directory "C:\Users\saiku\OneDrive\Desktop\dose-and-protein"
```

Then open http://localhost:8765. Opening `index.html` by double-clicking also works, but offline mode and installing need a web server.

## Put it online for free (GitHub Pages)

1. Make a free account at github.com.
2. Create a new **public** repository, for example `dose-and-protein`.
3. Click **Add file → Upload files** and drag in everything from this folder (including the `icons` folder). Commit.
4. Go to **Settings → Pages**. Under "Branch" pick `main` and `/ (root)`, then click **Save**.
5. After a minute it's live at `https://YOUR-USERNAME.github.io/dose-and-protein/`.

Open that link on your phone and add it to your home screen:
- **iPhone (Safari):** Share → Add to Home Screen
- **Android (Chrome):** menu → Install app

Cloudflare Pages and Netlify also host it for free. Their sites let you drag this folder in to publish it.

## Releasing updates

After changing files, raise the version in `sw.js` (`dose-protein-v1` → `dose-protein-v2`) so phones refresh their offline copy.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell and bottom navigation |
| `style.css` | All styling, including dark mode and print layout |
| `app.js` | Everything else: screens, storage, charts, exports |
| `sw.js` | Offline support |
| `manifest.webmanifest` | Lets phones install it as an app |
| `icons/` | App icons |

## Limits to know

- Data lives in the browser on that one device. Clearing site data or switching phones loses it unless you use **Report → Back up**.
- Reminders come from the calendar event, not push notifications. Real push needs a server, which would cost money.
- This is a tracker, not medical advice.
