import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArrowRight, Calendar, ExternalLink, MapPin, Plus, Search } from 'lucide-react';
import { GdgWordmarkLogo, MvgrLogo } from './components/BrandLogos';
import { CertificatePreviewModal } from './components/CertificatePreviewModal';
import { EventDetailModal } from './components/EventDetailModal';
import { GdgSocialLinks } from './components/GdgSocialLinks';
import { MediaImage } from './components/MediaImage';
import { MemberOnboardingModal } from './components/MemberOnboardingModal';
import { Navbar } from './components/Navbar';
import { OrganizerConsoleModal } from './components/OrganizerConsoleModal';
import { UpdateReaderModal } from './components/UpdateReaderModal';
import {
  LEARNING_TRACKS,
  resolveEventImage,
  STARTER_EVENTS,
  STARTER_ORGANIZERS,
  STARTER_UPDATES,
} from './data/starterChapterData';
import {
  auth,
  googleProvider,
  isOrganizerAdminEmail,
  testFirestoreConnection,
} from './lib/firebase';
import { formatEventDate, formatShortMonthDay, getInitials } from './lib/formatters';
import {
  ensureOrganizerMemberRole,
  fetchLiveUpdates,
  fetchMemberProfile,
  fetchOrganizerRoleByEmail,
  fetchUserAttendanceMap,
  fetchUserCertificatesMap,
  fetchUserFeedbackMap,
  fetchUserRsvpMap,
  fetchUserWaitlistMap,
  promoteSelfFromWaitlist,
  seedStarterCatalog,
  subscribeEvents,
  subscribeMemberProfile,
  subscribeOrganizers,
  subscribeUpdates,
  subscribeUserEventStates,
  syncOrganizerEmailsToDb,
  syncOrganizerRolesInDb,
} from './services/communityService';
import {
  TECH_TRACKS,
  UPDATE_CATEGORIES,
  type CampusEvent,
  type ChapterMember,
  type CommunityUpdate,
  type EventAttendance,
  type EventFeedback,
  type EventRsvp,
  type EventWaitlistEntry,
  type IssuedCertificate,
  type Organizer,
} from './types/community';

type EventTab = 'upcoming' | 'past' | 'all';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [liveEvents, setLiveEvents] = useState<CampusEvent[]>([]);
  const [liveUpdates, setLiveUpdates] = useState<CommunityUpdate[]>([]);
  const [liveOrganizers, setLiveOrganizers] = useState<Organizer[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [memberProfile, setMemberProfile] = useState<ChapterMember | null>(null);
  const [userRsvps, setUserRsvps] = useState<Record<string, EventRsvp>>({});
  const [userWaitlists, setUserWaitlists] = useState<Record<string, EventWaitlistEntry>>({});
  const [userAttendance, setUserAttendance] = useState<Record<string, EventAttendance>>({});
  const [userFeedbacks, setUserFeedbacks] = useState<Record<string, EventFeedback>>({});
  const [userCertificates, setUserCertificates] = useState<Record<string, IssuedCertificate>>({});
  const [promotionNotice, setPromotionNotice] = useState<string | null>(null);
  const promotingKeysRef = useRef<Set<string>>(new Set());

  // Filters
  const [eventTab, setEventTab] = useState<EventTab>('upcoming');
  const [selectedTrack, setSelectedTrack] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [updateCategory, setUpdateCategory] = useState<string>('All');

  // Modals
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [activeUpdate, setActiveUpdate] = useState<CommunityUpdate | null>(null);
  const [previewCertificate, setPreviewCertificate] = useState<IssuedCertificate | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [organizerConsoleOpen, setOrganizerConsoleOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [dbOrganizerVerified, setDbOrganizerVerified] = useState(false);

  const isBootstrapAdmin = Boolean(
    user && user.emailVerified && isOrganizerAdminEmail(user.email)
  );

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (isOrganizerAdminEmail(user.email) || dbOrganizerVerified)
  );

  // Test Firestore connection once on mount & listen to Auth
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to public/admin Firestore collections once auth state is ready
  useEffect(() => {
    if (!authReady) return;
    let eventsArrived = false;

    const unsubEvents = subscribeEvents((items) => {
      eventsArrived = true;
      setLiveEvents(items);
      setDataLoaded(true);
    }, isBootstrapAdmin);

    const unsubUpdates = subscribeUpdates((items) => {
      setLiveUpdates(items);
    }, isBootstrapAdmin);

    const unsubOrganizers = subscribeOrganizers((items) => {
      setLiveOrganizers(items);
    }, isBootstrapAdmin);

    const fallbackTimer = window.setTimeout(() => {
      if (!eventsArrived) setDataLoaded(true);
    }, 1500);

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubEvents();
      unsubUpdates();
      unsubOrganizers();
    };
  }, [authReady, isBootstrapAdmin]);

  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    let ogUrlMeta = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.setAttribute('content', canonicalUrl);
  }, []);

  const refreshUserState = useCallback(
    async (currentUser: User | null, currentEvents: CampusEvent[]) => {
      if (!currentUser) {
        setMemberProfile(null);
        setUserRsvps({});
        setUserWaitlists({});
        setUserAttendance({});
        setUserFeedbacks({});
        setUserCertificates({});
        return;
      }

      const liveIds = currentEvents.filter((e) => !e.isStarterPreview).map((e) => e.id);
      const [profileRes, rsvpRes, waitlistRes, attendanceRes, feedbackRes, certRes] =
        await Promise.all([
          fetchMemberProfile(currentUser.uid),
          fetchUserRsvpMap(liveIds, currentUser.uid),
          fetchUserWaitlistMap(liveIds, currentUser.uid),
          fetchUserAttendanceMap(liveIds, currentUser.uid),
          fetchUserFeedbackMap(liveIds, currentUser.uid),
          fetchUserCertificatesMap(liveIds, currentUser.uid),
        ]);
      setMemberProfile(profileRes.member);
      setUserRsvps(rsvpRes);
      setUserWaitlists(waitlistRes);
      setUserAttendance(attendanceRes);
      setUserFeedbacks(feedbackRes);
      setUserCertificates(certRes);
    },
    []
  );

  // Check DB organizer role and sync organizer records + member role when an organizer signs in
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !user.email) {
      setDbOrganizerVerified(false);
      return;
    }

    let cancelled = false;
    const syncAndVerify = async () => {
      try {
        const isAllowedList = isOrganizerAdminEmail(user.email);
        const hasDbRole = await fetchOrganizerRoleByEmail(user.email || '');
        if (!cancelled) {
          setDbOrganizerVerified(hasDbRole);
        }

        if (isAllowedList || hasDbRole) {
          await Promise.all([
            syncOrganizerEmailsToDb(),
            syncOrganizerRolesInDb(),
            ensureOrganizerMemberRole(user.uid),
          ]);
        }
      } catch {
        // Non-organizers or unauthenticated state safely ignore
      }
    };

    void syncAndVerify();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Subscribe in real time to user's member profile & per-event RSVPs, waitlists, attendance, feedback, and certificates
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setMemberProfile(null);
      setUserRsvps({});
      setUserWaitlists({});
      setUserAttendance({});
      setUserFeedbacks({});
      setUserCertificates({});
      return;
    }

    const liveIds = liveEvents.filter((e) => !e.isStarterPreview).map((e) => e.id);
    const unsubProfile = subscribeMemberProfile(user.uid, (member) => {
      setMemberProfile(member);
    });
    const unsubEventStates = subscribeUserEventStates(liveIds, user.uid, {
      onRsvps: setUserRsvps,
      onWaitlists: setUserWaitlists,
      onAttendance: setUserAttendance,
      onFeedbacks: setUserFeedbacks,
      onCertificates: setUserCertificates,
    });

    return () => {
      unsubProfile();
      unsubEventStates();
    };
  }, [authReady, user, liveEvents]);

  // Real-time auto-promotion: if a seat opens on a waitlisted event, confirm the student atomically
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const candidates = liveEvents.filter((ev) => {
      if (ev.isStarterPreview) return false;
      if (ev.status !== 'upcoming' && ev.status !== 'ongoing') return false;
      if (ev.rsvpCount >= ev.capacity) return false;
      if (!userWaitlists[ev.id] || userRsvps[ev.id]) return false;
      return !promotingKeysRef.current.has(`${ev.id}:${user.uid}`);
    });

    if (candidates.length === 0) return;

    let cancelled = false;
    const promoteEligible = async () => {
      const promotedTitles: string[] = [];
      for (const ev of candidates) {
        const key = `${ev.id}:${user.uid}`;
        const entry = userWaitlists[ev.id];
        if (!entry || promotingKeysRef.current.has(key)) continue;
        promotingKeysRef.current.add(key);
        try {
          await promoteSelfFromWaitlist(ev.id, user.uid, entry);
          promotedTitles.push(ev.title);
        } catch {
          // Concurrent waiter may have claimed the open seat first
        } finally {
          promotingKeysRef.current.delete(key);
        }
      }

      if (!cancelled && promotedTitles.length > 0) {
        await refreshUserState(user, liveEvents);
        setPromotionNotice(
          promotedTitles.length === 1
            ? `A spot opened up! Your waitlist registration for "${promotedTitles[0]}" is now confirmed.`
            : `Spots opened up! Your waitlist registrations for ${promotedTitles.length} sessions are now confirmed.`
        );
      }
    };

    void promoteEligible();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, liveEvents, userWaitlists, userRsvps, refreshUserState]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.'
      );
    }
  };

  const handleLoginAndRoute = async () => {
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const loggedInUser = credential.user;
      if (!loggedInUser) return;

      const email = loggedInUser.email || '';
      const isAllowedList = loggedInUser.emailVerified && isOrganizerAdminEmail(email);
      let isDbAdmin = false;
      if (loggedInUser.emailVerified && email) {
        try {
          isDbAdmin = await fetchOrganizerRoleByEmail(email);
        } catch {
          isDbAdmin = false;
        }
      }

      if (isAllowedList || isDbAdmin) {
        setDbOrganizerVerified(true);
        setEditingEvent(null);
        setMemberModalOpen(false);
        setOrganizerConsoleOpen(true);
      } else {
        setDbOrganizerVerified(false);
        setOrganizerConsoleOpen(false);
        setMemberModalOpen(true);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setMemberModalOpen(false);
    setOrganizerConsoleOpen(false);
  };

  const handlePublishStarterCatalog = async () => {
    if (!isAdmin) return;
    setSeeding(true);
    try {
      await seedStarterCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const hasLiveEvents = liveEvents.length > 0;

  // Use live Firestore collections when populated, or starter MVGR catalog until first organizer publish
  const displayEvents: CampusEvent[] = useMemo(() => {
    if (liveEvents.length > 0) return liveEvents;
    if (!dataLoaded) return [];
    return STARTER_EVENTS.map((ev) => ({ ...ev, authorId: 'starter' }));
  }, [liveEvents, dataLoaded]);

  const displayUpdates: CommunityUpdate[] = useMemo(() => {
    if (liveUpdates.length > 0 || hasLiveEvents) return liveUpdates;
    if (!dataLoaded) return [];
    return STARTER_UPDATES.map((u) => ({ ...u, authorId: 'starter' }));
  }, [liveUpdates, hasLiveEvents, dataLoaded]);

  const displayOrganizers: Organizer[] = useMemo(() => {
    if (liveOrganizers.length > 0) return liveOrganizers;
    if (!dataLoaded) return [];
    return STARTER_ORGANIZERS;
  }, [liveOrganizers, dataLoaded]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayEvents.filter((ev) => {
      if (eventTab === 'upcoming' && ev.status !== 'upcoming' && ev.status !== 'ongoing') {
        return false;
      }
      if (eventTab === 'past' && ev.status !== 'past') {
        return false;
      }
      if (selectedTrack !== 'All' && ev.track !== selectedTrack) {
        return false;
      }
      if (q) {
        const hay = `${ev.title} ${ev.summary} ${ev.venue} ${ev.speakerName} ${ev.track}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [displayEvents, eventTab, selectedTrack, searchQuery]);

  const filteredUpdates = useMemo(() => {
    const sorted = [...displayUpdates].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt.localeCompare(a.publishedAt);
    });
    if (updateCategory === 'All') return sorted;
    return sorted.filter((u) => u.category === updateCategory);
  }, [displayUpdates, updateCategory]);

  const activeEvent = useMemo(
    () => displayEvents.find((ev) => ev.id === activeEventId) || null,
    [displayEvents, activeEventId]
  );

  const nextFeaturedEvent = useMemo(
    () => displayEvents.find((ev) => ev.status === 'upcoming' || ev.status === 'ongoing') || displayEvents[0] || null,
    [displayEvents]
  );

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FAFAFB] text-slate-900">
      <Navbar
        user={user}
        isAdmin={isAdmin}
        onLogin={() => void handleLoginAndRoute()}
        onOpenAccount={() => setMemberModalOpen(true)}
        onOpenOrganizerConsole={() => {
          setEditingEvent(null);
          setOrganizerConsoleOpen(true);
        }}
      />

      {authError && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-center text-xs font-medium text-red-800">
          {authError}
        </div>
      )}

      {promotionNotice && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-900 flex items-center justify-center gap-3">
          <span>{promotionNotice}</span>
          <button
            type="button"
            onClick={() => setPromotionNotice(null)}
            className="font-semibold underline hover:text-emerald-950 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="flex-1">
        {/* 1. Hero Section */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-4 pb-1">
                    <GdgWordmarkLogo className="h-7 sm:h-8 w-auto" />
                    <span className="text-slate-300" aria-hidden="true">
                      |
                    </span>
                    <div className="inline-flex items-center gap-2.5">
                      <MvgrLogo className="w-10 h-10" />
                      <span className="text-sm font-medium text-[#1A73E8]">
                        MVGR College of Engineering (A) · Vizianagaram
                      </span>
                    </div>
                  </div>
                  <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] text-balance">
                    Build, ship, and learn together on campus.
                  </h1>
                  <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                    The student-led Google Developer Group chapter at MVGR. Join hands-on Cloud, AI, Android, and Web workshops, build weekend prototypes, and stay updated on campus tech events.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href="#events"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors"
                  >
                    Explore Upcoming Events
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        void handleLoginAndRoute();
                      } else if (isAdmin) {
                        setEditingEvent(null);
                        setOrganizerConsoleOpen(true);
                      } else {
                        setMemberModalOpen(true);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    {!user
                      ? 'Login'
                      : isAdmin
                        ? 'Open Admin Panel'
                        : 'Open Member Panel'}
                  </button>
                </div>

                {nextFeaturedEvent && (
                  <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Next Campus Session</p>
                      <button
                        type="button"
                        onClick={() => setActiveEventId(nextFeaturedEvent.id)}
                        className="text-sm font-semibold text-slate-900 hover:text-[#1A73E8] transition-colors text-left truncate max-w-md cursor-pointer"
                      >
                        {nextFeaturedEvent.title}
                      </button>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {formatEventDate(nextFeaturedEvent.startDate)} · {nextFeaturedEvent.venue}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 flex items-center">
                <div className="w-full aspect-[4032/2120] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                  <MediaImage
                    src="/assets/aistudio/IMG_4347_05e90538.jpg"
                    alt="GDG on Campus MVGR organizers, faculty mentors, and student chapter members"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              </div>
            </div>

            {/* Full-width 4-column proof strip below hero split */}
            <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {displayEvents.length}
                </p>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Active &amp; archived campus sessions
                </p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  4
                </p>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Dedicated engineering study tracks
                </p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  620+
                </p>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Student builders across 6 MVGR branches
                </p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  100%
                </p>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Open access to every MVGR student
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Events Discovery Section */}
        <section id="events" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Campus Events &amp; Workshops
              </h2>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
                RSVP to upcoming hands-on labs, study jams, and hackathons hosted across MVGR lecture halls and innovation labs.
              </p>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-3">
                {!hasLiveEvents && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handlePublishStarterCatalog}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {seeding ? 'Publishing...' : 'Publish Starter Catalog to Live DB'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setOrganizerConsoleOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Host Event
                </button>
              </div>
            )}
          </div>

          {!hasLiveEvents && dataLoaded && (
            <div className="mb-6 p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Displaying the MVGR On Campus starter semester schedule.
                {isAdmin
                  ? ' Click "Publish Starter Catalog to Live DB" to activate live student RSVPs.'
                  : ''}
              </span>
            </div>
          )}

          {/* Filter Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'upcoming', label: 'Upcoming' },
                    { id: 'past', label: 'Past Events' },
                    { id: 'all', label: 'All Events' },
                  ] as { id: EventTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEventTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      eventTab === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {['All', ...TECH_TRACKS].map((track) => (
                  <button
                    key={track}
                    type="button"
                    onClick={() => setSelectedTrack(track)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedTrack === track
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {track === 'All' ? 'All Tracks' : track}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search events or speakers..."
                aria-label="Search campus events"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
          </div>

          {/* Events Grid */}
          {!dataLoaded ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-slate-900">
                No events match your current filters
              </p>
              <p className="text-sm text-slate-600">
                Try switching back to All Events or clearing your search query.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEventTab('all');
                  setSelectedTrack('All');
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-xs font-semibold text-[#1A73E8] border border-[#1A73E8]/30 rounded-lg hover:bg-blue-50 cursor-pointer"
              >
                Reset Event Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredEvents.map((ev) => {
                const { month, day } = formatShortMonthDay(ev.startDate);
                const userRsvp = userRsvps[ev.id];
                const userWaitlist = userWaitlists[ev.id];
                const isFull = ev.rsvpCount >= ev.capacity;
                const eventCoverSrc = resolveEventImage(ev.imageKey);

                return (
                  <article
                    key={ev.id}
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
                  >
                    {eventCoverSrc && (
                      <button
                        type="button"
                        onClick={() => setActiveEventId(ev.id)}
                        className="aspect-[16/9] w-full overflow-hidden bg-slate-100 border-b border-slate-200 block text-left cursor-pointer"
                      >
                        <MediaImage
                          src={eventCoverSrc}
                          alt={ev.title}
                          className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      </button>
                    )}

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                          <span>{ev.eventType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ev.track}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ev.format}</span>
                        </div>

                        <div className="flex items-start gap-3.5">
                          <div className="w-11 shrink-0 pt-0.5 text-center border border-slate-200 rounded-lg py-1.5 bg-[#FAFAFB]">
                            <div className="text-[11px] font-semibold uppercase text-[#1A73E8]">
                              {month}
                            </div>
                            <div className="font-mono text-base font-bold text-slate-900 tabular-nums leading-tight">
                              {day}
                            </div>
                          </div>
                          <h3 className="text-base font-bold text-slate-900 leading-snug group-hover:text-[#1A73E8] transition-colors">
                            <button
                              type="button"
                              onClick={() => setActiveEventId(ev.id)}
                              className="text-left cursor-pointer"
                            >
                              {ev.title}
                            </button>
                          </h3>
                        </div>

                        <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          {ev.summary}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{ev.venue}</span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-xs tabular-nums text-slate-600">
                            {userRsvp ? (
                              <span className="font-semibold text-emerald-700">
                                RSVP Confirmed
                              </span>
                            ) : userWaitlist ? (
                              <span className="font-semibold text-[#1A73E8]">
                                On Waitlist
                              </span>
                            ) : ev.status === 'past' ? (
                              `${ev.rsvpCount} attended`
                            ) : isFull ? (
                              <span className="font-semibold text-amber-700">
                                Capacity Full · Waitlist Open
                              </span>
                            ) : (
                              `${ev.rsvpCount} / ${ev.capacity} seats`
                            )}
                          </span>

                          <button
                            type="button"
                            onClick={() => setActiveEventId(ev.id)}
                            className="text-xs font-semibold text-[#1A73E8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {ev.status === 'past'
                              ? 'View Recap'
                              : userWaitlist
                                ? 'Manage Waitlist'
                                : isFull && !userRsvp
                                  ? 'Join Waitlist'
                                  : 'View & RSVP'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Community Updates & Notices */}
        <section id="updates" className="bg-white border-t border-b border-slate-200 py-14 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-5">
              <div className="space-y-2">
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Community Updates
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Workshop prerequisites, post-event slide repositories, call for student speakers, and MVGR campus announcements.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['All', ...UPDATE_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setUpdateCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      updateCategory === cat
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-[#FAFAFB] text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {isAdmin && (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEvent(null);
                      setOrganizerConsoleOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Post Community Update
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-8">
              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {filteredUpdates.map((upd) => (
                  <article key={upd.id} className="py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{upd.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatEventDate(upd.publishedAt)}
                        </span>
                        {upd.pinned && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#1A73E8]">Pinned Notice</span>
                          </>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-slate-900">
                        <button
                          type="button"
                          onClick={() => setActiveUpdate(upd)}
                          className="text-left hover:text-[#1A73E8] transition-colors cursor-pointer"
                        >
                          {upd.title}
                        </button>
                      </h3>

                      <p className="text-sm text-slate-600 leading-relaxed">{upd.excerpt}</p>

                      <p className="text-xs text-slate-500">
                        {upd.authorName} · {upd.authorRole}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveUpdate(upd)}
                      className="self-start shrink-0 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-[#FAFAFB] border border-slate-200 rounded-lg hover:border-slate-300 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Read Notice
                    </button>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Learning Tracks Bento */}
        <section id="tracks" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="space-y-2 mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Chapter Technical Tracks
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
              Four peer-led engineering circles running recurring labs, code reviews, and project mentorship throughout the MVGR academic calendar.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {LEARNING_TRACKS.map((track, index) => {
              const spanClass =
                index === 0 || index === 3 ? 'md:col-span-7' : 'md:col-span-5';
              return (
                <div
                  key={track.name}
                  className={`${spanClass} bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="text-lg font-bold text-slate-900">
                        {track.index}. {track.name}
                      </h3>
                      <span className="text-xs text-slate-500">Lead: {track.lead}</span>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">{track.focus}</p>
                  </div>
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4 text-xs text-slate-500">
                    <span>{track.cadence}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTrack(track.name);
                        setEventTab('all');
                        document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="font-semibold text-[#1A73E8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Filter Events
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Core Organizers */}
        <section id="organizers" className="bg-white border-t border-slate-200 py-14 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="space-y-2 mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                MVGR Core Organizing Team
              </h2>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
                Student leads and track mentors keeping workshops, speaker mentorship, and campus hackathons running smoothly.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayOrganizers.map((org) => (
                <div
                  key={org.id}
                  className="bg-[#FAFAFB] border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-lg bg-[#1A73E8]/10 text-[#1A73E8] font-display font-bold text-sm flex items-center justify-center shrink-0">
                        {getInitials(org.name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{org.name}</h3>
                        <p className="text-xs font-medium text-[#1A73E8] truncate">{org.role}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      {org.department} · {org.year} · {org.track}
                    </p>
                    <p className="text-sm text-slate-600 leading-relaxed">{org.bio}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center gap-4 text-xs font-medium text-slate-600">
                    <a
                      href={org.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      LinkedIn
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. About & Chapter Callout */}
        <section id="about" className="border-t border-slate-200 bg-[#FAFAFB] py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 flex flex-col sm:flex-row sm:items-start gap-5">
              <MvgrLogo className="w-20 h-20 border border-slate-200 p-1 bg-white" />
              <div className="space-y-3">
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                  About GDG on Campus · MVGR
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  Hosted at Maharaj Vijayaram Gajapathi Raj College of Engineering (Autonomous), Chintalavalasa, Vizianagaram. Our chapter bridges university coursework and real-world software engineering through open workshops, peer code reviews, and regional developer meetups.
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    Chintalavalasa, Vizianagaram, Andhra Pradesh 535005
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Weekly meetups every Saturday afternoon
                  </span>
                </div>
                <GdgSocialLinks variant="card" />
              </div>
            </div>

            <div className="lg:col-span-4 flex lg:justify-end">
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    void handleLoginAndRoute();
                  } else if (isAdmin) {
                    setEditingEvent(null);
                    setOrganizerConsoleOpen(true);
                  } else {
                    setMemberModalOpen(true);
                  }
                }}
                className="px-5 py-3 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {!user
                  ? 'Login'
                  : isAdmin
                    ? 'Open Admin Panel'
                    : 'Open Member Panel'}
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3.5">
            <div className="flex items-center gap-2.5 shrink-0">
              <GdgWordmarkLogo className="h-6 w-auto" />
              <MvgrLogo className="w-9 h-9 border border-slate-200 p-0.5" />
            </div>
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900">
                GDG on Campus — MVGR College of Engineering (A)
              </p>
              <p>
                Independent student developer community chapter · Vizianagaram, India
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-3">
            <div className="flex flex-wrap items-center gap-6">
              <a href="#events" className="hover:text-slate-900">
                Events
              </a>
              <a href="#updates" className="hover:text-slate-900">
                Updates
              </a>
              <a href="#tracks" className="hover:text-slate-900">
                Tracks
              </a>
              <a href="#organizers" className="hover:text-slate-900">
                Organizers
              </a>
            </div>
            <GdgSocialLinks variant="footer" />
          </div>
        </div>
      </footer>

      {/* Modals */}
      <EventDetailModal
        event={activeEvent}
        user={user}
        isAdmin={isAdmin}
        memberProfile={memberProfile}
        existingRsvp={activeEvent ? userRsvps[activeEvent.id] || null : null}
        existingWaitlist={activeEvent ? userWaitlists[activeEvent.id] || null : null}
        existingAttendance={activeEvent ? userAttendance[activeEvent.id] || null : null}
        existingFeedback={activeEvent ? userFeedbacks[activeEvent.id] || null : null}
        issuedCertificate={activeEvent ? userCertificates[activeEvent.id] || null : null}
        onClose={() => setActiveEventId(null)}
        onSignIn={handleSignIn}
        onRsvpChanged={() => {
          void refreshUserState(user, liveEvents);
        }}
        onWaitlistChanged={() => {
          void refreshUserState(user, liveEvents);
        }}
        onFeedbackChanged={() => {
          void refreshUserState(user, liveEvents);
        }}
        onEditEvent={(ev) => {
          setEditingEvent(ev);
          setOrganizerConsoleOpen(true);
        }}
        onViewCertificate={(cert) => setPreviewCertificate(cert)}
      />

      <UpdateReaderModal update={activeUpdate} onClose={() => setActiveUpdate(null)} />

      <MemberOnboardingModal
        isOpen={memberModalOpen}
        user={user}
        memberProfile={memberProfile}
        userRsvps={userRsvps}
        userWaitlists={userWaitlists}
        userAttendance={userAttendance}
        userFeedbacks={userFeedbacks}
        userCertificates={userCertificates}
        events={displayEvents}
        updates={displayUpdates}
        onClose={() => setMemberModalOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onRsvpChanged={() => {
          void refreshUserState(user, liveEvents);
        }}
        onWaitlistChanged={() => {
          void refreshUserState(user, liveEvents);
        }}
        onFeedbackChanged={() => {
          void refreshUserState(user, liveEvents);
        }}
        onSelectEvent={(ev) => setActiveEventId(ev.id)}
        onSelectUpdate={(upd) => setActiveUpdate(upd)}
        onViewCertificate={(cert) => setPreviewCertificate(cert)}
      />

      {isAdmin && (
        <OrganizerConsoleModal
          isOpen={organizerConsoleOpen}
          user={user}
          isAdmin={isAdmin}
          events={displayEvents}
          updates={displayUpdates}
          initialEditEvent={editingEvent}
          hasLiveData={hasLiveEvents}
          onRefreshUpdates={async () => {
            const fresh = await fetchLiveUpdates(isBootstrapAdmin);
            setLiveUpdates(fresh);
          }}
          onClose={() => {
            setOrganizerConsoleOpen(false);
            setEditingEvent(null);
            void refreshUserState(user, liveEvents);
          }}
          onSignOut={handleSignOut}
        />
      )}

      <CertificatePreviewModal
        certificate={previewCertificate}
        onClose={() => setPreviewCertificate(null)}
      />
    </div>
  );
}
