import { useEffect, useState } from 'react';
import { Award, Calendar, CheckCircle2, Clock, Download, MapPin, Star, Users, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { resolveEventImage } from '../data/starterChapterData';
import { formatEventDate, formatEventTimeRange } from '../lib/formatters';
import {
  adminRemoveRsvpAndAutoPromote,
  cancelAtomicRsvp,
  fetchEventAttendanceList,
  fetchEventFeedbackList,
  fetchEventRsvps,
  fetchEventWaitlist,
  joinWaitlist,
  leaveWaitlist,
  promoteWaitlistedUsers,
  submitAtomicRsvp,
} from '../services/communityService';
import {
  MVGR_DEPARTMENTS,
  YEARS_OF_STUDY,
  type CampusEvent,
  type ChapterMember,
  type EventAttendance,
  type EventFeedback,
  type EventRsvp,
  type EventWaitlistEntry,
  type IssuedCertificate,
  type YearOfStudy,
} from '../types/community';
import { MediaImage } from './MediaImage';
import { MemberPassQrCard } from './MemberPassQrCard';
import { PastEventFeedbackForm } from './PastEventFeedbackForm';

interface EventDetailModalProps {
  event: CampusEvent | null;
  user: User | null;
  isAdmin: boolean;
  memberProfile: ChapterMember | null;
  existingRsvp: EventRsvp | null;
  existingWaitlist: EventWaitlistEntry | null;
  existingAttendance: EventAttendance | null;
  existingFeedback: EventFeedback | null;
  issuedCertificate: IssuedCertificate | null;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onRsvpChanged: () => void;
  onWaitlistChanged: () => void;
  onFeedbackChanged: () => void;
  onEditEvent?: (event: CampusEvent) => void;
  onViewCertificate: (cert: IssuedCertificate) => void;
}

export function EventDetailModal({
  event,
  user,
  isAdmin,
  memberProfile,
  existingRsvp,
  existingWaitlist,
  existingAttendance,
  existingFeedback,
  issuedCertificate,
  onClose,
  onSignIn,
  onRsvpChanged,
  onWaitlistChanged,
  onFeedbackChanged,
  onEditEvent,
  onViewCertificate,
}: EventDetailModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy>('3rd Year');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [attendees, setAttendees] = useState<EventRsvp[]>([]);
  const [waitlist, setWaitlist] = useState<EventWaitlistEntry[]>([]);
  const [attendedUserIds, setAttendedUserIds] = useState<Record<string, boolean>>({});
  const [eventFeedbacks, setEventFeedbacks] = useState<EventFeedback[]>([]);
  const [loadingAttendees, setLoadingAttendees] = useState(false);
  const [showAttendees, setShowAttendees] = useState(false);
  const [releasingUserId, setReleasingUserId] = useState<string | null>(null);
  const [promotingOpenSpots, setPromotingOpenSpots] = useState(false);

  useEffect(() => {
    if (!event) return;
    setFeedback(null);
    setShowAttendees(false);
    setAttendees([]);
    setWaitlist([]);
    setAttendedUserIds({});
    setEventFeedbacks([]);
    setDisplayName(memberProfile?.displayName || user?.displayName || '');
    setDepartment(memberProfile?.department || 'CSE');
    setYearOfStudy(memberProfile?.yearOfStudy || '3rd Year');
  }, [event, memberProfile, user]);

  if (!event) return null;

  const seatsRemaining = Math.max(0, event.capacity - event.rsvpCount);
  const isFull = seatsRemaining <= 0;
  const isRegistrationClosed = event.status === 'past' || event.status === 'cancelled';

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await onSignIn();
      return;
    }
    if (event.isStarterPreview) {
      setFeedback({
        type: 'error',
        text: 'This starter schedule is awaiting organizer sync. Sign in as chapter organizer to publish to Firestore.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await submitAtomicRsvp(event.id, user.uid, {
        displayName,
        department,
        yearOfStudy,
      });
      setFeedback({ type: 'success', text: 'Seat confirmed for this MVGR session.' });
      onRsvpChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to confirm RSVP.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRsvp = async () => {
    if (!user || event.isStarterPreview) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await cancelAtomicRsvp(event.id, user.uid);
      setFeedback({ type: 'success', text: 'Your RSVP has been cancelled and seat released.' });
      onRsvpChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel RSVP.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const loadOrganizerRoster = async () => {
    if (!isAdmin || event.isStarterPreview) return;
    setLoadingAttendees(true);
    try {
      const [rsvpList, waitlistEntries, attendanceEntries, feedbackEntries] = await Promise.all([
        fetchEventRsvps(event.id),
        fetchEventWaitlist(event.id),
        fetchEventAttendanceList(event.id),
        fetchEventFeedbackList(event.id),
      ]);
      const attMap: Record<string, boolean> = {};
      for (const a of attendanceEntries) {
        attMap[a.userId] = true;
      }
      setAttendees(rsvpList);
      setWaitlist(waitlistEntries);
      setAttendedUserIds(attMap);
      setEventFeedbacks(feedbackEntries);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load attendee and waitlist roster.',
      });
    } finally {
      setLoadingAttendees(false);
    }
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await onSignIn();
      return;
    }
    if (event.isStarterPreview) {
      setFeedback({
        type: 'error',
        text: 'This starter schedule is awaiting organizer sync. Sign in as chapter organizer to publish to Firestore.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await joinWaitlist(event.id, user.uid, {
        displayName,
        department,
        yearOfStudy,
      });
      setFeedback({
        type: 'success',
        text: 'Added to the waitlist. You will be automatically confirmed if a spot opens up.',
      });
      onWaitlistChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to join waitlist.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!user || event.isStarterPreview) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await leaveWaitlist(event.id, user.uid);
      setFeedback({ type: 'success', text: 'You have been removed from the waitlist.' });
      onWaitlistChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to leave waitlist.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAttendees = async () => {
    if (!isAdmin || event.isStarterPreview) return;
    if (showAttendees) {
      setShowAttendees(false);
      return;
    }
    setShowAttendees(true);
    await loadOrganizerRoster();
  };

  const handleAdminReleaseSeat = async (att: EventRsvp) => {
    if (!isAdmin || event.isStarterPreview) return;
    setReleasingUserId(att.userId);
    setFeedback(null);
    try {
      const promoted = await adminRemoveRsvpAndAutoPromote(event, att.userId);
      await loadOrganizerRoster();
      onRsvpChanged();
      onWaitlistChanged();
      setFeedback({
        type: 'success',
        text: promoted
          ? `Released ${att.displayName}'s seat and automatically confirmed ${promoted.displayName} from the waitlist.`
          : `Released ${att.displayName}'s seat.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to release seat.',
      });
    } finally {
      setReleasingUserId(null);
    }
  };

  const handleAutoFillOpenSpots = async () => {
    if (!isAdmin || event.isStarterPreview) return;
    const openSpots = Math.max(0, event.capacity - event.rsvpCount);
    if (openSpots <= 0 || waitlist.length === 0) return;

    setPromotingOpenSpots(true);
    setFeedback(null);
    try {
      const toPromote = waitlist.slice(0, openSpots);
      const count = await promoteWaitlistedUsers(event.id, toPromote);
      await loadOrganizerRoster();
      onRsvpChanged();
      onWaitlistChanged();
      setFeedback({
        type: 'success',
        text: `Automatically confirmed ${count} waitlisted ${count === 1 ? 'student' : 'students'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to promote waitlisted students.',
      });
    } finally {
      setPromotingOpenSpots(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Top bar */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium truncate">
            <span>{event.eventType}</span>
            <span aria-hidden="true">·</span>
            <span>{event.track}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{event.status}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && !event.isStarterPreview && onEditEvent && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditEvent(event);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Edit Event
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event details"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cover (shown only if event includes an uploaded or linked image) */}
        {resolveEventImage(event.imageKey) && (
          <div className="aspect-[16/7] w-full overflow-hidden bg-slate-100 border-b border-slate-200">
            <MediaImage
              src={resolveEventImage(event.imageKey)}
              alt={event.title}
              className="w-full h-full object-cover object-center"
            />
          </div>
        )}

        {/* Main body */}
        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left column: prose & agenda */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2
                id="event-modal-title"
                className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance mb-3"
              >
                {event.title}
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">{event.summary}</p>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-3 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-[#1A73E8] mt-0.5 shrink-0" />
                <span className="font-mono tabular-nums">
                  {formatEventDate(event.startDate)}
                </span>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#1A73E8] mt-0.5 shrink-0" />
                <span className="font-mono tabular-nums">
                  {formatEventTimeRange(event.startDate, event.endDate)}
                </span>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#1A73E8] mt-0.5 shrink-0" />
                <span>
                  {event.venue} · {event.format}
                </span>
              </div>
              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-[#1A73E8] mt-0.5 shrink-0" />
                <span className="tabular-nums">
                  {event.rsvpCount} / {event.capacity} seats claimed ({seatsRemaining} remaining)
                </span>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-semibold text-slate-900 mb-2">About This Session</h3>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-semibold text-slate-900 mb-3">Session Agenda</h3>
              <ol className="space-y-2.5">
                {event.agenda.map((item, idx) => (
                  <li
                    key={`${idx}-${item}`}
                    className="flex items-baseline gap-3 text-sm text-slate-700"
                  >
                    <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                      0{idx + 1}.
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-semibold text-slate-900 mb-1">Speaker &amp; Facilitator</h3>
              <p className="text-sm font-medium text-slate-900">{event.speakerName}</p>
              <p className="text-xs text-slate-500">{event.speakerRole}</p>
            </div>
          </div>

          {/* Right column: RSVP panel */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">Campus Registration</h3>
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {event.rsvpCount}/{event.capacity}
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1A73E8] transition-all duration-200"
                  style={{
                    width: `${Math.min(100, Math.round((event.rsvpCount / Math.max(1, event.capacity)) * 100))}%`,
                  }}
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium border ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-red-50 text-red-800 border-red-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {isRegistrationClosed ? (
                <p className="text-sm text-slate-600">
                  Registration is closed because this event is marked as {event.status}.
                </p>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Sign in with your Google account to reserve your campus seat and receive your entry badge.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors cursor-pointer"
                  >
                    Sign In to RSVP
                  </button>
                </div>
              ) : existingRsvp ? (
                <div className="space-y-4">
                  <div className="p-3.5 bg-white border border-emerald-200 rounded-lg space-y-1">
                    <p className="text-xs font-semibold text-emerald-800">Seat Confirmed</p>
                    <p className="text-sm font-medium text-slate-900">{existingRsvp.displayName}</p>
                    <p className="text-xs text-slate-500">
                      {existingRsvp.department} · {existingRsvp.yearOfStudy}
                    </p>
                  </div>
                  {!event.isStarterPreview && (
                    <MemberPassQrCard
                      eventId={event.id}
                      eventTitle={event.title}
                      userId={user.uid}
                      displayName={existingRsvp.displayName}
                      attended={Boolean(existingAttendance)}
                      compact
                    />
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancelRsvp}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {submitting ? 'Updating...' : 'Cancel RSVP'}
                  </button>
                </div>
              ) : isFull ? (
                existingWaitlist ? (
                  <div className="space-y-4">
                    <div className="p-3.5 bg-white border border-[#1A73E8]/30 rounded-lg space-y-1">
                      <p className="text-xs font-semibold text-[#1A73E8]">
                        Waitlisted for This Session
                      </p>
                      <p className="text-sm font-medium text-slate-900">
                        {existingWaitlist.displayName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {existingWaitlist.department} · {existingWaitlist.yearOfStudy}
                      </p>
                      <p className="text-xs text-slate-600 pt-1 leading-relaxed">
                        You will be automatically moved to Confirmed RSVP as soon as a spot opens up.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleLeaveWaitlist}
                      className="w-full py-2.5 px-4 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {submitting ? 'Updating...' : 'Leave Waitlist'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleJoinWaitlist} className="space-y-3">
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
                      <p className="text-xs font-semibold text-amber-900">
                        Event at Capacity · Waitlist Open
                      </p>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        All {event.capacity} seats are filled. Join the waitlist to be automatically confirmed if a seat opens up.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Student Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Full name for attendee badge"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Department
                        </label>
                        <select
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                        >
                          {MVGR_DEPARTMENTS.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Year
                        </label>
                        <select
                          value={yearOfStudy}
                          onChange={(e) => setYearOfStudy(e.target.value as YearOfStudy)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                        >
                          {YEARS_OF_STUDY.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {submitting ? 'Joining Waitlist...' : 'Join Waitlist'}
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handleRsvpSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Student Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Full name for attendee badge"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Department
                      </label>
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                      >
                        {MVGR_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Year
                      </label>
                      <select
                        value={yearOfStudy}
                        onChange={(e) => setYearOfStudy(e.target.value as YearOfStudy)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                      >
                        {YEARS_OF_STUDY.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {submitting ? 'Confirming Seat...' : 'Confirm Campus RSVP'}
                  </button>
                </form>
              )}
            </div>

            {user && existingAttendance && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Attendance Verified for This Session</span>
              </div>
            )}

            {user && event.status === 'past' && existingRsvp && existingAttendance && (
              <PastEventFeedbackForm
                event={event}
                user={user}
                rsvp={existingRsvp}
                attendance={existingAttendance}
                existingFeedback={existingFeedback}
                onFeedbackSaved={onFeedbackChanged}
              />
            )}

            {user && issuedCertificate && existingAttendance && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <Award className="w-4 h-4 shrink-0" />
                      <span>Event Certificate Issued</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {issuedCertificate.studentName}
                    </p>
                    <p className="text-xs font-mono text-slate-500 tabular-nums truncate">
                      ID: {issuedCertificate.certificateCode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onViewCertificate(issuedCertificate)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Preview &amp; Download Certificate</span>
                </button>
              </div>
            )}

            {/* Organizer Roster & Waitlist Drawer */}
            {isAdmin && !event.isStarterPreview && (
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">Organizer Controls</span>
                  <button
                    type="button"
                    onClick={handleToggleAttendees}
                    className="text-xs font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    {showAttendees ? 'Hide Roster & Waitlist' : 'View Roster & Waitlist'}
                  </button>
                </div>

                {showAttendees && (
                  <div className="pt-2 border-t border-slate-100 space-y-4">
                    {loadingAttendees ? (
                      <p className="text-xs text-slate-500">Loading roster &amp; waitlist...</p>
                    ) : (
                      <>
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-800">
                            Confirmed Attendees ({attendees.length})
                          </p>
                          {attendees.length === 0 ? (
                            <p className="text-xs text-slate-500">No RSVPs recorded yet.</p>
                          ) : (
                            <div className="max-h-44 overflow-y-auto space-y-1">
                              {attendees.map((att) => (
                                <div
                                  key={att.id}
                                  className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                                >
                                  <div className="min-w-0">
                                    <p className="font-medium text-slate-800 truncate">
                                      {att.displayName}
                                      {attendedUserIds[att.userId] ? (
                                        <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                                          · Attended
                                        </span>
                                      ) : null}
                                    </p>
                                    <p className="text-slate-500 truncate">
                                      {att.department} · {att.yearOfStudy}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={releasingUserId === att.userId}
                                    onClick={() => void handleAdminReleaseSeat(att)}
                                    className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50 shrink-0 cursor-pointer"
                                  >
                                    {releasingUserId === att.userId ? 'Updating...' : 'Release Seat'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800">
                              Waitlist Queue ({waitlist.length})
                            </p>
                            {seatsRemaining > 0 && waitlist.length > 0 && (
                              <button
                                type="button"
                                disabled={promotingOpenSpots}
                                onClick={() => void handleAutoFillOpenSpots()}
                                className="text-xs font-semibold text-[#1A73E8] hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                {promotingOpenSpots ? 'Promoting...' : 'Auto-Fill Open Spots'}
                              </button>
                            )}
                          </div>
                          {waitlist.length === 0 ? (
                            <p className="text-xs text-slate-500">No students on the waitlist.</p>
                          ) : (
                            <div className="max-h-44 overflow-y-auto space-y-1">
                              {waitlist.map((entry, idx) => (
                                <div
                                  key={entry.id}
                                  className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                                >
                                  <div className="flex items-baseline gap-2 min-w-0">
                                    <span className="font-mono text-slate-400 tabular-nums shrink-0">
                                      #{idx + 1}
                                    </span>
                                    <span className="font-medium text-slate-800 truncate">
                                      {entry.displayName}
                                    </span>
                                  </div>
                                  <span className="text-slate-500 shrink-0">
                                    {entry.department} · {entry.yearOfStudy}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {event.status === 'past' && (
                          <div className="pt-3 border-t border-slate-100 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-800">
                                Attendee Feedback ({eventFeedbacks.length})
                              </p>
                              {eventFeedbacks.length > 0 && (
                                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-700 tabular-nums">
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                  {(
                                    eventFeedbacks.reduce((sum, f) => sum + f.rating, 0) /
                                    eventFeedbacks.length
                                  ).toFixed(1)}
                                  /5
                                </span>
                              )}
                            </div>
                            {eventFeedbacks.length === 0 ? (
                              <p className="text-xs text-slate-500">No feedback submitted yet.</p>
                            ) : (
                              <div className="max-h-44 overflow-y-auto space-y-2">
                                {eventFeedbacks.map((fb) => (
                                  <div
                                    key={fb.id}
                                    className="text-xs py-1.5 border-b border-slate-100 last:border-b-0 space-y-0.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium text-slate-800">
                                        {fb.displayName}
                                      </span>
                                      <span className="font-mono text-amber-700 tabular-nums">
                                        {fb.rating}/5
                                      </span>
                                    </div>
                                    <p className="text-slate-600">{fb.comment}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
