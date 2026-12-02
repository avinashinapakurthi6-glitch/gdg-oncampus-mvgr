import { useEffect, useState } from 'react';
import { Award, Bell, CalendarPlus, CheckCircle2, Clock, LogOut, MessageSquare, QrCode, Star, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatEventDate } from '../lib/formatters';
import { joinWaitlist, leaveWaitlist, submitAtomicRsvp } from '../services/communityService';
import {
  MVGR_DEPARTMENTS,
  YEARS_OF_STUDY,
  type CampusEvent,
  type ChapterMember,
  type CommunityUpdate,
  type EventAttendance,
  type EventFeedback,
  type EventRsvp,
  type EventWaitlistEntry,
  type IssuedCertificate,
  type YearOfStudy,
} from '../types/community';
import { MemberPassQrCard } from './MemberPassQrCard';
import { PastEventFeedbackForm } from './PastEventFeedbackForm';

interface MemberOnboardingModalProps {
  isOpen: boolean;
  user: User | null;
  memberProfile: ChapterMember | null;
  userRsvps: Record<string, EventRsvp>;
  userWaitlists: Record<string, EventWaitlistEntry>;
  userAttendance: Record<string, EventAttendance>;
  userFeedbacks: Record<string, EventFeedback>;
  userCertificates: Record<string, IssuedCertificate>;
  events: CampusEvent[];
  updates: CommunityUpdate[];
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRsvpChanged: () => void;
  onWaitlistChanged: () => void;
  onFeedbackChanged: () => void;
  onSelectEvent: (event: CampusEvent) => void;
  onSelectUpdate: (update: CommunityUpdate) => void;
  onViewCertificate: (cert: IssuedCertificate) => void;
}

export function MemberOnboardingModal({
  isOpen,
  user,
  memberProfile,
  userRsvps,
  userWaitlists,
  userAttendance,
  userFeedbacks,
  userCertificates,
  events,
  updates,
  onClose,
  onSignIn,
  onSignOut,
  onRsvpChanged,
  onWaitlistChanged,
  onFeedbackChanged,
  onSelectEvent,
  onSelectUpdate,
  onViewCertificate,
}: MemberOnboardingModalProps) {
  const [department, setDepartment] = useState('CSE');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy>('3rd Year');
  const [registeringEventId, setRegisteringEventId] = useState<string | null>(null);
  const [waitlistActionEventId, setWaitlistActionEventId] = useState<string | null>(null);
  const [activePassEventId, setActivePassEventId] = useState<string | null>(null);
  const [activeFeedbackEventId, setActiveFeedbackEventId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setActivePassEventId(null);
    setActiveFeedbackEventId(null);
    setDepartment(memberProfile?.department || 'CSE');
    setYearOfStudy(memberProfile?.yearOfStudy || '3rd Year');
  }, [isOpen, memberProfile]);

  if (!isOpen) return null;

  const myConfirmedEvents = events.filter((ev) => Boolean(userRsvps[ev.id]));
  const myWaitlistedEvents = events.filter(
    (ev) => Boolean(userWaitlists[ev.id]) && !userRsvps[ev.id]
  );
  const availableUpcomingEvents = events.filter(
    (ev) =>
      (ev.status === 'upcoming' || ev.status === 'ongoing') &&
      !userRsvps[ev.id] &&
      ev.rsvpCount < ev.capacity
  );
  const fullWaitlistableEvents = events.filter(
    (ev) =>
      (ev.status === 'upcoming' || ev.status === 'ongoing') &&
      !userRsvps[ev.id] &&
      !userWaitlists[ev.id] &&
      ev.rsvpCount >= ev.capacity
  );
  const myCertificatesList = Object.values(userCertificates).filter((cert) =>
    Boolean(userAttendance[cert.eventId])
  );

  const handleQuickRegister = async (ev: CampusEvent) => {
    if (!user) return;
    if (ev.isStarterPreview) {
      onClose();
      onSelectEvent(ev);
      return;
    }
    setRegisteringEventId(ev.id);
    setFeedback(null);
    try {
      await submitAtomicRsvp(ev.id, user.uid, {
        displayName: memberProfile?.displayName || user.displayName || 'MVGR Student',
        department,
        yearOfStudy,
      });
      setFeedback({ type: 'success', text: `Registered for "${ev.title}".` });
      onRsvpChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to register for event.',
      });
    } finally {
      setRegisteringEventId(null);
    }
  };

  const handleJoinWaitlist = async (ev: CampusEvent) => {
    if (!user) return;
    if (ev.isStarterPreview) {
      onClose();
      onSelectEvent(ev);
      return;
    }
    setWaitlistActionEventId(ev.id);
    setFeedback(null);
    try {
      await joinWaitlist(ev.id, user.uid, {
        displayName: memberProfile?.displayName || user.displayName || 'MVGR Student',
        department,
        yearOfStudy,
      });
      setFeedback({
        type: 'success',
        text: `Added to waitlist for "${ev.title}". You will be automatically confirmed if a spot opens up.`,
      });
      onWaitlistChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to join waitlist.',
      });
    } finally {
      setWaitlistActionEventId(null);
    }
  };

  const handleLeaveWaitlist = async (ev: CampusEvent) => {
    if (!user || ev.isStarterPreview) return;
    setWaitlistActionEventId(ev.id);
    setFeedback(null);
    try {
      await leaveWaitlist(ev.id, user.uid);
      setFeedback({
        type: 'success',
        text: `Removed from waitlist for "${ev.title}".`,
      });
      onWaitlistChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to leave waitlist.',
      });
    } finally {
      setWaitlistActionEventId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <h2 id="member-modal-title" className="text-base sm:text-lg font-bold text-slate-900 truncate">
            {user ? 'Member Panel · MVGR On Campus' : 'Member Login · GDG on Campus MVGR'}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close member panel"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          {!user ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-base font-semibold text-slate-900">
                  Sign in with your Google account
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Register for MVGR On Campus events and download certificates after completing sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors cursor-pointer"
              >
                Login with Google
              </button>
            </div>
          ) : (
            <>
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

              {/* Attendance notice */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-[#FAFAFB] flex items-start gap-2.5 text-xs text-slate-600">
                <QrCode className="w-4 h-4 text-[#1A73E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Open <strong className="text-slate-900">Show QR Pass</strong> on any registered event below and present it to the organizer at check-in. Verified attendance is required to unlock certificates and past-event feedback.
                </p>
              </div>

              {/* Upcoming Events Registration */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Upcoming Events · Quick Register ({availableUpcomingEvents.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Choose your department &amp; year to reserve a campus seat.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Department"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                    >
                      {MVGR_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Year of Study"
                      value={yearOfStudy}
                      onChange={(e) => setYearOfStudy(e.target.value as YearOfStudy)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                    >
                      {YEARS_OF_STUDY.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {availableUpcomingEvents.length === 0 ? (
                  <p className="text-xs text-slate-500 p-4 rounded-xl border border-slate-200 bg-[#FAFAFB]">
                    No additional open events available right now.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {availableUpcomingEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="w-full p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectEvent(ev);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-slate-900 hover:text-[#1A73E8] truncate">
                            {ev.title}
                          </p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {formatEventDate(ev.startDate)} · {ev.venue}
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={registeringEventId === ev.id}
                          onClick={() => void handleQuickRegister(ev)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          {registeringEventId === ev.id ? 'Registering...' : 'Register'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {fullWaitlistableEvents.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <p className="text-xs font-semibold text-amber-800">
                      Full Events · Join Waitlist ({fullWaitlistableEvents.length})
                    </p>
                    {fullWaitlistableEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="w-full p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectEvent(ev);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-slate-900 hover:text-[#1A73E8] truncate">
                            {ev.title}
                          </p>
                          <p className="text-xs text-slate-500 truncate mt-0.5 tabular-nums">
                            {formatEventDate(ev.startDate)} · {ev.rsvpCount}/{ev.capacity} seats filled
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={waitlistActionEventId === ev.id}
                          onClick={() => void handleJoinWaitlist(ev)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {waitlistActionEventId === ev.id ? 'Joining...' : 'Join Waitlist'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Confirmed Event RSVPs */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  My Registered Events ({myConfirmedEvents.length})
                </h3>
                {myConfirmedEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    You have not registered for any MVGR sessions yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myConfirmedEvents.map((ev) => {
                      const rsvp = userRsvps[ev.id];
                      const att = userAttendance[ev.id];
                      const existingFb = userFeedbacks[ev.id] || null;
                      const cert = userCertificates[ev.id];
                      const canRatePastSession = Boolean(ev.status === 'past' && rsvp && att);
                      const isPassOpen = activePassEventId === ev.id;
                      const isFeedbackOpen = activeFeedbackEventId === ev.id;

                      return (
                        <div
                          key={ev.id}
                          className="w-full p-3.5 rounded-xl border border-slate-200 bg-[#FAFAFB] space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectEvent(ev);
                              }}
                              className="text-left min-w-0 w-full sm:flex-1 cursor-pointer"
                            >
                              <p className="text-sm font-semibold text-slate-900 hover:text-[#1A73E8] truncate">
                                {ev.title}
                              </p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {formatEventDate(ev.startDate)} · {ev.venue}
                              </p>
                            </button>
                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                              {att ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  Attended
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 whitespace-nowrap">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  Registered
                                </span>
                              )}

                              {!ev.isStarterPreview && ev.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActivePassEventId(isPassOpen ? null : ev.id)
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <QrCode className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                                  {isPassOpen ? 'Hide QR Pass' : 'Show QR Pass'}
                                </button>
                              )}

                              {canRatePastSession && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveFeedbackEventId(isFeedbackOpen ? null : ev.id)
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {existingFb ? (
                                    <>
                                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                                      Rated {existingFb.rating}/5
                                    </>
                                  ) : (
                                    <>
                                      <MessageSquare className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                                      Leave Feedback
                                    </>
                                  )}
                                </button>
                              )}

                              {cert && att && (
                                <button
                                  type="button"
                                  onClick={() => onViewCertificate(cert)}
                                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Award className="w-3.5 h-3.5 shrink-0" />
                                  <span>Download Certificate</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {isPassOpen && rsvp && (
                            <MemberPassQrCard
                              eventId={ev.id}
                              eventTitle={ev.title}
                              userId={user.uid}
                              displayName={rsvp.displayName}
                              attended={Boolean(att)}
                              compact
                            />
                          )}

                          {canRatePastSession && isFeedbackOpen && rsvp && att && (
                            <PastEventFeedbackForm
                              event={ev}
                              user={user}
                              rsvp={rsvp}
                              attendance={att}
                              existingFeedback={existingFb}
                              onFeedbackSaved={onFeedbackChanged}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* My Waitlisted Events */}
              {myWaitlistedEvents.length > 0 && (
                <div className="border-t border-slate-200 pt-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    My Waitlisted Events ({myWaitlistedEvents.length})
                  </h3>
                  <div className="space-y-2">
                    {myWaitlistedEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="w-full p-3.5 rounded-xl border border-[#1A73E8]/30 bg-blue-50/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectEvent(ev);
                          }}
                          className="text-left min-w-0 w-full sm:flex-1 cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-slate-900 hover:text-[#1A73E8] truncate">
                            {ev.title}
                          </p>
                          <p className="text-xs text-[#1A73E8] truncate mt-0.5">
                            Waitlisted · Auto-joins on open spot
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={waitlistActionEventId === ev.id}
                          onClick={() => void handleLeaveWaitlist(ev)}
                          className="w-full sm:w-auto inline-flex items-center justify-center px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {waitlistActionEventId === ev.id ? 'Updating...' : 'Leave Waitlist'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Completed Event Certificates */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  My Completed Event Certificates ({myCertificatesList.length})
                </h3>
                {myCertificatesList.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Certificates unlock here after your event attendance is verified by an organizer and the certificate is issued.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myCertificatesList.map((cert) => (
                      <div
                        key={cert.eventId}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="min-w-0 w-full sm:flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {cert.eventTitle}
                          </p>
                          <p className="text-xs font-mono text-slate-500 tabular-nums truncate mt-0.5">
                            {cert.certificateCode} · {formatEventDate(cert.eventDate)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onViewCertificate(cert)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5 shrink-0" />
                          <span>Download Certificate</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {/* Community Updates */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#1A73E8]" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Community Updates ({updates.length})
                  </h3>
                </div>
                {updates.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No community updates published yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {[...updates]
                      .sort((a, b) => {
                        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
                        return b.publishedAt.localeCompare(a.publishedAt);
                      })
                      .slice(0, 6)
                      .map((upd) => (
                        <div
                          key={upd.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-medium text-slate-700">{upd.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatEventDate(upd.publishedAt)}
                              </span>
                              {upd.pinned && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[#1A73E8]">Pinned</span>
                                </>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {upd.title}
                            </p>
                            <p className="text-xs text-slate-600 line-clamp-2">{upd.excerpt}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectUpdate(upd)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-[#FAFAFB] border border-slate-200 rounded-lg hover:border-slate-300 hover:text-slate-900 shrink-0 cursor-pointer"
                          >
                            Read
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
