import { useEffect, useState } from 'react';
import { ImagePlus, LogOut, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { resolveEventImage } from '../data/starterChapterData';
import { compressEventCoverImageFile } from '../lib/certificateGenerator';
import { formatEventDate } from '../lib/formatters';
import {
  createOrUpdateEvent,
  createOrUpdateUpdate,
  fetchEventWaitlist,
  promoteWaitlistedUsers,
  removeEvent,
  removeUpdate,
  seedStarterCatalog,
} from '../services/communityService';
import {
  EVENT_FORMATS,
  EVENT_STATUSES,
  EVENT_TYPES,
  TECH_TRACKS,
  UPDATE_CATEGORIES,
  type CampusEvent,
  type CommunityUpdate,
  type EventFormat,
  type EventStatus,
  type EventType,
  type TechTrack,
  type UpdateCategory,
} from '../types/community';
import { AttendanceQrManagerPanel } from './AttendanceQrManagerPanel';
import { CertificateManagerPanel } from './CertificateManagerPanel';

interface OrganizerConsoleModalProps {
  isOpen: boolean;
  user: User | null;
  isAdmin: boolean;
  events: CampusEvent[];
  updates: CommunityUpdate[];
  initialEditEvent?: CampusEvent | null;
  hasLiveData: boolean;
  onRefreshUpdates?: () => Promise<void>;
  onClose: () => void;
  onSignOut: () => Promise<void>;
}

type ConsoleTab = 'events' | 'updates' | 'attendance' | 'certificates';

export function OrganizerConsoleModal({
  isOpen,
  user,
  isAdmin,
  events,
  updates,
  initialEditEvent,
  hasLiveData,
  onRefreshUpdates,
  onClose,
  onSignOut,
}: OrganizerConsoleModalProps) {
  const [activeTab, setActiveTab] = useState<ConsoleTab>('events');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Event form state
  const [editingEventId, setEditingEventId] = useState<string | undefined>(undefined);
  const [evTitle, setEvTitle] = useState('');
  const [evSummary, setEvSummary] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evType, setEvType] = useState<EventType>('Workshop');
  const [evTrack, setEvTrack] = useState<TechTrack>('Cloud & DevOps');
  const [evFormat, setEvFormat] = useState<EventFormat>('In-Person');
  const [evVenue, setEvVenue] = useState('CS Seminar Hall · MVGR Campus');
  const [evStart, setEvStart] = useState('2026-12-22T14:00:00+05:30');
  const [evEnd, setEvEnd] = useState('2026-12-22T17:00:00+05:30');
  const [evCapacity, setEvCapacity] = useState(100);
  const [evStatus, setEvStatus] = useState<EventStatus>('upcoming');
  const [evImageKey, setEvImageKey] = useState('none');
  const [uploadingEventImage, setUploadingEventImage] = useState(false);
  const [evSpeaker, setEvSpeaker] = useState('');
  const [evSpeakerRole, setEvSpeakerRole] = useState('');
  const [evAgendaText, setEvAgendaText] = useState(
    '14:00 · Check-in & setup\n14:30 · Hands-on engineering walkthrough\n16:30 · Q&A and wrap-up'
  );

  // Update form state
  const [editingUpdateId, setEditingUpdateId] = useState<string | undefined>(undefined);
  const [upTitle, setUpTitle] = useState('');
  const [upExcerpt, setUpExcerpt] = useState('');
  const [upBody, setUpBody] = useState('');
  const [upCategory, setUpCategory] = useState<UpdateCategory>('Announcement');
  const [upPinned, setUpPinned] = useState(false);
  const [upAuthorName, setUpAuthorName] = useState('I Avinash');
  const [upAuthorRole, setUpAuthorRole] = useState('Technical Lead · MVGR');

  const resetEventForm = () => {
    setEditingEventId(undefined);
    setEvTitle('');
    setEvSummary('');
    setEvDesc('');
    setEvType('Workshop');
    setEvTrack('Cloud & DevOps');
    setEvFormat('In-Person');
    setEvVenue('CS Seminar Hall · MVGR Campus');
    setEvStart('2026-12-22T14:00:00+05:30');
    setEvEnd('2026-12-22T17:00:00+05:30');
    setEvCapacity(100);
    setEvStatus('upcoming');
    setEvImageKey('none');
    setEvSpeaker('');
    setEvSpeakerRole('');
    setEvAgendaText(
      '14:00 · Check-in & setup\n14:30 · Hands-on engineering walkthrough\n16:30 · Q&A and wrap-up'
    );
  };

  const resetUpdateForm = () => {
    setEditingUpdateId(undefined);
    setUpTitle('');
    setUpExcerpt('');
    setUpBody('');
    setUpCategory('Announcement');
    setUpPinned(false);
    setUpAuthorName(user?.displayName || 'Chapter Organizer');
    setUpAuthorRole('GDG on Campus · MVGR');
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (initialEditEvent) {
      setActiveTab('events');
      setEditingEventId(initialEditEvent.id);
      setEvTitle(initialEditEvent.title);
      setEvSummary(initialEditEvent.summary);
      setEvDesc(initialEditEvent.description);
      setEvType(initialEditEvent.eventType);
      setEvTrack(initialEditEvent.track);
      setEvFormat(initialEditEvent.format);
      setEvVenue(initialEditEvent.venue);
      setEvStart(initialEditEvent.startDate);
      setEvEnd(initialEditEvent.endDate);
      setEvCapacity(initialEditEvent.capacity);
      setEvStatus(initialEditEvent.status);
      setEvImageKey(resolveEventImage(initialEditEvent.imageKey) || 'none');
      setEvSpeaker(initialEditEvent.speakerName);
      setEvSpeakerRole(initialEditEvent.speakerRole);
      setEvAgendaText(initialEditEvent.agenda.join('\n'));
    } else {
      setActiveTab('events');
    }
  }, [isOpen, initialEditEvent]);

  if (!isOpen || !user || !isAdmin) return null;

  const handleSeedCatalog = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await seedStarterCatalog();
      setFeedback({
        type: 'success',
        text: 'Published MVGR starter events, updates, and organizers to Firestore.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to publish starter catalog.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const previousEvent = editingEventId
        ? events.find((ev) => ev.id === editingEventId)
        : undefined;
      const savedId = await createOrUpdateEvent({
        id: editingEventId,
        title: evTitle,
        summary: evSummary,
        description: evDesc,
        eventType: evType,
        track: evTrack,
        format: evFormat,
        venue: evVenue,
        startDate: evStart,
        endDate: evEnd,
        capacity: Number(evCapacity),
        status: evStatus,
        imageKey: evImageKey,
        speakerName: evSpeaker,
        speakerRole: evSpeakerRole,
        agenda: evAgendaText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });

      let promotedCount = 0;
      if (
        editingEventId &&
        previousEvent &&
        (evStatus === 'upcoming' || evStatus === 'ongoing')
      ) {
        const newCapacity = Math.max(1, Math.min(2000, Math.round(Number(evCapacity))));
        const openSeats = Math.max(0, newCapacity - previousEvent.rsvpCount);
        if (openSeats > 0 && newCapacity > previousEvent.capacity) {
          const waitlist = await fetchEventWaitlist(savedId);
          if (waitlist.length > 0) {
            promotedCount = await promoteWaitlistedUsers(savedId, waitlist.slice(0, openSeats));
          }
        }
      }

      setFeedback({
        type: 'success',
        text: editingEventId
          ? promotedCount > 0
            ? `Event updated in Firestore and auto-promoted ${promotedCount} waitlisted ${promotedCount === 1 ? 'student' : 'students'}.`
            : 'Event updated in Firestore.'
          : 'New campus event published.',
      });
      resetEventForm();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save event.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createOrUpdateUpdate({
        id: editingUpdateId,
        title: upTitle,
        excerpt: upExcerpt,
        body: upBody,
        category: upCategory,
        pinned: upPinned,
        isPublished: true,
        authorName: upAuthorName,
        authorRole: upAuthorRole,
        publishedAt: new Date().toISOString(),
      });
      setFeedback({
        type: 'success',
        text: editingUpdateId ? 'Update modified.' : 'Community update published.',
      });
      resetUpdateForm();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save update.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="organizer-console-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-6xl w-full max-h-[92vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="organizer-console-title" className="text-lg font-bold text-slate-900">
              Admin Panel · MVGR On Campus
            </h2>
            <p className="text-xs text-slate-500">Signed in as {user.email}</p>
          </div>
          <div className="flex items-center gap-2">
            {!hasLiveData && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSeedCatalog}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                Publish Starter Catalog to Firestore
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'events', label: 'Events' },
              { id: 'updates', label: 'Updates' },
              { id: 'attendance', label: 'Attendance & QR' },
              { id: 'certificates', label: 'Certificates' },
            ] as { id: ConsoleTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setFeedback(null);
              }}
              className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#1A73E8] text-[#1A73E8]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6 space-y-6">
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

          {activeTab === 'events' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form onSubmit={handleSaveEvent} className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">
                    {editingEventId ? 'Edit Campus Event' : 'Host New Campus Event'}
                  </h3>
                  {editingEventId && (
                    <button
                      type="button"
                      onClick={resetEventForm}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      New Event Instead
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="e.g. Firebase & Cloud Run Bootcamp"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Short Summary (10–280 chars)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    maxLength={280}
                    value={evSummary}
                    onChange={(e) => setEvSummary(e.target.value)}
                    placeholder="Concise 1-2 line overview for the event card"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                    <select
                      value={evType}
                      onChange={(e) => setEvType(e.target.value as EventType)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {EVENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Track</label>
                    <select
                      value={evTrack}
                      onChange={(e) => setEvTrack(e.target.value as TechTrack)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {TECH_TRACKS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Format</label>
                    <select
                      value={evFormat}
                      onChange={(e) => setEvFormat(e.target.value as EventFormat)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {EVENT_FORMATS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Venue</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={160}
                      value={evVenue}
                      onChange={(e) => setEvVenue(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Capacity
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={2000}
                      value={evCapacity}
                      onChange={(e) => setEvCapacity(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Start ISO Timestamp
                    </label>
                    <input
                      type="text"
                      required
                      value={evStart}
                      onChange={(e) => setEvStart(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      End ISO Timestamp
                    </label>
                    <input
                      type="text"
                      required
                      value={evEnd}
                      onChange={(e) => setEvEnd(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Speaker Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={evSpeaker}
                      onChange={(e) => setEvSpeaker(e.target.value)}
                      placeholder="e.g. I Avinash"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Speaker Role
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={evSpeakerRole}
                      onChange={(e) => setEvSpeakerRole(e.target.value)}
                      placeholder="e.g. Technical Lead · MVGR"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={evStatus}
                    onChange={(e) => setEvStatus(e.target.value as EventStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {EVENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Optional Homepage Event Image Upload / URL Section */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        Event Image (Optional · Displays on Homepage)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Upload a poster or paste an image URL to show on the homepage event card.
                      </p>
                    </div>
                    {resolveEventImage(evImageKey) && (
                      <button
                        type="button"
                        onClick={() => setEvImageKey('none')}
                        className="text-xs font-semibold text-red-700 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Remove Image
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                      <span>{uploadingEventImage ? 'Processing...' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingEventImage}
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingEventImage(true);
                          setFeedback(null);
                          try {
                            const dataUrl = await compressEventCoverImageFile(file);
                            setEvImageKey(dataUrl);
                          } catch (err) {
                            setFeedback({
                              type: 'error',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to process selected image.',
                            });
                          } finally {
                            setUploadingEventImage(false);
                          }
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={evImageKey.startsWith('http') ? evImageKey : ''}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setEvImageKey(val || 'none');
                      }}
                      placeholder="Or paste an https:// image URL"
                      className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>

                  {resolveEventImage(evImageKey) && (
                    <div className="aspect-[16/9] max-h-40 w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <img
                        src={resolveEventImage(evImageKey)}
                        alt="Event homepage preview"
                        className="w-full h-full object-cover object-center"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Description
                  </label>
                  <textarea
                    required
                    minLength={10}
                    maxLength={4000}
                    rows={3}
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                    placeholder="Detailed session overview, laptop prerequisites, and outcomes"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Agenda (one item per line, max 10)
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={evAgendaText}
                    onChange={(e) => setEvAgendaText(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {busy
                    ? 'Saving...'
                    : editingEventId
                      ? 'Save Event Changes'
                      : 'Publish Campus Event'}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-3">
                <h3 className="text-base font-semibold text-slate-900">
                  Live Firestore Events ({events.filter((e) => !e.isStarterPreview).length})
                </h3>
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                  {events
                    .filter((e) => !e.isStarterPreview)
                    .map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3.5 border border-slate-200 rounded-xl bg-slate-50 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{ev.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {formatEventDate(ev.startDate)} · {ev.rsvpCount}/{ev.capacity} RSVPs ·{' '}
                            {ev.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEventId(ev.id);
                              setEvTitle(ev.title);
                              setEvSummary(ev.summary);
                              setEvDesc(ev.description);
                              setEvType(ev.eventType);
                              setEvTrack(ev.track);
                              setEvFormat(ev.format);
                              setEvVenue(ev.venue);
                              setEvStart(ev.startDate);
                              setEvEnd(ev.endDate);
                              setEvCapacity(ev.capacity);
                              setEvStatus(ev.status);
                              setEvImageKey(resolveEventImage(ev.imageKey) || 'none');
                              setEvSpeaker(ev.speakerName);
                              setEvSpeakerRole(ev.speakerRole);
                              setEvAgendaText(ev.agenda.join('\n'));
                            }}
                            aria-label={`Edit ${ev.title}`}
                            className="p-1.5 text-slate-600 hover:text-[#1A73E8] rounded-md hover:bg-white cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await removeEvent(ev.id);
                                setFeedback({ type: 'success', text: 'Event deleted.' });
                              } finally {
                                setBusy(false);
                              }
                            }}
                            aria-label={`Delete ${ev.title}`}
                            className="p-1.5 text-slate-600 hover:text-red-600 rounded-md hover:bg-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  {events.filter((e) => !e.isStarterPreview).length === 0 && (
                    <p className="text-xs text-slate-500">
                      No live events published yet. Create one on the left or click &ldquo;Publish Starter Catalog to Firestore&rdquo;.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'updates' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form onSubmit={handleSaveUpdate} className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">
                    {editingUpdateId ? 'Edit Community Update' : 'Post Community Update'}
                  </h3>
                  {editingUpdateId && (
                    <button
                      type="button"
                      onClick={resetUpdateForm}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      New Update Instead
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Headline</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={upTitle}
                    onChange={(e) => setUpTitle(e.target.value)}
                    placeholder="e.g. Registrations Open for Winter Code Sprint"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={upCategory}
                      onChange={(e) => setUpCategory(e.target.value as UpdateCategory)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {UPDATE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={upPinned}
                        onChange={(e) => setUpPinned(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Pin notice to top
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Author Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={upAuthorName}
                      onChange={(e) => setUpAuthorName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Author Role
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={upAuthorRole}
                      onChange={(e) => setUpAuthorRole(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Excerpt (10–300 chars)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    maxLength={300}
                    value={upExcerpt}
                    onChange={(e) => setUpExcerpt(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Update Body
                  </label>
                  <textarea
                    required
                    minLength={10}
                    maxLength={5000}
                    rows={5}
                    value={upBody}
                    onChange={(e) => setUpBody(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {busy ? 'Publishing...' : editingUpdateId ? 'Update Notice' : 'Publish Update'}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    Live Firestore Updates ({updates.filter((u) => !u.isStarterPreview).length})
                  </h3>
                  {onRefreshUpdates && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onRefreshUpdates();
                        } catch (err) {
                          setFeedback({
                            type: 'error',
                            text: err instanceof Error ? err.message : 'Unable to refresh updates.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  )}
                </div>
                <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                  {updates
                    .filter((u) => !u.isStarterPreview)
                    .map((upd) => (
                      <div
                        key={upd.id}
                        className="p-3.5 border border-slate-200 rounded-xl bg-slate-50 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {upd.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {upd.category} · {formatEventDate(upd.publishedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUpdateId(upd.id);
                              setUpTitle(upd.title);
                              setUpExcerpt(upd.excerpt);
                              setUpBody(upd.body);
                              setUpCategory(upd.category);
                              setUpPinned(upd.pinned);
                              setUpAuthorName(upd.authorName);
                              setUpAuthorRole(upd.authorRole);
                            }}
                            aria-label={`Edit ${upd.title}`}
                            className="p-1.5 text-slate-600 hover:text-[#1A73E8] rounded-md hover:bg-white cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await removeUpdate(upd.id);
                                setFeedback({ type: 'success', text: 'Update deleted.' });
                              } finally {
                                setBusy(false);
                              }
                            }}
                            aria-label={`Delete ${upd.title}`}
                            className="p-1.5 text-slate-600 hover:text-red-600 rounded-md hover:bg-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <AttendanceQrManagerPanel
              events={events}
              onSeedCatalog={handleSeedCatalog}
              onFeedback={setFeedback}
            />
          )}

          {activeTab === 'certificates' && (
            <CertificateManagerPanel
              events={events}
              onSeedCatalog={handleSeedCatalog}
              onFeedback={setFeedback}
            />
          )}
        </div>
      </div>
    </div>
  );
}
