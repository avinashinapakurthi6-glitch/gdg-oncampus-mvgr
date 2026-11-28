import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  MessageSquare,
  QrCode,
  RefreshCw,
  Star,
  Upload,
  UserCheck,
} from 'lucide-react';
import jsQR from 'jsqr';
import {
  adminMarkAttendance,
  adminRemoveAttendance,
  buildMemberPassCode,
  fetchEventAttendanceList,
  fetchEventFeedbackList,
  fetchEventRsvps,
  fetchSingleAttendance,
  fetchSingleRsvp,
  fetchSingleWaitlistEntry,
  parseMemberPassQrPayload,
  subscribeEventAttendanceList,
  subscribeEventFeedbackList,
  subscribeEventRsvps,
} from '../services/communityService';
import type {
  CampusEvent,
  EventAttendance,
  EventFeedback,
  EventRsvp,
} from '../types/community';

interface AttendanceQrManagerPanelProps {
  events: CampusEvent[];
  onSeedCatalog: () => Promise<void>;
  onFeedback: (feedback: { type: 'success' | 'error'; text: string } | null) => void;
}

export function AttendanceQrManagerPanel({
  events,
  onSeedCatalog,
  onFeedback,
}: AttendanceQrManagerPanelProps) {
  const liveEvents = useMemo(
    () => events.filter((ev) => !ev.isStarterPreview),
    [events]
  );

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const selectedEvent = useMemo(
    () => liveEvents.find((ev) => ev.id === selectedEventId) || null,
    [liveEvents, selectedEventId]
  );

  const [rsvps, setRsvps] = useState<EventRsvp[]>([]);
  const [attendanceList, setAttendanceList] = useState<EventAttendance[]>([]);
  const [feedbackList, setFeedbackList] = useState<EventFeedback[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Organizer QR scanner state
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [manualPassInput, setManualPassInput] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastDecodedRef = useRef<string>('');
  const cooldownTimerRef = useRef<number | null>(null);
  const processingScanRef = useRef(false);
  const processMemberQrRef = useRef<(rawText: string) => Promise<void>>(async () => {});

  useEffect(() => {
    if (!selectedEventId && liveEvents.length > 0) {
      setSelectedEventId(liveEvents[0].id);
    } else if (
      selectedEventId &&
      liveEvents.length > 0 &&
      !liveEvents.some((e) => e.id === selectedEventId)
    ) {
      setSelectedEventId(liveEvents[0].id);
    }
  }, [liveEvents, selectedEventId]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const loadEventData = useCallback(
    async (eventId: string) => {
      setLoading(true);
      try {
        const [rsvpItems, attItems, fbItems] = await Promise.all([
          fetchEventRsvps(eventId),
          fetchEventAttendanceList(eventId),
          fetchEventFeedbackList(eventId),
        ]);
        setRsvps(rsvpItems);
        setAttendanceList(attItems);
        setFeedbackList(fbItems);
      } catch (err) {
        onFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to load event attendance data.',
        });
      } finally {
        setLoading(false);
      }
    },
    [onFeedback]
  );

  useEffect(() => {
    if (!selectedEventId) return;
    setLoading(true);
    let rsvpReady = false;
    let attReady = false;
    let fbReady = false;
    const maybeClearLoading = () => {
      if (rsvpReady && attReady && fbReady) setLoading(false);
    };

    const unsubRsvps = subscribeEventRsvps(
      selectedEventId,
      (items) => {
        rsvpReady = true;
        setRsvps(items);
        maybeClearLoading();
      },
      (err) => {
        rsvpReady = true;
        maybeClearLoading();
        onFeedback({ type: 'error', text: err.message || 'Unable to sync event RSVPs.' });
      }
    );
    const unsubAtt = subscribeEventAttendanceList(
      selectedEventId,
      (items) => {
        attReady = true;
        setAttendanceList(items);
        maybeClearLoading();
      },
      (err) => {
        attReady = true;
        maybeClearLoading();
        onFeedback({ type: 'error', text: err.message || 'Unable to sync attendance records.' });
      }
    );
    const unsubFb = subscribeEventFeedbackList(
      selectedEventId,
      (items) => {
        fbReady = true;
        setFeedbackList(items);
        maybeClearLoading();
      },
      (err) => {
        fbReady = true;
        maybeClearLoading();
        onFeedback({ type: 'error', text: err.message || 'Unable to sync feedback records.' });
      }
    );

    return () => {
      unsubRsvps();
      unsubAtt();
      unsubFb();
    };
  }, [selectedEventId, onFeedback]);

  const attendanceByUid = useMemo(() => {
    const map: Record<string, EventAttendance> = {};
    for (const item of attendanceList) {
      map[item.userId] = item;
    }
    return map;
  }, [attendanceList]);

  const averageRating = useMemo(() => {
    if (feedbackList.length === 0) return null;
    const sum = feedbackList.reduce((acc, f) => acc + f.rating, 0);
    return (sum / feedbackList.length).toFixed(1);
  }, [feedbackList]);

  const formatScanError = (err: unknown, fallback: string): string => {
    if (!(err instanceof Error)) return fallback;
    try {
      const parsed = JSON.parse(err.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed?.error) {
        return parsed.path
          ? `${parsed.error} (${parsed.operationType || 'write'} on ${parsed.path})`
          : parsed.error;
      }
    } catch {
      // Plain error message
    }
    return err.message || fallback;
  };

  const processMemberQr = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      if (!selectedEventId || !selectedEvent) {
        setScanStatus({
          type: 'error',
          text: 'Select an event first before scanning student attendance QR passes.',
        });
        return;
      }

      processingScanRef.current = true;
      setBusy(true);
      try {
        let parsed = parseMemberPassQrPayload(trimmed, selectedEventId);
        let preloadedRsvp: EventRsvp | null = null;

        // If the input is a human-readable MVGR-... pass code, resolve ONLY within the selected event
        if (!parsed && /^MVGR-/i.test(trimmed)) {
          const normalized = trimmed.toUpperCase();
          let localMatch = rsvps.find(
            (r) => buildMemberPassCode(selectedEventId, r.userId) === normalized
          );
          if (!localMatch) {
            const freshRsvps = await fetchEventRsvps(selectedEventId);
            setRsvps(freshRsvps);
            localMatch = freshRsvps.find(
              (r) => buildMemberPassCode(selectedEventId, r.userId) === normalized
            );
          }

          if (localMatch) {
            parsed = {
              eventId: selectedEventId,
              userId: localMatch.userId,
              checkInCode: normalized,
            };
            preloadedRsvp = localMatch;
          } else {
            setScanStatus({
              type: 'error',
              text: `No confirmed registration in "${selectedEvent.title}" matched pass code "${normalized}".`,
            });
            return;
          }
        }

        if (!parsed) {
          setScanStatus({
            type: 'error',
            text: 'Unrecognized QR pass. Please scan a valid MVGR Member Attendance Pass QR.',
          });
          return;
        }

        // Enforce strict selected-event matching: reject QR passes from any other event
        if (parsed.eventId !== selectedEventId) {
          const otherEvent = liveEvents.find((ev) => ev.id === parsed.eventId);
          const otherLabel = otherEvent ? `"${otherEvent.title}"` : `event "${parsed.eventId}"`;
          setScanStatus({
            type: 'error',
            text: `This QR pass belongs to ${otherLabel}, not the selected event "${selectedEvent.title}". Switch the event selector above to scan passes for ${otherLabel}.`,
          });
          return;
        }

        if (selectedEvent.status === 'cancelled') {
          setScanStatus({
            type: 'error',
            text: `"${selectedEvent.title}" is marked as cancelled.`,
          });
          return;
        }

        const rsvp =
          preloadedRsvp || (await fetchSingleRsvp(selectedEventId, parsed.userId));
        if (!rsvp) {
          const waitlistEntry = await fetchSingleWaitlistEntry(
            selectedEventId,
            parsed.userId
          );
          if (waitlistEntry) {
            setScanStatus({
              type: 'error',
              text: `${waitlistEntry.displayName} is currently on the waitlist for "${selectedEvent.title}" and does not have a confirmed seat yet.`,
            });
            return;
          }
          setScanStatus({
            type: 'error',
            text: `Student is not registered for "${selectedEvent.title}".`,
          });
          return;
        }

        const existingAttendance =
          attendanceList.find((a) => a.userId === rsvp.userId) ||
          (await fetchSingleAttendance(selectedEventId, rsvp.userId));

        if (existingAttendance) {
          setAttendanceList((prev) =>
            prev.some((a) => a.userId === existingAttendance.userId)
              ? prev
              : [...prev, existingAttendance]
          );
          setScanStatus({
            type: 'info',
            text: `${rsvp.displayName} is already checked in for "${selectedEvent.title}".`,
          });
          return;
        }

        const created = await adminMarkAttendance(
          selectedEventId,
          rsvp,
          'qr-scan',
          parsed.checkInCode
        );

        setAttendanceList((prev) => [
          ...prev.filter((a) => a.userId !== created.userId),
          created,
        ]);
        setRsvps((prev) =>
          prev.some((r) => r.userId === rsvp.userId) ? prev : [...prev, rsvp]
        );

        setManualPassInput('');
        setScanStatus({
          type: 'success',
          text: `Saved check-in for ${rsvp.displayName} (${rsvp.department}) in "${selectedEvent.title}".`,
        });
      } catch (err) {
        setScanStatus({
          type: 'error',
          text: formatScanError(err, 'Unable to store student attendance check-in.'),
        });
      } finally {
        setBusy(false);
        processingScanRef.current = false;
      }
    },
    [attendanceList, liveEvents, rsvps, selectedEvent, selectedEventId]
  );

  useEffect(() => {
    processMemberQrRef.current = processMemberQr;
  }, [processMemberQr]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (
      !processingScanRef.current &&
      video.readyState === video.HAVE_ENOUGH_DATA &&
      video.videoWidth > 0
    ) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code && code.data && code.data !== lastDecodedRef.current) {
          lastDecodedRef.current = code.data;
          if (cooldownTimerRef.current !== null) {
            window.clearTimeout(cooldownTimerRef.current);
          }
          cooldownTimerRef.current = window.setTimeout(() => {
            lastDecodedRef.current = '';
          }, 1800);
          void processMemberQrRef.current(code.data);
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setScanStatus(null);
    lastDecodedRef.current = '';

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser. Upload a student QR screenshot or enter their pass code below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
          rafRef.current = requestAnimationFrame(scanFrame);
        }
      });
    } catch {
      stopCamera();
      setCameraError(
        'Camera permission was blocked or unavailable. You can upload a student QR image or enter their pass code below.'
      );
    }
  };

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanStatus(null);
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = imgUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Unable to read uploaded image file.'));
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded?.data) {
        setScanStatus({
          type: 'error',
          text: 'No QR code detected in that image. Try cropping closer to the student pass QR.',
        });
        return;
      }
      await processMemberQr(decoded.data);
    } catch (err) {
      setScanStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to scan uploaded QR image.',
      });
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const handleManualCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPassInput.trim()) return;
    await processMemberQr(manualPassInput.trim());
  };

  const handleToggleStudentAttendance = async (rsvp: EventRsvp) => {
    if (!selectedEvent) return;
    setBusy(true);
    onFeedback(null);
    try {
      const existing = attendanceByUid[rsvp.userId];
      if (existing) {
        await adminRemoveAttendance(selectedEvent.id, rsvp.userId);
        setAttendanceList((prev) => prev.filter((a) => a.userId !== rsvp.userId));
        onFeedback({
          type: 'success',
          text: `Removed attendance mark for ${rsvp.displayName}.`,
        });
      } else {
        const created = await adminMarkAttendance(selectedEvent.id, rsvp, 'organizer');
        setAttendanceList((prev) => [...prev, created]);
        onFeedback({
          type: 'success',
          text: `Marked ${rsvp.displayName} as attended.`,
        });
      }
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update attendance record.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (liveEvents.length === 0) {
    return (
      <div className="p-6 border border-slate-200 rounded-xl bg-slate-50 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-900">
          No live Firestore events found
        </p>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Publish the starter catalog or create a campus event first before scanning student attendance passes.
        </p>
        <button
          type="button"
          onClick={() => void onSeedCatalog()}
          className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
        >
          Publish Starter Catalog to Firestore
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Scan Member Attendance QR &amp; Session Feedback
          </h3>
          <p className="text-xs text-slate-500">
            Scan each student&apos;s Member Pass QR at check-in to mark attendance and unlock their certificate.
          </p>
        </div>

        <select
          aria-label="Select event for attendance check-in"
          value={selectedEventId}
          onChange={(e) => {
            setSelectedEventId(e.target.value);
            setScanStatus(null);
            setManualPassInput('');
          }}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8] max-w-sm"
        >
          {liveEvents.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title} ({ev.status})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Organizer QR Scanner */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 border border-slate-200 rounded-xl bg-[#FAFAFB] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#1A73E8]" />
                <h4 className="text-sm font-semibold text-slate-900">
                  Scan Member Attendance QR
                </h4>
              </div>
              {scanning && (
                <span className="text-xs font-semibold text-emerald-700">
                  Camera Live
                </span>
              )}
            </div>

            {selectedEvent && (
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Active Event Filter:</span>{' '}
                Only accepting QR passes for <span className="font-semibold text-[#1A73E8]">{selectedEvent.title}</span>.
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Ask the student to open their Member Panel or Event page and show their Attendance Pass QR. Keep the camera active to scan multiple students sequentially.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => (scanning ? stopCamera() : void startCamera())}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 ${
                  scanning
                    ? 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                    : 'text-white bg-[#1A73E8] hover:bg-[#1557B0]'
                }`}
              >
                {scanning ? (
                  <>
                    <CameraOff className="w-3.5 h-3.5" />
                    Stop Camera
                  </>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5" />
                    Start Camera Scanner
                  </>
                )}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadQrImage(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload QR Image
              </button>
            </div>

            {cameraError && (
              <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {cameraError}
              </p>
            )}

            {scanStatus && (
              <div
                className={`p-3 rounded-lg text-xs font-medium border flex items-start gap-2 ${
                  scanStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : scanStatus.type === 'info'
                      ? 'bg-blue-50 text-[#1557B0] border-blue-200'
                      : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                {scanStatus.type !== 'error' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{scanStatus.text}</span>
              </div>
            )}

            {scanning && (
              <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-950 aspect-video">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-44 h-44 border-2 border-[#1A73E8] rounded-xl shadow-inner" />
                </div>
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            <form
              onSubmit={(e) => void handleManualCheckIn(e)}
              className="pt-3 border-t border-slate-200 space-y-2"
            >
              <label
                htmlFor="manual-pass-input"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Manual Fallback · Pass Code or Student UID
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="manual-pass-input"
                  type="text"
                  value={manualPassInput}
                  onChange={(e) => setManualPassInput(e.target.value)}
                  placeholder="MVGR-... or UID"
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                />
                <button
                  type="submit"
                  disabled={busy || !manualPassInput.trim()}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Mark Present
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right: Attendance Roster & Post-Event Feedback */}
        <div className="lg:col-span-7 space-y-6">
          <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#1A73E8]" />
                <h4 className="text-sm font-semibold text-slate-900">
                  Registered &amp; Attended ({attendanceList.length} / {rsvps.length})
                </h4>
              </div>
              <button
                type="button"
                disabled={loading || busy || !selectedEventId}
                onClick={() => selectedEventId && void loadEventData(selectedEventId)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {loading ? (
              <p className="text-xs text-slate-500">
                Loading event roster and attendance records...
              </p>
            ) : rsvps.length === 0 ? (
              <p className="text-xs text-slate-500">
                No confirmed student RSVPs for this event yet.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {rsvps.map((rsvp) => {
                  const att = attendanceByUid[rsvp.userId];
                  const passCode = selectedEvent
                    ? buildMemberPassCode(selectedEvent.id, rsvp.userId)
                    : '';
                  return (
                    <div
                      key={rsvp.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {rsvp.displayName}
                        </p>
                        <p className="text-slate-500 truncate">
                          {rsvp.department} · {rsvp.yearOfStudy}
                          {passCode ? ` · ${passCode}` : ''}
                          {att
                            ? ` · Checked in (${att.method === 'qr-scan' ? 'QR Scan' : 'Organizer'})`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleStudentAttendance(rsvp)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg border shrink-0 cursor-pointer disabled:opacity-50 ${
                          att
                            ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {att ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Attended
                          </>
                        ) : (
                          'Mark Attended'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#1A73E8]" />
                <h4 className="text-sm font-semibold text-slate-900">
                  Session Feedback ({feedbackList.length})
                </h4>
              </div>
              {averageRating && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-700 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {averageRating} / 5.0
                </span>
              )}
            </div>

            {feedbackList.length === 0 ? (
              <p className="text-xs text-slate-500">
                {selectedEvent?.status === 'past'
                  ? 'No feedback submitted by attendees yet.'
                  : 'Feedback opens for registered attendees once the event is marked as past.'}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                {feedbackList.map((fb) => (
                  <div key={fb.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {fb.displayName} ·{' '}
                        <span className="font-normal text-slate-500">
                          {fb.department} · {fb.yearOfStudy}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-700 tabular-nums shrink-0">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {fb.rating}/5
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{fb.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
