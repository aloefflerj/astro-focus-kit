# :star: Astro Focus Kit :star:
## Description
:star: Astro Focus Kit is an app that helps you to deal with web procrastination and lack of focus. It is both a chrome extension and a web app.
- 🚫 The chrome extension is as a website blocker
- 📆 The web app is a task manager

## How to start using it

### Production
#### [**Register your account**]
- Go to [https://astro-focus-kit.web.app/register](https://astro-focus-kit.web.app/register) and register your account, or continue with Google:

  ![image](https://user-images.githubusercontent.com/51006938/204972559-fde79bed-d2de-4721-90ab-ade59c1224d9.png)

#### [**Install the Extension**]
- Go to the [Chrome Web Extension](https://chrome.google.com/webstore) and search for `Astro Focus Kit`. Or simply access this [link](https://chrome.google.com/webstore/detail/astro-focus-kit-extension/eoepehbjoahjnefiddgjgaenfkfbihgm?hl=pt-br)

  ![image](https://user-images.githubusercontent.com/51006938/205776840-3efe82bf-9822-411f-9f99-84130a488c3b.png)

- Click on `Add to Chrome`
- All good to go! You can now proceed to the following section: [Setting Up the Application](https://github.com/aloefflerj/astro-focus-kit#setting-up-the-application)

To try a version from this repo instead, see [Development](#development).

#### [**Setting Up the Application**]

- If possible, pin the extension on chrome extensions

  ![image](https://user-images.githubusercontent.com/51006938/204975229-5c19aa53-dafc-4406-b8f3-ba7b4ee5198b.png)
  
- Click on the extension icon and insert your login and password

  ![image](https://user-images.githubusercontent.com/51006938/204975488-94c3378a-6dfd-4423-98ad-e2ddec879133.png)
  
- The tasks page opens. The website and the extension have separate sign-ins, so log in on the website too if it asks. You only need to do this once in each.


## How to use it
- The `today` page shows today's tasks and how much to study today
- On the `projects` page you keep the next step of each project and the last thing you did in it. When you finish a step, Astro asks what's next. You can add a step to today's tasks, and the `today` page shows the project you updated last
- On the `routines` page you add habits, like exercise, with their weekdays and an optional time. They show up on the `today` page by themselves, with a streak, and never block your sites. One that comes back every month, like a bill, stays there from its day until you tick it
- On the `tracks` page you add anything with an amount to finish, like a book, a college subject or a course. Say how much there is, when it must be finished and on which weekdays you study, and Astro works out today's share. If you miss a day, the rest is spread over the days left. Or choose how much to do each week, on any day, and Astro says when it ends
- On an iPhone, open the site in Safari, tap Share and then "Add to Home Screen" to use it like an app
- On the `team` page you choose a partner. It gains XP and goes up in level when you finish tasks, routines, study targets, goals, and lessons and subjects in Study
- The `world` page is a planet that turns as you drag it. Fences on it are folders for pictures of what you did, like your drawings, and each picture is a strange sheep. Pictures are made smaller (250 KB) and only you can see them, unless you open a fence to visitors. There is room for 12 fences and 500 pictures
- "Visit a planet" takes you to a random planet of someone else, with the fences they opened. Nobody sees who anyone is, and any picture can be reported
- On the `study` page you say what you are studying for, and Claude writes short lessons for you, one at a time. Read, answer from memory, and find out what was right and what was missing. What was weak comes back some days later. Finished lessons, reviews and subjects give XP. It needs Claude to be connected, and keeps nothing about your work: use invented examples
- On the `goals` page you write what you want from the year and link the projects, tracks and routines that move it forward. Tracks and monthly routines show how far they are as a percentage
- On the `today` page you can write something down in a hurry, and sort it later on the `inbox` page: it becomes a task for today or goes to a list
- On the `lists` page you keep lists, like shopping or films to watch. They never block your sites
- On `week` page you can register and manage your tasks:

  ![image](https://user-images.githubusercontent.com/51006938/204976331-1361680e-0ffd-4ee7-87bf-fe35f33c36be.png)
  - Tasks are displayed on a week board
  
- The `journal` page is a weekly newspaper: what you finished and learned, how your routines went and why you gave in to a site, for any week. This week also has a few headlines about AI, tech and security, and posts from people on Bluesky. The sources are in `connector/src/newsSources.ts`

- On `metrics` you can see some insights about your procrastination and productivity based on websites blocked and tasks done.

  ![image](https://user-images.githubusercontent.com/51006938/204976736-045dbaa0-c87c-45e2-94bf-085c67f8874a.png)

- On `settings` page
  - You can set websites domain to block
  
  ![image](https://user-images.githubusercontent.com/51006938/204976881-3f28f12e-9409-469a-b3ff-04be0ae50508.png)
  - You can set the timer for when you choose to procrastinate
  
  ![image](https://user-images.githubusercontent.com/51006938/204976997-2e6ace41-a751-4034-90b4-ef60f29a4ffc.png)
- On `quotes` page you can fetch a random motivational quote

  ![image](https://user-images.githubusercontent.com/51006938/204977153-21c6da65-d0b0-4674-9549-dda030e96e14.png)
  ![image](https://user-images.githubusercontent.com/51006938/204977347-88df03be-379c-48be-9561-69773b63363e.png)

## Google Calendar
Your events next to your tasks, in Today and Week. Astro only reads them: it never changes your calendar, and events don't block sites.

- Open `settings` > `Google Calendar`, connect it and choose which calendars to show
- Press `···` on an event to make it checkable, with all its repeats. Each day is ticked on its own, and gives XP like a task

## Notifications
Reminders on the phone and the computer, also with Astro closed: your day in the morning, routines at their time, tasks and checkable events still open in the evening and, if you want, one at night to fill in your day and events before they start.

- Open `settings` > `Notifications` on each device and turn them on
- On an iPhone, first add Astro to the Home Screen and open it from there
- `Hide details` leaves names out of the lock screen

## Claude
Tell Claude "quero adicionar leite à lista de compras" and it is on your list, from the phone too. Claude can add tasks, list items, notes, routines, tracks and goals, check them off, log progress and tell you what is left for today. It can't delete anything or change your blocked sites.

For Study, say "Help me set up Study in Astro", and later "Write my next lesson" or "Check my answers in Astro". If Claude was connected before Study existed and doesn't know about it, disconnect and connect it again.

- In Astro, open `settings` > `Claude` and copy the address
- In Claude, add a custom connector with it, click **Connect** and confirm on Astro's page
- To disconnect it, use the button on the same page in Astro

## The desktop wizard
A small wizard who walks on your desktop (Windows, or Linux with X11). Click him to see today's tasks, routines and study, tick them, and write something down for the inbox. He reminds you of routines that have a time, and hides while something is in full screen. He is Astrowizzy, drawn in Aseprite: `scripts/export-character.lua` exports the drawing to `desktop/assets/characters`.

- **Windows**: run `desktop/run_windows.bat`. It copies him to `%LOCALAPPDATA%\AstroWizard`, so run it again to update him. It also puts his icon on the desktop, to start him from then on
- **Linux**: run `sudo apt install python3-venv libxcb-cursor0` once, then `desktop/run_linux.sh`
- Choose **Connect** in his bubble and confirm on the website, where you sign in as always. He never sees your password. The sign-in is saved only on that computer
- Right-click him for his size, to start him with the computer, or to disconnect
- **Projects**, in his bubble or menu, opens what a project needs at once: VS Code folders (also in WSL), apps, files and links. Choose them with **Apps**; that list stays on each computer
- **From the phone** (Windows): right-click him and choose **Open projects from my phone**. Each project on the website then has a button that opens it on that computer, within about 15 seconds. He must be running and the computer awake. Only one computer does this: the last one where you chose it. Astro only says which project to open, never what it opens
- **Focus**, in his bubble or menu, blocks your listed sites in Chrome for 25 or 50 minutes, even when today's tasks are done. He stands still meanwhile. A site that is already open is blocked within a minute. "I want to go anyway" still works, and you can stop early. It needs the extension, signed in to the same account
- When you stop a project, he asks what's next and saves it on the `projects` page. He doesn't close the apps
- After you tick your last task on him, sites can stay blocked for up to 5 minutes, until the extension checks again

## Rules
- To keep listening to music, turn on `Allow music on YouTube` in the extension. While YouTube would be blocked, it shows only music videos, playlists skip the others, and opening one of those directly is blocked
- If there is a pending task for today, the block extension will be activated

  [**Web View**]
  
  ![image](https://user-images.githubusercontent.com/51006938/204977890-2ec23c78-ef41-4afd-9d0b-5cd034b99c5e.png)

  [**Extension View**]
  
  ![image](https://user-images.githubusercontent.com/51006938/204977709-fd962829-9b59-42da-9faa-0b087e8754b6.png)
  
  - Lets say I have a pending task for today and try to access facebook
    - I should be redirected to the block page
    
      ![image](https://user-images.githubusercontent.com/51006938/204978324-d40feece-6e83-4d03-893d-184bac286fe9.png)
    - You can choose to go back to tasks page and accept the block
    - Else you can choose to keep procrastinating. In this case you should tell a reason on why do you want to do that
    
      ![image](https://user-images.githubusercontent.com/51006938/204978578-1f9da780-1534-418b-a8c6-6551db6d447a.png)
     
    - You will be redirected to the site you were trying to procrastinate and a timer will be shown on the extension displaying how many minutes you have until the site will be blocked again. It is a "procrastination session".
    
      ![image](https://user-images.githubusercontent.com/51006938/204978878-3dba1e16-a30d-4082-af0a-b59506a3dfdb.png)

#### Hope you like it 😉

## Development

Everything is in this repo:

| Folder | What it is |
|---|---|
| `web/` | React web app |
| `extension/` | Chrome extension |
| `shared/` | Blocking logic and Firestore access, used by both |
| `firebase/` | Firestore security rules and their tests |

There is no server: both apps use Firebase Auth and Firestore directly. Locally they use the Firebase
emulators, so you don't need a Firebase project.

You need Node 22 or later and Java 25 or later (for the emulators).

```bash
npm install
npm run emulators                 # Auth and Firestore, on your computer
npm run dev                       # web app, http://localhost:5173
npm run dev -w @afk/extension     # builds the extension into extension/dist
```

Run each of the last three in its own terminal. To load the extension, open `chrome://extensions`, turn
on `Developer mode`, choose `Load unpacked` and select `extension/dist`.

| Check | Command |
|---|---|
| Unit tests | `npm test` |
| Rules and data tests (stop the emulators first) | `npm run test:emulator` |
| Types and lint | `npm run typecheck`, `npm run lint` |

Pushes to `main` are tested and deployed by GitHub Actions. See [docs/deploy-setup.md](docs/deploy-setup.md).
