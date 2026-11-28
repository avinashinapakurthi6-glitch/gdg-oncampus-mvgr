import { useEffect, useState } from 'react';
import { MessageSquare, Star } from 'lucide-react';
import type { User } from 'firebase/auth';
import { submitEventFeedback } from '../services/communityService';
import {
  BLUEPRINT_LIMITS,
  type CampusEvent,
  type EventAttendance,
  type EventFeedback,
  type EventRsvp,
} from '../types/community';

interface PastEventFeedbackFormProps {
  event: CampusEvent;
  user: User;
  rsvp: EventRsvp;
  attendance: EventAttendance;
  existingFeedback: EventFeedback | null;
  onFeedbackSaved: () => void;
}

export function PastEventFeedbackForm({
  event,
  user,
  rsvp,
  attendance,
  existingFeedback,
  onFeedbackSaved,
}: PastEventFeedbackFormProps) {
  const [rating, setRating] = useState<number>(existingFeedback?.rating ?? 5);
  const [comment, setComment] = useState<string>(existingFeedback?.comment ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setRating(existingFeedback?.rating ?? 5);
    setComment(existingFeedback?.comment ?? '');
    setStatus(null);
  }, [event.id, existingFeedback]);

  // Strict guard: only render for registered & attended past events
  if (event.status !== 'past' || !rsvp || !attendance) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      await submitEventFeedback(
        event.id,
        user.uid,
        {
          displayName: rsvp.displayName || user.displayName || 'MVGR Student',
          department: rsvp.department,
          yearOfStudy: rsvp.yearOfStudy,
          rating,
          comment,
        },
        existingFeedback
      );
      setStatus({
        type: 'success',
        text: existingFeedback
          ? 'Your session feedback has been updated.'
          : 'Thank you! Your session rating and feedback have been recorded.',
      });
      onFeedbackSaved();
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit feedback.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A73E8]">
            <MessageSquare className="w-4 h-4" />
            <span>Session Feedback · Attended Verified</span>
          </div>
          <p className="text-xs text-slate-500">
            Rate your experience and share comments for {event.title}.
          </p>
        </div>
        <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums shrink-0">
          {rating} / 5
        </span>
      </div>

      {status && (
        <div
          className={`p-3 rounded-lg text-xs font-medium border ${
            status.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {status.text}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">
            Session Rating
          </span>
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Session rating">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= rating;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`Rate ${star} out of 5 stars`}
                  onClick={() => setRating(star)}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-50 border-amber-200 text-amber-500'
                      : 'bg-white border-slate-200 text-slate-300 hover:text-amber-400'
                  }`}
                >
                  <Star className={`w-4 h-4 ${active ? 'fill-amber-400' : ''}`} />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Comments
          </label>
          <textarea
            required
            minLength={BLUEPRINT_LIMITS.feedback.commentMin}
            maxLength={BLUEPRINT_LIMITS.feedback.commentMax}
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="What worked well? Any topics or hands-on improvements you'd like next time?"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting
            ? 'Saving Feedback...'
            : existingFeedback
              ? 'Update Session Feedback'
              : 'Submit Session Feedback'}
        </button>
      </form>
    </div>
  );
}
