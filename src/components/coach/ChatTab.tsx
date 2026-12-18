import React, { useEffect, useRef, useState } from 'react';
import { useCoachChat, useSuggestions } from '../../hooks/useCoach';
import { useSpeechInput } from '../../hooks/useSpeechInput';
import { MAX_MESSAGE } from '../../lib/coach';
import { errorMessage } from '../../lib/errors';
import type { WeightUnit } from '../../lib/units';
import type { ChatMessage } from '../../types/coach';
import { Notice } from '../form';
import { Icon, iconButton } from '../ui';
import { LiftCard } from './LiftCard';

// Everything here can be answered from the data the server adds to a question.
const QUESTIONS = [
  'How is my training going?',
  'What should I aim for in my next workout?',
  'Am I eating enough protein?',
  'Is my weight moving towards my goal?',
  'Where am I stuck?',
];

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const Emblem: React.FC = () => (
  <span className="w-9 h-9 rounded-full bg-surface-container-high border border-primary-container/40 flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(249,115,22,0.35)]">
    <Icon name="neurology" filled className="text-[20px] text-primary-container" />
  </span>
);

export const ChatTab: React.FC<{ unit: WeightUnit }> = ({ unit }) => {
  const { messages, send, clear } = useCoachChat();
  const recent = useSuggestions().data?.slice(0, 2) ?? [];
  const [text, setText] = useState('');
  const speech = useSpeechInput((spoken) => setText((typed) => `${typed} ${spoken}`.trim().slice(0, MAX_MESSAGE)));
  const end = useRef<HTMLDivElement>(null);
  const count = messages.length;
  useEffect(() => {
    if (count > 0) end.current?.scrollIntoView({ block: 'end' });
  }, [count, send.isPending]);

  const ask = (question: string) => {
    const content = question.trim();
    if (!content || send.isPending) return;
    setText('');
    // After a failure the question goes back into the box, unless something new was typed.
    send.mutate({ id: crypto.randomUUID(), content, history: messages }, {
      onError: () => setText((typed) => typed || content),
    });
  };

  return (
    <div className="space-y-4 pb-24">
      {count === 0 && !send.isPending ? (
        <section className="flex gap-2.5 items-start">
          <Emblem />
          <div className="flex-1 min-w-0 space-y-3">
            <p className="text-sm">
              <strong className="font-headline">Vortex AI</strong>
              <span className="block text-on-surface-variant">
                Ask about training, food or your progress. I can see your goal, targets, last workouts, recent calories and weight trend.
              </span>
            </p>
            {recent.map(({ lift }) => <LiftCard key={lift.exercise_id} lift={lift} unit={unit} />)}
          </div>
        </section>
      ) : (
        <div className="flex justify-end">
          <button type="button" disabled={send.isPending} onClick={clear}
            className="text-xs font-bold text-outline hover:text-on-surface cursor-pointer disabled:opacity-50">
            New chat
          </button>
        </div>
      )}

      <div aria-live="polite" className="space-y-4">
        {messages.map((message) => <Message key={message.id} message={message} unit={unit} />)}
        {send.isPending && (
          <p role="status" className="flex items-center gap-2 pl-12 text-xs font-semibold text-primary-container animate-pulse">
            Vortex AI is looking at your data…
          </p>
        )}
      </div>
      {send.isError && <Notice kind="error">{`${errorMessage(send.error)} Your question is still in the box below.`}</Notice>}
      {speech.problem && <Notice kind="error">{speech.problem}</Notice>}

      <div className="space-y-2">
        <p className="font-headline text-[11px] font-bold uppercase tracking-wider text-outline flex items-center gap-1.5">
          <Icon name="lightbulb" className="text-[16px] text-primary-container" /> Recommended inquiries
        </p>
        <div className="flex flex-wrap gap-2">
          {QUESTIONS.map((question) => (
            <button key={question} type="button" disabled={send.isPending} onClick={() => ask(question)}
              className="px-3.5 py-1.5 rounded-full bg-surface-container-low border border-surface-container-high hover:border-primary-container/50 text-xs text-left transition-colors cursor-pointer disabled:opacity-50">
              {question}
            </button>
          ))}
        </div>
      </div>
      <div ref={end} className="scroll-mb-40" />

      <form className="fixed bottom-20 md:bottom-4 inset-x-0 md:left-64 z-40 px-4 pointer-events-none"
        onSubmit={(event) => {
          event.preventDefault();
          ask(text);
        }}>
        <div className="pointer-events-auto bg-surface-container-lowest/95 backdrop-blur-2xl p-1.5 pl-4 rounded-full border border-surface-container-highest shadow-[0_8px_32px_rgba(0,0,0,0.8)] flex items-center gap-1 max-w-lg md:max-w-xl mx-auto">
          <input aria-label="Your question" placeholder={speech.listening ? 'Listening…' : 'Ask Vortex AI…'} maxLength={MAX_MESSAGE}
            value={text} onChange={(event) => setText(event.target.value)} autoComplete="off"
            className="flex-1 min-w-0 bg-transparent py-2 text-sm outline-none placeholder:text-outline" />
          {speech.supported && (
            <button type="button" aria-pressed={speech.listening} onClick={speech.toggle}
              aria-label={speech.listening ? 'Stop listening' : 'Speak your question'}
              className={`${iconButton} ${speech.listening ? 'text-primary-container animate-pulse' : ''}`}>
              <Icon name="mic" filled={speech.listening} className="text-[20px]" />
            </button>
          )}
          <button type="submit" aria-label="Send" disabled={send.isPending || text.trim() === ''}
            className="w-11 h-11 shrink-0 rounded-full bg-gradient-to-tr from-primary-container to-secondary flex items-center justify-center text-surface-container-lowest active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            <Icon name="arrow_upward" className="text-[20px] font-bold" />
          </button>
        </div>
      </form>
    </div>
  );
};

/** Plain text only: React escapes whatever the AI wrote. */
const Message: React.FC<{ message: ChatMessage; unit: WeightUnit }> = ({ message, unit }) => {
  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[85%] w-fit">
        <p className="bg-surface-container-high border border-surface-container-highest p-3.5 rounded-2xl rounded-tr-sm text-sm whitespace-pre-line break-words">{message.content}</p>
        <p className="mt-1 pr-1 text-right text-[11px] text-outline">{timeOf(message.at)}</p>
      </div>
    );
  }
  return (
    <div className="flex gap-2.5 items-start">
      <Emblem />
      <div className="flex-1 min-w-0 space-y-1">
        <p className="text-[11px] text-outline"><strong className="font-headline text-xs text-on-surface">Vortex AI</strong>{` · ${timeOf(message.at)}`}</p>
        <div className="bg-surface-container-low border border-surface-container-high p-4 rounded-2xl rounded-tl-sm shadow-[0_0_20px_rgba(249,115,22,0.1)] space-y-3">
          <p className="text-sm leading-relaxed whitespace-pre-line break-words">{message.content}</p>
          {message.recommendations.length > 0 && (
            <ul className="space-y-1.5 text-sm text-on-surface-variant">
              {message.recommendations.map((tip) => (
                <li key={tip} className="flex gap-2 break-words"><Icon name="check" className="text-[16px] text-secondary mt-0.5" /><span className="min-w-0">{tip}</span></li>
              ))}
            </ul>
          )}
          {message.lifts.map((lift) => <LiftCard key={lift.exercise_id} lift={lift} unit={unit} />)}
        </div>
      </div>
    </div>
  );
};
