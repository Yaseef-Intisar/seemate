# SeeMate backend: drafting guide

Open this file side by side with each `.excalidraw` page (right-click the tab → *Split Right*).

Colours: 🔵 blue = frontend · 🟢 green = backend (you) · 🟠 orange = files and outside services · ⭐ = extra (only if there's time)

---

## Page 1: Mind map (`1-mindmap.excalidraw`)
"SeeMate Backend" in the centre, with 7 branches:

1. **Users**: Volunteer (agreed to guidelines? people helped), Visually impaired user (makes requests). Both have ID, name, password.
   *Why:* the app has to know who's who.
2. **Requests**: Photo, Video, Video call ⭐. Each has ID, who asked, description, status, AI description.
   *Why:* the core of the app.
3. **Answers**: which request, which volunteer, the text. Voice answer ⭐.
   *Why:* one request can have many answers.
4. **Rules**:
   - A volunteer must agree to the guidelines first
   - Only blind users ask, and only volunteers answer
   - No answering the same request twice
   - No answering closed requests
   - Only 1 volunteer per video call ⭐
   - A broken rule → **throw an exception** → the phone shows an error
5. **Saving (files)**: users.txt, requests.txt, answers.txt, notifications.txt ⭐, and a media/ folder. Save after every change, load at startup.
6. **Server**: receives from the phone → calls the Java method → sends the answer back. 12 endpoints (see Page 2).
7. **AI + extras ⭐**: instant AI photo description, "Ask a volunteer", video call room link, notifications, badges / volunteer hours.

---

## Page 2: Phone ↔ backend flow (`2-phone-to-backend-flow.excalidraw`)
4 columns: **PHONE → SERVER → MANAGER → FILES / AI**

**Flow 1: a volunteer taps "Help her/him"**
1. Phone sends `POST /api/requests/{id}/answers`
2. Server receives it and calls the manager
3. Manager: is the request closed? → yes → ❌ `RequestClosedException`
4. Manager: already answered by this volunteer? → yes → ❌ `DuplicateAnswerException`
5. Manager: add the answer to the array, count++, helped++ → save to answers.txt
6. Server sends "success" (or the error message) → phone shows "Thanks!" (or a red error)

**Flow 2 (practise this yourself): a blind user sends a photo request.** Hint: there's an extra step where the photo goes to the 🟠 AI and its description comes back.

### The endpoints
| Screen | Endpoint |
|---|---|
| Sign up / log in | `POST /api/register`, `POST /api/login` |
| Agree to guidelines | `POST /api/volunteer/agree` |
| Send a photo request | `POST /api/requests` |
| Ask a volunteer | `POST /api/requests/{id}/escalate` |
| Volunteer's open list | `GET /api/requests/open` |
| Open one request | `GET /api/requests/{id}` |
| Answer ("Help her/him") | `POST /api/requests/{id}/answers` |
| Read answers | `GET /api/requests/{id}/answers` |
| Quit / close | `POST /api/requests/{id}/close` |
| Stats / history | `GET /api/volunteer/stats` |
| ⭐ Video call | `POST /api/calls`, `POST /api/calls/{id}/join`, `POST /api/calls/{id}/end` |
| ⭐ Notifications | `GET /api/notifications` |

---

## Page 3: The life of a request (`3-request-lifecycle.excalidraw`)
Draw the statuses as bubbles joined by arrows:

- **Photo/video:** `AI_ANSWERED` → ("Ask a volunteer") → `OPEN` (volunteers answer, the helped count goes up) → ("Quit") → `CLOSED`. You can also go straight from `AI_ANSWERED` to `CLOSED` if the AI was enough.
- **Video call ⭐:** `WAITING` → (1 volunteer joins) → `IN_CALL` → (end call) → `ENDED`. A 2nd volunteer trying to join gets `CallAlreadyTakenException`.

*Why it matters:* the status decides what's allowed.

---

## Check you understood it
1. Which part of the backend does the phone talk to directly?
2. Where do the rules get checked, and what happens when one is broken?
3. Why are answers stored separately from requests?
4. What happens to the data if you never save to files?
5. What status does a request have right after the AI answers?
6. Why can a photo request have 5 answers, but a video call only 1 volunteer?
