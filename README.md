# AI safety tutor: AGI Strategy, Unit 1

A small study page for people taking BlueDot Impact's
[AGI Strategy course](https://bluedot.org/courses/agi-strategy). This first
version covers one week: Unit 1, The Race to AGI.

It is a work sample for the SPAR project
[Building an AI Safety Context Platform](https://sparai.org/projects/sp27/spar_project_01m9w2t0nteewvbj1nyj0kh6vy).
It is not affiliated with BlueDot Impact.

This page was my idea, and I built it with Claude Code. Claude wrote the code,
the summaries and the quiz questions.

## What it does

- **Lists the unit's readings** with a link to each original: four core
  readings and the further and optional ones, grouped as on the course page.
- **Reads aloud** with the browser's built-in speech: a short summary
  of each core reading, and any text you paste in.
- **Quizzes you** on each core reading, with feedback on every answer.
- **Suggests what to read next** from the answers you got wrong.
- **Works on a phone**: one column, large buttons, light and dark themes.

## Why

The SPAR brief describes people finishing an introductory course and then
stalling: reading is hard to fit into a day, and it is easy to read without
engaging or to read the wrong thing. This page tries the smallest version of
three answers to that: listening, being asked questions, and being pointed
to a next reading.

## Choices worth knowing about

- **No reading text is copied.** The repo and the page hold titles, authors,
  links, and summaries and questions written by Claude. To listen to a full
  reading, open the original and paste it into the page.
- **Pasted text stays in the browser.** It is spoken on the device and is
  never saved or sent anywhere. The only things saved (in `localStorage`)
  are quiz answers and the chosen voice and speed.
- **No server, no API keys, no build step.** Plain HTML, CSS and JavaScript
  modules that GitHub Pages can serve as they are.
- **The quiz is written in advance.** Claude wrote the summaries and
  questions for the four core readings after reading each one in full
  (December 2026).
  The further and optional readings were not read: they are listed by title
  and author only, and when the page suggests one it says the suggestion
  comes from the course's own grouping.

## Run it locally

The page loads JSON with `fetch`, so open it through a local web server and
not as a file:

```
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Layout

```
index.html              the page
css/style.css           styles
js/app.js               renders the page and wires everything together
js/speech.js            read-aloud (browser speech synthesis)
js/quiz-provider.js     where quiz questions and grading come from
js/recommend.js         turns quiz results into "what next"
data/unit1.json         sections, readings, links and summaries
data/quizzes/*.json     one quiz per core reading
```

### Swapping in a live tutor

The page only uses two async methods on a quiz provider:

- `getQuiz(readingId)` returns the questions.
- `grade(readingId, questionId, answer)` returns whether the answer was
  right, feedback, and what to revisit.

`StaticQuizProvider` reads the JSON files. A live AI tutor would be another
object with the same two methods, swapped in on one line at the top of
`js/app.js`. `js/recommend.js` is a pure function and can be replaced the
same way.

### Adding a reading or a quiz

Add the reading to `data/unit1.json` and list its id under a section. For a
core reading, add `data/quizzes/<id>.json` in the same shape as the existing
ones: each option carries its own feedback, and each question says what to
revisit and which readings relate to it.

## Limits

- Read-aloud quality depends on the voices the browser and device provide.
  It was tested in desktop Chromium with a simulated speech engine and has
  not yet been checked on a real phone.
- The course changes over time, so the reading list may drift from the
  course page.
- Multiple-choice questions check recall of the argument more than the
  ability to weigh it.
