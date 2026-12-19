import { useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, ShieldAlert, AlertTriangle } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, generateSafeId, handleFirestoreError, OperationType } from '../lib/firebase';
import { QUIZ_QUESTIONS } from '../lib/quizData';
import { CATEGORY_LABELS, CHANNEL_LABELS, type FinalVerdict } from '../types';

interface AwarenessQuizProps {
  user: { uid: string; emailVerified: boolean } | null;
}

const BEST_SCORE_KEY = 'phishdesk_quiz_best';

function readBestScore(): number {
  try {
    const val = Number(localStorage.getItem(BEST_SCORE_KEY) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

export function AwarenessQuiz({ user }: AwarenessQuizProps) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<FinalVerdict | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => readBestScore());
  const [savedToCloud, setSavedToCloud] = useState(false);

  const current = QUIZ_QUESTIONS[index];
  const isCorrect = selected !== null && selected === current.correctAnswer;

  function chooseAnswer(choice: FinalVerdict) {
    if (selected !== null) return;
    setSelected(choice);
    if (choice === current.correctAnswer) {
      setScore((s) => s + 1);
    }
  }

  async function nextQuestion() {
    if (index + 1 < QUIZ_QUESTIONS.length) {
      setIndex((i) => i + 1);
      setSelected(null);
      return;
    }

    setFinished(true);
    const finalScore = score;
    if (finalScore > bestScore) {
      setBestScore(finalScore);
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(finalScore));
      } catch {
        // Ignore storage restrictions
      }
    }

    if (user && user.emailVerified && !savedToCloud) {
      const attemptId = generateSafeId('quiz');
      try {
        await setDoc(doc(db, 'quizAttempts', attemptId), {
          userId: user.uid,
          score: finalScore,
          total: QUIZ_QUESTIONS.length,
          createdAt: serverTimestamp(),
        });
        setSavedToCloud(true);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `quizAttempts/${attemptId}`);
      }
    }
  }

  function restart() {
    setIndex(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
    setSavedToCloud(false);
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header Banner */}
      <section className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[168px] flex items-end">
        <img
          src="/src/assets/images/quiz_campus_desk_1797662286515.jpg"
          alt="Laptop and phone on a minimalist desk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/55 to-slate-900/20" />
        <div className="relative z-10 w-full p-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-white tracking-tight">Scam Awareness Quiz</h1>
            <p className="text-sm text-slate-200 mt-1 max-w-xl">
              Practice classifying 6 realistic campus emails, SMS alerts, and internship offers as Safe, Suspicious, or Scam.
            </p>
          </div>
          <div className="text-white shrink-0">
            <div className="text-xs text-slate-300">Best score</div>
            <div className="text-xl font-semibold font-mono tabular-nums">
              {bestScore} / {QUIZ_QUESTIONS.length}
            </div>
          </div>
        </div>
      </section>

      {finished ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="text-4xl font-semibold font-mono tabular-nums text-slate-900">
            {score} / {QUIZ_QUESTIONS.length}
          </div>
          <h2 className="text-xl font-semibold text-slate-900">
            {score === QUIZ_QUESTIONS.length
              ? 'Sharp eye — you spotted every scenario correctly'
              : score >= 4
                ? 'Solid awareness — review the missed clues below next run'
                : 'Good practice run — watch for urgency and upfront fee traps'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {savedToCloud
              ? 'Your quiz attempt has been saved to your account.'
              : 'Your highest score is saved locally in this browser.'}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Retake quiz
            </button>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="text-xs font-medium text-slate-500 tabular-nums">
              Scenario {index + 1} of {QUIZ_QUESTIONS.length} · {CATEGORY_LABELS[current.category]} ·{' '}
              {CHANNEL_LABELS[current.channel]}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-700">Score: {score}</div>
          </div>

          {/* Simulated Message Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-2.5">
            <div className="text-xs text-slate-500">
              From: <span className="font-mono text-slate-800">{current.sender}</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900">{current.subject}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{current.body}</p>
            {current.link && (
              <div className="pt-1 font-mono text-xs text-red-700 break-all">
                Link shown: {current.link.replace(/^https?:\/\//i, (m) => m.replace('http', 'hxxp'))}
              </div>
            )}
          </div>

          {/* Answer Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { val: 'safe' as const, label: 'Safe', icon: CheckCircle2, color: 'text-emerald-700' },
                { val: 'suspicious' as const, label: 'Suspicious', icon: AlertTriangle, color: 'text-amber-700' },
                { val: 'scam' as const, label: 'Scam', icon: ShieldAlert, color: 'text-red-700' },
              ] as const
            ).map(({ val, label, icon: Icon, color }) => {
              const chosen = selected === val;
              const isAnswer = selected !== null && val === current.correctAnswer;
              let classes = 'border-slate-200 bg-white hover:bg-slate-50 text-slate-900';
              if (isAnswer) classes = 'border-emerald-600 bg-emerald-50 text-emerald-900';
              else if (chosen && !isCorrect) classes = 'border-red-600 bg-red-50 text-red-900';
              else if (selected !== null) classes = 'border-slate-200 bg-slate-50 text-slate-400';

              return (
                <button
                  key={val}
                  type="button"
                  disabled={selected !== null}
                  onClick={() => chooseAnswer(val)}
                  className={`flex items-center justify-center gap-2 py-3 px-4 border rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${classes}`}
                >
                  <Icon className={`w-4 h-4 ${selected === null ? color : ''}`} />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Explanation Feedback */}
          {selected !== null && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className={`text-sm font-semibold ${isCorrect ? 'text-emerald-700' : 'text-red-700'}`}>
                {isCorrect
                  ? `Correct — this message is ${current.correctAnswer}.`
                  : `Not quite — this message should be classified as ${current.correctAnswer}.`}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{current.explanation}</p>
              {current.redFlags.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-1.5">Key warning signs</div>
                  <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                    {current.redFlags.map((rf, i) => (
                      <li key={i}>{rf}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={nextQuestion}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  {index + 1 < QUIZ_QUESTIONS.length ? 'Next scenario' : 'View score'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
