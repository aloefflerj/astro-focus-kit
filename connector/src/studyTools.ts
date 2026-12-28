import { dayNumber } from '@afk/shared';
import {
  addLesson,
  createSubject,
  getLesson,
  getStudyProfile,
  giveVerdict,
  listLessons,
  listSubjects,
  MAX_STEPS,
  MIN_STEPS,
  nextMove,
  nextStep,
  planSubject,
  progressOf,
  saveStudyProfile,
  StudyError,
  type Lesson,
  type Subject,
} from '@afk/shared/study';
import { z } from 'zod';
import { simplify } from './names';
import {
  ADDS,
  day,
  Problem,
  READS,
  reward,
  text,
  tool,
  type Context,
  type Tool,
} from './toolKit';

export const STUDY_INSTRUCTIONS = `Study is where the user learns for a role. Start with read_study. The path: profile, subjects the user agrees to, a starting check for each (questions only), a plan for what is missing, then one lesson at a time, written with how the earlier ones went in mind.
Lessons use the profile's language, take about 10 minutes, and cite only sources you opened. Ask for reasoning, decisions or code, not definitions.
To check answers, read the lesson first. Pass on the main points, not the wording, and be honest about what is missing. Leave a review when something was weak.
Study keeps only the user's own plans. Never save anything about their employer or clients: no names, code, tickets, data or internal details, even if you can see them with other tools. Use invented companies and products. If an answer has such details, tell the user and don't repeat them in the feedback.`;

const optional = (max: number) => z.string().trim().max(max);
const minutes = z.int().min(1).max(60);
const questions = (max: number) =>
  z
    .array(
      z.object({
        ask: text(2000),
        code: z.boolean().default(false).describe('The answer is code'),
      })
    )
    .min(1)
    .max(max);

/** Why Study refused something is worth telling Claude. */
async function explained<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof StudyError) throw new Problem(error.message);
    throw error;
  }
}

function whatIsNext(subject: Subject, lessons: Lesson[]): string {
  const open = lessons.find(
    ({ kind, status }) => kind !== 'review' && status !== 'done'
  );
  switch (nextMove(subject, lessons)) {
    case 'check':
      return 'Write the starting check';
    case 'plan':
      return 'Plan the lessons';
    case 'lesson':
      return `Write the lesson "${subject.plan[nextStep(subject, lessons)!]}"`;
    case 'answer':
      return `The user answers "${open?.title}"`;
    case 'verdict':
      return `Check the answers of "${open?.title}"`;
    case null:
      return 'Nothing';
  }
}

async function overview({ db, uid }: Context) {
  const [profile, subjects, lessons] = await Promise.all([
    getStudyProfile(db, uid),
    listSubjects(db, uid),
    listLessons(db, uid),
  ]);
  return {
    profile,
    subjects: subjects.map((subject) => {
      const mine = lessons
        .filter(({ subjectId }) => subjectId === subject.id)
        .sort((a, b) => a.createdAt - b.createdAt);
      const { id, name, why, status, plan } = subject;
      return {
        id,
        name,
        why,
        status,
        plan,
        progress: progressOf(subject, mine),
        next: whatIsNext(subject, mine),
        lessons: mine.map(({ id, kind, title, status, openDay }) => ({
          id,
          kind,
          title,
          status,
          openDay,
        })),
      };
    }),
  };
}

export const studyTools: Tool[] = [
  tool({
    name: 'read_study',
    title: 'See Study',
    description:
      'The study profile, the subjects with their lessons, and what comes next in each. With lesson_id, everything in one lesson: reading, questions, answers and feedback.',
    schema: z.object({ lesson_id: z.string().optional() }),
    annotations: READS,
    run: async (context, { lesson_id }) => {
      if (lesson_id === undefined) return overview(context);
      const found = await getLesson(context.db, context.uid, lesson_id);
      if (!found)
        throw new Problem(`No lesson has the id ${lesson_id}. Read again.`);
      const { questions, answers, answeredAt, ...sheet } = found.sheet;
      return {
        ...found.lesson,
        ...sheet,
        questions: questions.map((question, index) => ({
          ...question,
          answer: answers[index],
        })),
        answered_at: answeredAt,
      };
    },
  }),

  tool({
    name: 'set_study_profile',
    title: 'Set the study profile',
    description:
      "What the user is studying for. Only their own plans, in their words, and nothing about their employer. What isn't given stays as it is.",
    schema: z.object({
      role: text(200).optional().describe('What they are studying for'),
      expectations: optional(3000).optional(),
      gaps: optional(3000).optional().describe('What feels weak'),
      week_minutes: z.int().min(10).max(3000).optional(),
      language: text(40).optional().describe('The one to write lessons in'),
    }),
    annotations: { ...ADDS, idempotentHint: true },
    run: async (
      { db, uid },
      { role, expectations, gaps, week_minutes, language }
    ) => {
      const old = await getStudyProfile(db, uid);
      const profile = {
        role: role ?? old?.role,
        expectations: expectations ?? old?.expectations ?? '',
        gaps: gaps ?? old?.gaps ?? '',
        weekMinutes: week_minutes ?? old?.weekMinutes,
        language: language ?? old?.language,
      };
      if (!profile.role || !profile.weekMinutes || !profile.language)
        throw new Problem(
          'There is no profile yet: ask the user for role, week_minutes and language.'
        );
      const { role: goal, weekMinutes, language: words } = profile;
      const saved = { ...profile, role: goal, weekMinutes, language: words };
      await saveStudyProfile(db, uid, saved);
      return saved;
    },
  }),

  tool({
    name: 'add_study_subject',
    title: 'Add a study subject',
    description:
      'Adds something to learn, after the user agreed to it. A starting check comes next.',
    schema: z.object({
      name: text(100),
      why: optional(500)
        .default('')
        .describe('How it helps with what they are studying for'),
    }),
    annotations: ADDS,
    run: async ({ db, uid, now }, { name, why }) => {
      const same = (await listSubjects(db, uid)).find(
        (subject) => simplify(subject.name) === simplify(name)
      );
      if (same) return { id: same.id, name: same.name, alreadyThere: true };
      return { id: await createSubject(db, uid, { name, why }, now), name };
    },
  }),

  tool({
    name: 'plan_study_subject',
    title: 'Plan the lessons of a subject',
    description:
      'Sets the titles of all the lessons of a subject, in order, after its starting check. Calling it again changes the ones not written yet.',
    schema: z.object({
      subject_id: z.string(),
      lessons: z
        .array(text(150))
        .min(MIN_STEPS)
        .max(MAX_STEPS)
        .describe('Titles'),
    }),
    annotations: { ...ADDS, idempotentHint: true },
    run: async ({ db, uid }, { subject_id, lessons }) => {
      await explained(planSubject(db, uid, subject_id, lessons));
      return { subject_id, lessons };
    },
  }),

  tool({
    name: 'add_study_lesson',
    title: 'Write a lesson',
    description:
      'Adds the starting check of a subject, or its next planned lesson, which takes its title from the plan. Only one at a time.',
    schema: z.object({
      subject_id: z.string(),
      kind: z.enum(['check', 'lesson']),
      minutes: minutes.describe('To read and answer'),
      reading: optional(20_000)
        .default('')
        .describe('Markdown, without images. Empty for a check'),
      sources: z
        .array(
          z.object({
            title: text(200),
            url: z
              .string()
              .max(500)
              .regex(/^https:\/\/\S+$/, 'Use an https address'),
          })
        )
        .max(5)
        .default([])
        .describe('Only pages you opened'),
      questions: questions(5),
    }),
    annotations: ADDS,
    run: async (
      { db, uid, today, now },
      { subject_id, kind, minutes, reading, sources, questions }
    ) => {
      if (kind === 'lesson' && !reading)
        throw new Problem('A lesson needs its reading.');
      const subject = (await listSubjects(db, uid)).find(
        ({ id }) => id === subject_id
      );
      const id = await explained(
        addLesson(
          db,
          uid,
          {
            subjectId: subject_id,
            kind,
            title: `Starting check: ${subject?.name}`,
            minutes,
            reading,
            sources,
            questions,
          },
          today,
          now
        )
      );
      return { id };
    },
  }),

  tool({
    name: 'give_study_feedback',
    title: 'Check the answers of a lesson',
    description:
      'Saves what you thought of the answers, after reading them. A lesson or review with the main points right is passed and gives XP; otherwise the user tries again. A starting check has known instead of passed.',
    schema: z.object({
      lesson_id: z.string(),
      answered_at: z.int().describe('As it was when you read the answers'),
      passed: z.boolean().optional().describe('For a lesson or a review'),
      known: z
        .boolean()
        .optional()
        .describe('For a starting check: the subject needs no lessons'),
      right: optional(4000).describe('What was right'),
      missing: optional(4000).default('').describe('What was missing or wrong'),
      example: optional(4000).default('').describe('A good answer, if useful'),
      review: z
        .object({
          day: day.describe('2 to 30 days from today'),
          minutes,
          questions: questions(3),
        })
        .optional()
        .describe('New questions on what was weak, for a passed lesson'),
    }),
    annotations: ADDS,
    run: async (
      { db, uid, today, now },
      { lesson_id, answered_at, passed, known, review, ...feedback }
    ) => {
      const found = await getLesson(db, uid, lesson_id);
      if (!found)
        throw new Problem("This lesson isn't here anymore. Read again.");
      const isCheck = found.lesson.kind === 'check';
      const verdict = isCheck ? known : passed;
      if (verdict === undefined || (isCheck ? passed : known) !== undefined)
        throw new Problem(
          isCheck
            ? 'This is a starting check: use known, and not passed.'
            : 'Use passed, and not known: that is for a starting check.'
        );
      if (review) {
        const away = dayNumber(review.day) - dayNumber(today);
        if (away < 2 || away > 30)
          throw new Problem(`A review is 2 to 30 days after ${today}.`);
      }
      const { kind, subjectId, ...result } = await explained(
        giveVerdict(
          db,
          uid,
          lesson_id,
          {
            answeredAt: answered_at,
            passed: verdict,
            feedback,
            review: review ?? null,
          },
          today,
          now
        )
      );
      if (kind === 'check' || !result.done) return result;

      const { partner } = await reward(
        db,
        uid,
        { kind, id: lesson_id, day: today },
        true
      );
      if (!result.subjectDone) return { ...result, partner };
      const { partner: more } = await reward(
        db,
        uid,
        { kind: 'subject', id: subjectId, day: today },
        true
      );
      if (!partner || !more) return { ...result, partner: more ?? partner };
      return {
        ...result,
        partner: {
          ...more,
          xp: partner.xp + more.xp,
          leveledUp: partner.leveledUp || more.leveledUp,
        },
      };
    },
  }),
];
