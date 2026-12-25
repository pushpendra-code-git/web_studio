# The PCStudio

A responsive learning platform with student accounts, skill and government-exam tracks, creator videos, free demos, protected lessons, saved learning progress, and Razorpay checkout hooks.

## Run locally

Requires Node.js 20 or newer.

```powershell
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). The site includes a searchable course catalog, government-exam and skill paths, free demo classes, an animated platform-tour short, student accounts, protected lessons, and saved lesson progress. The SQLite database is created automatically under `data/`.

If port 3000 is already serving an older app instance, start this project on a free port in PowerShell:

```powershell
$env:PORT = "3006"
npm start
```

Then open `http://localhost:3006`. To verify the media API, open `http://localhost:3006/api/media-library`; it should return JSON containing `videos`, `audio`, and `pdfs` arrays. A 404 means the browser is connected to a server instance without this project's media route; stop that instance from its owning terminal and restart from this project folder.

Run the API and payment-flow tests with:

```powershell
npm test
```

## Brand settings and appearance

Edit public social/contact destinations in `public/config.js`. The Privacy, Terms (`TERM_URL`), and Refund Policy links open the dedicated bilingual policy page. Edit the policy copy and its `lastUpdated` date in `public/policies.json`; the page loads this file separately from its code. Review the draft text—especially refund eligibility and timing—and get appropriate legal review before relying on it for production. `WHATSAPP_LINK` opens the configured WhatsApp destination. Set `CONTACT_EMAIL` to a valid address to enable the enquiry form: it validates the visitor's details and prepares an email draft for the visitor to review and send. The form does not send or store enquiry details on the server. Do not put secrets in this browser-loaded file. The interface supports English and Hindi plus light and dark themes. Language and theme preferences are saved in the browser's local storage.

## Razorpay test checkout

Copy `.env.example` to `.env`, add Razorpay **test-mode** credentials, then restart the server:

```text
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

Set the Razorpay webhook URL to `https://your-domain/api/payments/webhook` and subscribe to `payment.captured`. UPI availability depends on the Razorpay account and its checkout configuration. Do not put secret keys in frontend code. Real checkout requires valid provider credentials and an HTTPS deployment.

## Course content

The starter catalog, sample prices, demo classes, and lesson metadata live in `catalog.js`. `priceInr` is the listed price; optional `discountPercent` values produce the rounded offer price used by both the catalog and Razorpay order. The current 30% offers are on `digital-marketing` and `career-communication`; all other course prices remain unchanged. Newly paid enrollments have 365 days of access; pre-existing enrollment rows without an expiry remain active. The demo-class list is also available from `GET /api/demo-classes`; the first demo uses the creator video with cleaned Hindi narration and low-volume sound effects in `public/media/`. The platform tour is a short, animated in-page presentation. Replace sample prices, course details, and video IDs with content you own or are licensed to distribute before launch. Lesson access is restricted to signed-in students enrolled in that course.

## Doubt session roles

Students must sign in to submit a doubt or view the board. A student can see their own pending doubts and all answered doubts; only admins can see every doubt, reply, or change its status. Replies mark a doubt answered, and answered doubts can be reopened by an admin. Optional PNG, JPEG, or WebP images are validated and limited to 1 MB.

New accounts receive the `student` role. To grant admin access to an already registered account, run this locally from the project folder (the command uses the same `DB_PATH` setting as the server):

```powershell
npm run admin:grant -- owner@example.com
```

Admin roles cannot be assigned through public registration. After granting the role, sign out and sign back in for the account session to reflect it.

## Local media library

The searchable PDF, video, and audio sections are driven by `data/mediaLibrary.json`, served read-only by `GET /api/media-library`. Add each new file to the manifest and keep it in its existing source folder: `assets/videso/` for videos, `assets/auidos/` for audio, and `assets/books-pdf/` for PDFs. Express exposes only those folders under `/media-library/videos/`, `/media-library/audio/`, and `/media-library/pdfs/`; video and audio players preload metadata rather than downloading full files up front.

The Content Manager accepts local media files or HTTPS URLs. Uploads and their metadata are stored in the current browser's IndexedDB; they are not sent to the server or shared with other visitors. **Export updated JSON** downloads the combined manifest metadata and URLs, but does not embed uploaded file binaries. To publish a local upload, copy its file into the matching `assets/` folder and update its `src` in the exported manifest.

## Before production

This is a working starter, not a fully operated marketplace. Configure Razorpay and HTTPS, use managed backups and database operations, add account recovery and support workflows, and review applicable privacy, tax, consumer, and content-licensing requirements before accepting real payments.
