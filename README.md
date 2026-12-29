# BriefReady by Cyber Pulse

**No proof, no entry.** Paste a client’s project request. BriefReady keeps only what the client really said in the brief, shows what is vague or missing, and ranks the questions to send.

Team **Cyber Pulse**: Antra Priyadarshini (team leader), Ayush Kumar, Shiksha Rawat, Akanksha Mishra, Md Akil Akhtar, Kavya Nirmal. Round 3: The Finish.

## The core workflow

1. **Paste** a request in English or Hinglish, or pick one of four samples. The saree shop sample is reviewed when the page opens.
2. **Review.** Every point is labelled **Confirmed** or **Unclear** with the client’s exact words. Decisions the request never settles are listed as **Missing**. Click a point to highlight its words in the original request.
3. **Brief and checklist.** Filled only from confirmed points; every open field reads “To be confirmed”. Any field can be edited, and edits are marked “Edited by you”, never “Confirmed”. Checklist items you add are marked “Added by you”.
4. **Copy.** Copy the brief as text or Markdown, download it as a .txt file, or copy the client questions as one message for WhatsApp or email.

## Our three improvements (named in Round 1)

- **Proof Gate.** Plain code, not AI, decides what may enter the brief. A proposal is blocked if its quote is not in the request or if it adds a number the quote does not have; a quote with a vague word can only be Unclear. The **Blocked tray** shows what a generic draft would have assumed (online payments, logo design, page text written by the builder…) and turns each into an optional question. “Test the Proof Gate” runs a made-up AI answer with three planted mistakes through the gate.
- **Two Readings.** Vague words such as “modern”, “simple”, “ASAP”, “badhiya” and “budget kam hai” get two possible meanings and what each changes. Readings appear in the review and the questions, never in the brief.
- **Start Map.** A fixed rule table links each deliverable to the answers it needs. The app counts what waits on each answer and ranks the questions by how much work they free. The same request always gives the same order.

## How it is built

```
Request ─► Rules (browser) ─┐
                            ├─► Proof Gate ─► Confirmed / Unclear / Blocked ─► Decisions ─► Start Map ─► Brief, questions
Optional AI (server) ───────┘
```

| Part | File |
|---|---|
| Rules reader | `src/lib/extract.ts`, `src/lib/vocab.ts` |
| Proof Gate | `src/lib/gate.ts`, `src/lib/text.ts` (`locate`) |
| Decisions, Start Map, questions, Blocked tray | `src/lib/analyze.ts` |
| Brief, checklist, copy text | `src/lib/brief.ts` |
| Page | `src/main.ts`, `src/style.css` |
| Optional AI route | `netlify/functions/review.mts` |

- TypeScript, Vite, plain CSS, Inter and Space Grotesk (Fontsource). No framework and no database.
- The page runs fully in the browser, so it opens instantly and works with no server.
- **Optional AI:** set `GEMINI_API_KEY` on Netlify to turn on `/api/review`. It masks phone numbers and emails, limits text to 5,000 characters, times out after 15 seconds and limits repeated requests. It only proposes points with quotes; the browser sends every one through the same Proof Gate. Without a key the site says “Rules only”.
- Drafts are saved in the browser’s local storage only.

## Run it

```bash
npm install
npm run dev     # local site
npm test        # unit tests
npm run build   # static site in dist/
```

## Known limitations

- The rules are written for small website projects; other project types find fewer points.
- Unusual wording can be missed; the user can edit every field.
- The Proof Gate proves the client wrote the words, not that they were understood correctly. A person must still review the brief.

## Disclosures

- New code, written in a new repository during the Round 2 build window.
- Much of the code was written with an AI assistant (Claude), as the event rules allow.
- Sample requests were written by the team; the businesses are fictional.
