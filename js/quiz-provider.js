// Quiz providers.
//
// The page only ever talks to a provider through two async methods:
//
//   getQuiz(readingId)
//     -> { readingId, deeper: [readingId], questions: [
//            { id, concept, prompt, options: [{ id, text }] } ] }
//
//   grade(readingId, questionId, answer)
//     -> { correct, feedback, correctOptionId, concept,
//          ifMissed: { revisit, see: [readingId] } }
//
// `answer` is an option id here. A live tutor could accept free text in the
// same argument and build its feedback on the fly; nothing else in the page
// would need to change. Both methods are async for that reason.

export class StaticQuizProvider {
  constructor(baseUrl = 'data/quizzes/') {
    this.baseUrl = baseUrl;
    this.cache = new Map();
  }

  async load(readingId) {
    if (!this.cache.has(readingId)) {
      const request = fetch(`${this.baseUrl}${readingId}.json`).then((res) => {
        if (!res.ok) throw new Error(`No quiz found for ${readingId}`);
        return res.json();
      });
      this.cache.set(readingId, request);
    }
    return this.cache.get(readingId);
  }

  async getQuiz(readingId) {
    const quiz = await this.load(readingId);
    return {
      readingId,
      deeper: quiz.deeper || [],
      // Strip answers and feedback so the page cannot peek.
      questions: quiz.questions.map((q) => ({
        id: q.id,
        concept: q.concept,
        prompt: q.prompt,
        options: q.options.map((o) => ({ id: o.id, text: o.text })),
      })),
    };
  }

  async grade(readingId, questionId, answer) {
    const quiz = await this.load(readingId);
    const question = quiz.questions.find((q) => q.id === questionId);
    if (!question) throw new Error(`Unknown question ${questionId}`);
    const chosen = question.options.find((o) => o.id === answer);
    const right = question.options.find((o) => o.correct);
    return {
      correct: Boolean(chosen && chosen.correct),
      feedback: chosen ? chosen.feedback : '',
      correctOptionId: right.id,
      concept: question.concept,
      ifMissed: question.ifMissed || {},
    };
  }
}
