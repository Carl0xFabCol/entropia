# Entropía

[Español](README.es.md)

Learn by solving, and light up a square every day. Interactive courses, minigames and Kelvin, an AI tutor that uses your own key. The app is in Spanish.

**[Open Entropía](https://carl0xfabcol.github.io/entropia/)**

> Time always moves forward. You decide its color.

## Learning

- **Courses** (22, with 99 concepts): maths, logic, programming, data, science, AI and everyday life, with six paths. Each course is a board of squares arranged in levels; each concept is 4 to 6 screens where you try first and get the explanation afterwards.
- **Problems** of 19 types, plus explanations and simulators: scales, sliders with a live graph, circuits, graphs, a programmable robot, truth-tellers and liars… After two mistakes you can see the solution.
- **Practice** by concept (no hints, with generated problems), a **placement test** (80% to skip the level) and **spaced repetition** of what you got wrong (1, 2, 5, 12, 30 and 90 days).
- **Games**: 15 minigames with levels, and a **puzzle of the day** that gets harder from Monday to Sunday.
- **Streak**: one concept or 3 problems keep it going. **Charges** (one to start with and another every 5 days, 2 at most) cover a missed day on their own.
- Weekly **leagues** with 10 levels, from Nebula (10 K) to Sirius (9940 K). You compete against your own previous weeks.

To add content, write in `js/learn/courses/` with the shortcuts in `js/learn/dsl.js` (in the options, the first one is the right answer). `npm test` checks that every problem has a solution, that the figures are drawn and that the games can be won.

## Kelvin

- **On the home screen** it tells you what is best for you today: finish what you left halfway, review, practice what you found hard or move on.
- **In the lessons** it sees the problem on screen and asks questions instead of giving the answer. On a computer it stays open at the side; on a phone it appears when you tap it. If you get it wrong, it says what it saw in your answer ("2 out of 5 in place", "you went too far"), with no AI needed.
- **Without an AI key** it gives those diagnoses and written hints; with one, you can also have a conversation.
- **Custom lessons** on any topic, created with your key.
- **Chat**: it knows how your courses are going and what you found hard, accepts voice, saves the conversations and remembers what matters from one to the next.
- **Keys**: in **Ajustes** (Settings) you add a key from OpenRouter, Claude, OpenAI or Google AI Studio. The app talks directly to that provider; there is no Entropía server in between.

## Running it on your computer

There is no build step. With Node installed:

```bash
npm start          # serves the app at http://localhost:5173
npm test           # tests
```

It works offline and installs as an app (PWA). The service worker only runs on `localhost` or over `https`. Once published, the app opens from the saved copy, and a new version applies itself when you change screens; on `localhost` it goes to the network first, so you see changes when you reload.

## Structure

```
index.html, manifest.webmanifest
sw.js                   offline cache
css/app.css             base: colors, buttons, sheets and chat
css/learn.css           courses, games and player
js/app.js               shell: navigation, settings and action dispatch
js/store.js             data in localStorage
js/dates.js             local dates 'YYYY-MM-DD', weeks from Monday to Sunday
js/reminders.js         daily reminder
js/chat.js              Kelvin's screens: chat, keys, models, voice, history and memory
js/ai-agent.js          what Kelvin knows in the chat and how the conversation is sent
js/ai-providers.js      connection to each provider; ai-keys.js keys; ai-models.js model status
js/ai-sessions.js       history and memory; ai-voice.js audio
js/learn/engine.js      XP, streak, charges, leagues and review (pure logic)
js/learn/catalog.js     areas, paths and how each session is put together
js/learn/courses/       the content of the courses
js/learn/checks.js      how each type of problem is marked
js/learn/figures.js     SVG figures
js/learn/widgets.js     interactive pieces; sims.js simulators; games.js minigames; gens.js generators
js/learn/player.js      lesson player
js/learn/tutor.js       Kelvin with AI in the lessons, and custom lessons
js/learn/coach.js       what Kelvin says without AI: advice, answer diagnosis and comments
js/learn/motion.js      animations when pieces move
js/learn/ui.js          screens (home, courses, league, profile, welcome)
tests/                  tests with node:test
```

## Data

Everything lives in the browser (`localStorage`): progress and settings in `entropia:aprender`; Kelvin's keys, conversations and memory in `entropia:ia`. There is no account and no sync between devices.

Up to version 1.0 the app also handled habits, projects and finances (`entropia:v1`). Only what you learned, the theme and the reminder are taken from there; the rest stays saved and unused until you press **Ajustes → Borrar todos los datos** (Settings → Delete all data). That code is in the history (`a63efd7`).

## Licenses

The code is under the [MIT](LICENSE) license. The Inter and Space Grotesk fonts are under the SIL Open Font License 1.1.
