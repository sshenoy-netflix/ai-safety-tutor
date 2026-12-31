import { StaticQuizProvider } from './quiz-provider.js';
import { recommend } from './recommend.js';
import { Speaker } from './speech.js';

// To plug in a different tutor, replace this one line with any object that
// has the same getQuiz() and grade() methods. See js/quiz-provider.js.
const quizProvider = new StaticQuizProvider();

const ANSWERS_KEY = 'ast:unit1:answers';
const SPEECH_KEY = 'ast:speech';

// ---------- small helpers ----------

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value != null) node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function externalLink(url, text, className) {
  return el('a', { href: url, target: '_blank', rel: 'noopener', class: className }, text);
}

function readStore(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or storage disabled: carry on without saving.
  }
}

function metaLine(reading) {
  return [reading.authors, reading.year, reading.minutes && `${reading.minutes} min`, reading.note]
    .filter(Boolean)
    .join(' · ');
}

// ---------- state ----------

let unit;
let coreOrder = [];
const answers = readStore(ANSWERS_KEY, {}); // { readingId: { questionId: optionId } }
const quizSizes = {}; // { readingId: number of questions }, filled as quizzes load

function completedQuizzes() {
  return coreOrder.filter(
    (id) => quizSizes[id] && Object.keys(answers[id] || {}).length >= quizSizes[id]
  );
}

function updateProgress() {
  const done = completedQuizzes().length;
  document.getElementById('progress').textContent =
    `Quizzes finished: ${done} of ${coreOrder.length}`;
}

// ---------- read aloud ----------

const speechPrefs = readStore(SPEECH_KEY, {});
const speaker = new Speaker(renderPlayer);
speaker.rate = Number(speechPrefs.rate) || 1;
speaker.voiceName = speechPrefs.voiceName || '';

function renderPlayer(state) {
  const player = document.getElementById('player');
  player.hidden = state.status === 'idle';
  document.getElementById('player-label').textContent = state.label;
  document.getElementById('player-count').textContent = state.total
    ? `Part ${Math.min(state.index + 1, state.total)} of ${state.total}`
    : '';
  document.getElementById('player-toggle').textContent =
    state.status === 'paused' ? 'Resume' : 'Pause';
  const note = document.getElementById('speech-note');
  if (state.error) {
    note.textContent = state.error;
    note.hidden = false;
  }
}

function setUpSpeech() {
  const note = document.getElementById('speech-note');
  const voiceSelect = document.getElementById('voice');
  const rateSelect = document.getElementById('rate');
  const paste = document.getElementById('paste');

  if (!speaker.supported) {
    note.textContent = 'This browser has no built-in speech, so read-aloud is unavailable here.';
    note.hidden = false;
    document.getElementById('paste-play').disabled = true;
    voiceSelect.disabled = true;
    rateSelect.disabled = true;
  } else {
    const fillVoices = () => {
      const voices = speaker.voices();
      voiceSelect.replaceChildren(el('option', { value: '' }, 'Browser default'));
      // English voices first; the summaries are in English.
      const sorted = [...voices].sort(
        (a, b) => b.lang.startsWith('en') - a.lang.startsWith('en') || a.name.localeCompare(b.name)
      );
      for (const voice of sorted) {
        voiceSelect.append(el('option', { value: voice.name }, `${voice.name} (${voice.lang})`));
      }
      voiceSelect.value = voices.some((v) => v.name === speaker.voiceName) ? speaker.voiceName : '';
    };
    fillVoices();
    speaker.synth.addEventListener?.('voiceschanged', fillVoices);
    // Stop speech if the page is closed or reloaded mid-sentence.
    window.addEventListener('pagehide', () => speaker.stop());
  }

  rateSelect.value = String(speaker.rate);
  if (!rateSelect.value) rateSelect.value = '1';

  const savePrefs = () => writeStore(SPEECH_KEY, { rate: speaker.rate, voiceName: speaker.voiceName });
  voiceSelect.addEventListener('change', () => {
    speaker.voiceName = voiceSelect.value;
    savePrefs();
  });
  rateSelect.addEventListener('change', () => {
    speaker.rate = Number(rateSelect.value);
    savePrefs();
  });

  // Pasted text is read straight from the box and never stored.
  document.getElementById('paste-play').addEventListener('click', () => {
    if (paste.value.trim()) speaker.speak(paste.value, 'Your pasted text');
  });
  document.getElementById('paste-clear').addEventListener('click', () => {
    if (speaker.label === 'Your pasted text') speaker.stop();
    paste.value = '';
    paste.focus();
  });
  document.getElementById('player-toggle').addEventListener('click', () => {
    if (speaker.status === 'paused') speaker.resume();
    else speaker.pause();
  });
  document.getElementById('player-stop').addEventListener('click', () => speaker.stop());
}

// ---------- reading list ----------

function renderSections() {
  const root = document.getElementById('sections');
  root.replaceChildren();
  for (const section of unit.sections) {
    const core = section.readings.filter((id) => unit.readings[id].kind === 'core');
    const rest = section.readings.filter((id) => unit.readings[id].kind !== 'core');
    root.append(
      el(
        'section',
        { class: 'unit-section', id: `section-${section.id}` },
        el('h2', {}, section.title),
        el(
          'p',
          { class: 'meta' },
          section.note ? `${section.note} ` : '',
          externalLink(section.url, 'This section on the course site')
        ),
        core.map(renderCoreReading),
        rest.length ? renderFurther(rest) : null
      )
    );
  }
  root.setAttribute('aria-busy', 'false');
}

function renderCoreReading(id) {
  const reading = unit.readings[id];
  const quizBody = el('div', { class: 'quiz-body' });
  const quiz = el(
    'details',
    { class: 'quiz', id: `quiz-${id}` },
    el('summary', {}, 'Quiz on this reading'),
    quizBody
  );
  let loaded = false;
  quiz.addEventListener('toggle', () => {
    if (quiz.open && !loaded) {
      loaded = true;
      renderQuiz(id, quizBody).catch(() => {
        loaded = false;
        quizBody.replaceChildren(el('p', { class: 'note' }, 'The quiz could not be loaded. Close and reopen this to try again.'));
      });
    }
  });

  return el(
    'article',
    { class: 'card', id: `reading-${id}` },
    el('span', { class: 'tag' }, 'Core reading'),
    el('h3', {}, reading.title),
    el('p', { class: 'meta' }, metaLine(reading)),
    el(
      'div',
      { class: 'summary' },
      el('span', { class: 'tag' }, 'Summary by Claude'),
      el('p', {}, reading.summary)
    ),
    el(
      'div',
      { class: 'row' },
      externalLink(reading.url, 'Open the original', 'btn primary'),
      speaker.supported
        ? el(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => speaker.speak(`${reading.title}. ${reading.summary}`, `Summary: ${reading.title}`),
            },
            'Listen to summary'
          )
        : null
    ),
    quiz
  );
}

function renderFurther(ids) {
  return el(
    'details',
    { class: 'panel' },
    el('summary', {}, `Further and optional reading (${ids.length})`),
    el(
      'ul',
      { class: 'further' },
      ids.map((id) => {
        const reading = unit.readings[id];
        return el(
          'li',
          { id: `reading-${id}` },
          externalLink(reading.url, reading.title),
          el('div', { class: 'meta' }, metaLine(reading), reading.kind === 'optional' ? ' · optional' : '')
        );
      })
    )
  );
}

// ---------- quiz ----------

async function renderQuiz(readingId, container) {
  container.replaceChildren(el('p', { class: 'hint' }, 'Loading questions…'));
  const quiz = await quizProvider.getQuiz(readingId);
  quizSizes[readingId] = quiz.questions.length;
  const saved = (answers[readingId] ||= {});
  const results = new Map(); // questionId -> graded result
  const resultBox = el('div', { 'aria-live': 'polite' });

  const showResult = () => {
    updateProgress();
    if (results.size < quiz.questions.length) return resultBox.replaceChildren();
    const ordered = quiz.questions.map((q) => results.get(q.id));
    const advice = recommend(ordered, {
      readingId,
      deeper: quiz.deeper,
      coreOrder,
      completed: completedQuizzes(),
      readings: unit.readings,
    });
    resultBox.replaceChildren(renderAdvice(advice, () => {
      answers[readingId] = {};
      writeStore(ANSWERS_KEY, answers);
      renderQuiz(readingId, container);
    }));
  };

  const questionNodes = quiz.questions.map((question, number) => {
    const feedback = el('div', { 'aria-live': 'polite' });
    const buttons = new Map();

    const mark = (optionId, graded) => {
      results.set(question.id, graded);
      for (const [id, button] of buttons) {
        button.disabled = true;
        if (id === graded.correctOptionId) button.classList.add('right');
        else if (id === optionId) button.classList.add('wrong');
      }
      const kind = graded.correct ? 'right' : 'wrong';
      feedback.replaceChildren(
        el(
          'p',
          { class: `feedback ${kind}` },
          el('strong', { class: kind }, graded.correct ? 'Correct. ' : 'Not quite. '),
          graded.feedback
        )
      );
    };

    const choose = async (optionId) => {
      for (const button of buttons.values()) button.disabled = true;
      const graded = await quizProvider.grade(readingId, question.id, optionId);
      saved[question.id] = optionId;
      writeStore(ANSWERS_KEY, answers);
      mark(optionId, graded);
      showResult();
    };

    for (const option of question.options) {
      buttons.set(
        option.id,
        el('button', { class: 'option', type: 'button', onclick: () => choose(option.id) }, option.text)
      );
    }

    return {
      question,
      mark,
      node: el(
        'fieldset',
        { class: 'question' },
        el('legend', {}, `${number + 1}. ${question.prompt}`),
        [...buttons.values()],
        feedback
      ),
    };
  });

  // Restore answers given on an earlier visit.
  for (const item of questionNodes) {
    const optionId = saved[item.question.id];
    if (optionId) item.mark(optionId, await quizProvider.grade(readingId, item.question.id, optionId));
  }

  container.replaceChildren(...questionNodes.map((item) => item.node), resultBox);
  showResult();
}

function renderAdvice(advice, onRetry) {
  const readingLink = (id) => {
    const reading = unit.readings[id];
    const isCore = reading.kind === 'core';
    return isCore
      ? el('a', { href: `#reading-${id}` }, reading.title)
      : externalLink(reading.url, reading.title);
  };

  return el(
    'div',
    { class: 'result' },
    el('h4', {}, `You got ${advice.score} of ${advice.total}`),
    el('p', {}, advice.verdict),
    advice.revisit.length
      ? [
          el('h4', {}, 'Look again at'),
          el('ul', {}, advice.revisit.map((item) => el('li', {}, el('strong', {}, `${item.concept}: `), item.where))),
        ]
      : null,
    advice.next.length
      ? [
          el('h4', {}, 'What to read next'),
          el(
            'ul',
            {},
            advice.next.map((item) => {
              const reading = unit.readings[item.readingId];
              return el(
                'li',
                {},
                readingLink(item.readingId),
                el(
                  'div',
                  { class: 'meta' },
                  `${reading.authors} · ${item.reason}`,
                  reading.kind === 'core' ? '' : ' · suggested from the course’s grouping; we have not summarised it'
                )
              );
            })
          ),
        ]
      : null,
    el('button', { class: 'btn', type: 'button', onclick: onRetry }, 'Try the quiz again')
  );
}

// ---------- start ----------

async function start() {
  setUpSpeech();
  try {
    const res = await fetch('data/unit1.json');
    if (!res.ok) throw new Error('Reading list missing');
    unit = await res.json();
  } catch {
    document.getElementById('sections').replaceChildren(
      el('p', { class: 'note' }, 'The reading list could not be loaded. Reload the page to try again.')
    );
    return;
  }
  coreOrder = unit.sections.flatMap((s) => s.readings).filter((id) => unit.readings[id].kind === 'core');
  renderSections();

  // Learn each quiz's length so progress is right before any quiz is opened.
  await Promise.all(
    coreOrder.map((id) =>
      quizProvider.getQuiz(id).then((quiz) => (quizSizes[id] = quiz.questions.length)).catch(() => {})
    )
  );
  updateProgress();
}

start();
