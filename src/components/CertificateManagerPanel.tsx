import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Move,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  buildFieldValues,
  compressTemplateImageFile,
  downloadCertificatePng,
  PRESET_MVGR_CLASSIC,
  renderCertificateToCanvas,
  renderCertificateToDataUrl,
} from '../lib/certificateGenerator';
import { formatEventDate } from '../lib/formatters';
import {
  deleteCertificateTemplate,
  fetchCertificateTemplate,
  fetchEventAttendanceList,
  fetchEventCertificates,
  fetchEventRsvps,
  issueCertificate,
  issueCertificatesBatch,
  revokeCertificate,
  saveCertificateTemplate,
  subscribeCertificateTemplate,
  subscribeEventAttendanceList,
  subscribeEventCertificates,
  subscribeEventRsvps,
} from '../services/communityService';
import {
  DEFAULT_CERTIFICATE_FIELDS,
  type CampusEvent,
  type CertificateFieldConfig,
  type CertificateFieldKey,
  type CertificateFontFamily,
  type CertificateFontWeight,
  type CertificateTextAlign,
  type EventAttendance,
  type EventRsvp,
  type IssuedCertificate,
} from '../types/community';

interface CertificateManagerPanelProps {
  events: CampusEvent[];
  onSeedCatalog: () => Promise<void>;
  onFeedback: (feedback: { type: 'success' | 'error'; text: string } | null) => void;
}

const FONT_FAMILIES: CertificateFontFamily[] = [
  'Plus Jakarta Sans',
  'Outfit',
  'Georgia',
  'JetBrains Mono',
];

export function CertificateManagerPanel({
  events,
  onSeedCatalog,
  onFeedback,
}: CertificateManagerPanelProps) {
  const liveEvents = useMemo(
    () => events.filter((ev) => !ev.isStarterPreview),
    [events]
  );

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const selectedEvent = useMemo(
    () => liveEvents.find((ev) => ev.id === selectedEventId) || null,
    [liveEvents, selectedEventId]
  );

  // Template state
  const [templateImage, setTemplateImage] = useState<string>(PRESET_MVGR_CLASSIC);
  const [aspectWidth, setAspectWidth] = useState<number>(1600);
  const [aspectHeight, setAspectHeight] = useState<number>(1131);
  const [fields, setFields] = useState<CertificateFieldConfig[]>(() =>
    DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f }))
  );
  const [hasSavedTemplate, setHasSavedTemplate] = useState(false);
  const [templateDirty, setTemplateDirty] = useState(false);

  // Interactive editor state
  const [activeFieldKey, setActiveFieldKey] = useState<CertificateFieldKey>('studentName');
  const [sampleName, setSampleName] = useState('Aarav Sharma');
  const [sampleDept, setSampleDept] = useState('CSE · 3rd Year');
  const [showAnchors, setShowAnchors] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  // Roster, attendance & issuance state
  const [rsvps, setRsvps] = useState<EventRsvp[]>([]);
  const [attendanceList, setAttendanceList] = useState<EventAttendance[]>([]);
  const [issuedCerts, setIssuedCerts] = useState<IssuedCertificate[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const loadEventCertificateData = useCallback(async (eventId: string) => {
    if (!eventId) return;
    setLoadingData(true);
    try {
      const [tpl, eventRsvps, attendanceEntries, certs] = await Promise.all([
        fetchCertificateTemplate(eventId),
        fetchEventRsvps(eventId),
        fetchEventAttendanceList(eventId),
        fetchEventCertificates(eventId),
      ]);

      if (tpl) {
        setTemplateImage(tpl.templateImage);
        setAspectWidth(tpl.aspectWidth);
        setAspectHeight(tpl.aspectHeight);
        setFields(tpl.fields);
        setHasSavedTemplate(true);
      } else {
        setTemplateImage(PRESET_MVGR_CLASSIC);
        setAspectWidth(1600);
        setAspectHeight(1131);
        setFields(DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })));
        setHasSavedTemplate(false);
      }
      setTemplateDirty(false);
      setRsvps(eventRsvps);
      setAttendanceList(attendanceEntries);
      setIssuedCerts(certs);
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load certificate workspace.',
      });
    } finally {
      setLoadingData(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    if (!selectedEventId) return;
    setLoadingData(true);
    let tplReady = false;
    let rsvpReady = false;
    let attReady = false;
    let certReady = false;
    const maybeClearLoading = () => {
      if (tplReady && rsvpReady && attReady && certReady) setLoadingData(false);
    };

    const unsubTpl = subscribeCertificateTemplate(
      selectedEventId,
      (tpl) => {
        tplReady = true;
        if (tpl) {
          setTemplateImage(tpl.templateImage);
          setAspectWidth(tpl.aspectWidth);
          setAspectHeight(tpl.aspectHeight);
          setFields(tpl.fields);
          setHasSavedTemplate(true);
        } else {
          setTemplateImage(PRESET_MVGR_CLASSIC);
          setAspectWidth(1600);
          setAspectHeight(1131);
          setFields(DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })));
          setHasSavedTemplate(false);
        }
        setTemplateDirty(false);
        maybeClearLoading();
      },
      (err) => {
        tplReady = true;
        maybeClearLoading();
        onFeedback({ type: 'error', text: err.message || 'Failed to sync certificate template.' });
      }
    );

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
        onFeedback({ type: 'error', text: err.message || 'Failed to sync RSVPs.' });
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
        onFeedback({ type: 'error', text: err.message || 'Failed to sync attendance records.' });
      }
    );

    const unsubCerts = subscribeEventCertificates(
      selectedEventId,
      (items) => {
        certReady = true;
        setIssuedCerts(items);
        maybeClearLoading();
      },
      (err) => {
        certReady = true;
        maybeClearLoading();
        onFeedback({ type: 'error', text: err.message || 'Failed to sync issued certificates.' });
      }
    );

    return () => {
      unsubTpl();
      unsubRsvps();
      unsubAtt();
      unsubCerts();
    };
  }, [selectedEventId, onFeedback]);

  // Live canvas preview render
  useEffect(() => {
    if (!selectedEvent || !canvasRef.current) return;
    const values = buildFieldValues({
      studentName: sampleName || 'Student Name',
      eventTitle: selectedEvent.title,
      eventDate: selectedEvent.startDate,
      department: sampleDept || 'CSE · 3rd Year',
      certificateCode: 'MVGR-2026-DEMO-9A4C',
    });

    void renderCertificateToCanvas(
      canvasRef.current,
      { templateImage, aspectWidth, aspectHeight, fields },
      values
    ).catch((err) => {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to render certificate preview.',
      });
    });
  }, [selectedEvent, templateImage, aspectWidth, aspectHeight, fields, sampleName, sampleDept, onFeedback]);

  const activeField = useMemo(
    () => fields.find((f) => f.key === activeFieldKey) || fields[0],
    [fields, activeFieldKey]
  );

  const updateField = (key: CertificateFieldKey, patch: Partial<CertificateFieldConfig>) => {
    setFields((prev) => prev.map((f) => (f.key === key ? { ...f, ...patch } : f)));
    setTemplateDirty(true);
  };

  const positionActiveFieldFromPointer = (clientX: number, clientY: number) => {
    if (!previewWrapRef.current) return;
    const rect = previewWrapRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.round(Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100)) * 10) / 10;
    const yPct = Math.round(Math.max(2, Math.min(98, ((clientY - rect.top) / rect.height) * 100)) * 10) / 10;
    updateField(activeFieldKey, { xPct, yPct });
  };

  const handleTemplateUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    onFeedback(null);
    try {
      const { dataUrl, width, height } = await compressTemplateImageFile(file);
      setTemplateImage(dataUrl);
      setAspectWidth(width);
      setAspectHeight(height);
      setTemplateDirty(true);
      onFeedback({
        type: 'success',
        text: `Loaded custom template (${width} x ${height}px). Position fields and click Save Template.`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process uploaded template.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!selectedEvent) return;
    setBusy(true);
    onFeedback(null);
    try {
      await saveCertificateTemplate(selectedEvent.id, {
        templateImage,
        aspectWidth,
        aspectHeight,
        fields,
      });
      setHasSavedTemplate(true);
      setTemplateDirty(false);
      onFeedback({
        type: 'success',
        text: `Saved certificate template for "${selectedEvent.title}".`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save certificate template.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (!selectedEvent) return;
    setBusy(true);
    onFeedback(null);
    try {
      await deleteCertificateTemplate(selectedEvent.id);
      setTemplateImage(PRESET_MVGR_CLASSIC);
      setAspectWidth(1600);
      setAspectHeight(1131);
      setFields(DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })));
      setHasSavedTemplate(false);
      setTemplateDirty(false);
      onFeedback({
        type: 'success',
        text: 'Removed saved custom template. Reverted to MVGR Classic backdrop.',
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete saved template.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSample = async () => {
    if (!selectedEvent) return;
    setBusy(true);
    try {
      const values = buildFieldValues({
        studentName: sampleName || 'Student Name',
        eventTitle: selectedEvent.title,
        eventDate: selectedEvent.startDate,
        department: sampleDept || 'CSE · 3rd Year',
        certificateCode: 'MVGR-2026-SAMPLE-01',
      });
      const dataUrl = await renderCertificateToDataUrl(
        { templateImage, aspectWidth, aspectHeight, fields },
        values
      );
      downloadCertificatePng(dataUrl, `${selectedEvent.id}-sample-certificate.png`);
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to export sample PNG.',
      });
    } finally {
      setBusy(false);
    }
  };

  const attendanceMap = useMemo(() => {
    const map: Record<string, EventAttendance> = {};
    for (const entry of attendanceList) {
      map[entry.userId] = entry;
    }
    return map;
  }, [attendanceList]);

  const issuedMap = useMemo(() => {
    const map: Record<string, IssuedCertificate> = {};
    for (const c of issuedCerts) {
      map[c.userId] = c;
    }
    return map;
  }, [issuedCerts]);

  const pendingAttendedRsvps = useMemo(
    () => rsvps.filter((r) => Boolean(attendanceMap[r.userId]) && !issuedMap[r.userId]),
    [rsvps, attendanceMap, issuedMap]
  );

  const ensureTemplateSavedBeforeIssuing = async () => {
    if (!selectedEvent) return;
    if (!hasSavedTemplate || templateDirty) {
      await saveCertificateTemplate(selectedEvent.id, {
        templateImage,
        aspectWidth,
        aspectHeight,
        fields,
      });
      setHasSavedTemplate(true);
      setTemplateDirty(false);
    }
  };

  const handleIssueOne = async (rsvp: EventRsvp) => {
    if (!selectedEvent) return;
    if (!attendanceMap[rsvp.userId]) {
      onFeedback({
        type: 'error',
        text: `${rsvp.displayName} has not been marked as attended yet. Scan their QR pass in Attendance & QR first.`,
      });
      return;
    }
    setBusy(true);
    onFeedback(null);
    try {
      await ensureTemplateSavedBeforeIssuing();
      const created = await issueCertificate(selectedEvent, rsvp);
      setIssuedCerts((prev) => [
        ...prev.filter((c) => c.userId !== created.userId),
        created,
      ]);
      onFeedback({
        type: 'success',
        text: `Issued certificate ${created.certificateCode} to ${rsvp.displayName}.`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to issue certificate.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueAllAttended = async () => {
    if (!selectedEvent || pendingAttendedRsvps.length === 0) return;
    setBusy(true);
    onFeedback(null);
    try {
      await ensureTemplateSavedBeforeIssuing();
      const count = await issueCertificatesBatch(selectedEvent, pendingAttendedRsvps);
      const freshCerts = await fetchEventCertificates(selectedEvent.id);
      setIssuedCerts(freshCerts);
      onFeedback({
        type: 'success',
        text: `Issued ${count} certificate${count === 1 ? '' : 's'} to attended students for "${selectedEvent.title}".`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to issue certificates in bulk.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (userId: string, name: string) => {
    if (!selectedEvent) return;
    setBusy(true);
    onFeedback(null);
    try {
      await revokeCertificate(selectedEvent.id, userId);
      setIssuedCerts((prev) => prev.filter((c) => c.userId !== userId));
      onFeedback({
        type: 'success',
        text: `Revoked certificate for ${name}.`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to revoke certificate.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadStudentCert = async (cert: IssuedCertificate) => {
    setBusy(true);
    try {
      const values = buildFieldValues({
        studentName: cert.studentName,
        eventTitle: cert.eventTitle,
        eventDate: cert.eventDate,
        department: cert.department,
        yearOfStudy: cert.yearOfStudy,
        certificateCode: cert.certificateCode,
      });
      const dataUrl = await renderCertificateToDataUrl(
        { templateImage, aspectWidth, aspectHeight, fields },
        values
      );
      const slugName = cert.studentName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      downloadCertificatePng(dataUrl, `${cert.eventId}-${slugName || 'student'}.png`);
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to generate student PNG.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (liveEvents.length === 0) {
    return (
      <div className="border border-slate-200 rounded-xl p-8 bg-[#FAFAFB] text-center space-y-4">
        <Award className="w-8 h-8 text-[#1A73E8] mx-auto" />
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-slate-900">
            Publish Events to Firestore First
          </h3>
          <p className="text-sm text-slate-600">
            Certificate templates and student issuances bind to live Firestore events. Publish the MVGR starter catalog or create an event in the Events tab to begin.
          </p>
        </div>
        <button
          type="button"
          onClick={onSeedCatalog}
          className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
        >
          Publish Starter Catalog to Firestore
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Event selector + Template actions bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="flex-1 max-w-md space-y-1.5">
          <label
            htmlFor="cert-event-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Select Campus Event
          </label>
          <select
            id="cert-event-select"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="w-full px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
          >
            {liveEvents.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({formatEventDate(ev.startDate)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void handleTemplateUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Template Image
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTemplateImage(PRESET_MVGR_CLASSIC);
              setAspectWidth(1600);
              setAspectHeight(1131);
              setFields(DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })));
              setTemplateDirty(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            MVGR Classic Backdrop
          </button>
          {hasSavedTemplate && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDeleteTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Saved
            </button>
          )}
          <button
            type="button"
            disabled={busy || !selectedEvent}
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Test Sample PNG
          </button>
          <button
            type="button"
            disabled={busy || !selectedEvent}
            onClick={handleSaveTemplate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {templateDirty ? 'Save Template*' : 'Save Template'}
          </button>
        </div>
      </div>

      {/* Template Designer Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Canvas Preview */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 flex items-center gap-2">
              <Move className="w-3.5 h-3.5 text-[#1A73E8]" />
              <span>
                Click or drag on the preview to position{' '}
                <strong className="text-slate-900">{activeField?.label}</strong>
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showAnchors}
                onChange={(e) => setShowAnchors(e.target.checked)}
                className="rounded border-slate-300"
              />
              Show field pins
            </label>
          </div>

          <div
            ref={previewWrapRef}
            onPointerDown={(e) => {
              setIsDragging(true);
              positionActiveFieldFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!isDragging) return;
              positionActiveFieldFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => setIsDragging(false)}
            onPointerLeave={() => setIsDragging(false)}
            className="relative w-full bg-slate-100 border border-slate-200 rounded-xl overflow-hidden select-none cursor-crosshair touch-none"
          >
            <canvas
              ref={canvasRef}
              className="w-full h-auto block"
            />
            {showAnchors &&
              fields
                .filter((f) => f.enabled)
                .map((f) => {
                  const isActive = f.key === activeFieldKey;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setActiveFieldKey(f.key);
                        setIsDragging(true);
                      }}
                      style={{ left: `${f.xPct}%`, top: `${f.yPct}%` }}
                      title={`${f.label} (${f.xPct}%, ${f.yPct}%)`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-transform cursor-grab active:cursor-grabbing ${
                        isActive
                          ? 'bg-[#1A73E8] text-white border-white shadow-sm scale-105 z-10'
                          : 'bg-white/90 text-slate-700 border-slate-300 hover:border-[#1A73E8]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Preview Student Name
              </label>
              <input
                type="text"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Preview Department &amp; Year
              </label>
              <input
                type="text"
                value={sampleDept}
                onChange={(e) => setSampleDept(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Field Styling & Coordinates Inspector */}
        <div className="xl:col-span-5 bg-[#FAFAFB] border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Placeholder Fields</h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {aspectWidth} x {aspectHeight}px
            </span>
          </div>

          <div className="space-y-1.5">
            {fields.map((field) => {
              const isSelected = field.key === activeFieldKey;
              return (
                <div
                  key={field.key}
                  onClick={() => setActiveFieldKey(field.key)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-white border-[#1A73E8] text-slate-900'
                      : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white'
                  }`}
                >
                  <label
                    className="inline-flex items-center gap-2 font-medium cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={field.enabled}
                      onChange={(e) => updateField(field.key, { enabled: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    <span>{field.label}</span>
                  </label>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {field.xPct}%, {field.yPct}%
                  </span>
                </div>
              );
            })}
          </div>

          {activeField && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <p className="text-xs font-semibold text-slate-900">
                Style: {activeField.label}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    X Position (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={activeField.xPct}
                    onChange={(e) =>
                      updateField(activeField.key, {
                        xPct: Math.max(0, Math.min(100, Number(e.target.value))),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Y Position (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={activeField.yPct}
                    onChange={(e) =>
                      updateField(activeField.key, {
                        yPct: Math.max(0, Math.min(100, Number(e.target.value))),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Size
                  </label>
                  <input
                    type="number"
                    min={8}
                    max={120}
                    value={activeField.fontSize}
                    onChange={(e) =>
                      updateField(activeField.key, {
                        fontSize: Math.max(8, Math.min(120, Number(e.target.value))),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Weight
                  </label>
                  <select
                    value={activeField.fontWeight}
                    onChange={(e) =>
                      updateField(activeField.key, {
                        fontWeight: e.target.value as CertificateFontWeight,
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="400">Regular</option>
                    <option value="600">Semibold</option>
                    <option value="700">Bold</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Align
                  </label>
                  <select
                    value={activeField.align}
                    onChange={(e) =>
                      updateField(activeField.key, {
                        align: e.target.value as CertificateTextAlign,
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Font Family
                  </label>
                  <select
                    value={activeField.fontFamily}
                    onChange={(e) =>
                      updateField(activeField.key, {
                        fontFamily: e.target.value as CertificateFontFamily,
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {FONT_FAMILIES.map((ff) => (
                      <option key={ff} value={ff}>
                        {ff}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Color
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={activeField.color}
                      onChange={(e) => updateField(activeField.key, { color: e.target.value })}
                      className="w-8 h-8 p-0.5 bg-white border border-slate-300 rounded cursor-pointer"
                    />
                    <span className="text-[11px] font-mono text-slate-600 truncate">
                      {activeField.color}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Attendee Certificate Issuance Table */}
      <div className="border-t border-slate-200 pt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Event Attendees &amp; Certificate Issuance
            </h3>
            <p className="text-xs text-slate-500 tabular-nums">
              {attendanceList.length} attended of {rsvps.length} RSVP{rsvps.length === 1 ? '' : 's'} ·{' '}
              {issuedCerts.length} certificate{issuedCerts.length === 1 ? '' : 's'} issued (attendance required)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || loadingData || !selectedEventId}
              onClick={() => selectedEventId && void loadEventCertificateData(selectedEventId)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Refresh Attendance
            </button>
            {pendingAttendedRsvps.length > 0 && (
              <button
                type="button"
                disabled={busy || loadingData}
                onClick={handleIssueAllAttended}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Issue to All Attended ({pendingAttendedRsvps.length})
              </button>
            )}
          </div>
        </div>

        {loadingData ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl bg-[#FAFAFB]">
            Loading RSVPs, attendance, and certificate records...
          </div>
        ) : rsvps.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl bg-[#FAFAFB]">
            No student RSVPs recorded for this event yet. Students must register and have their attendance QR scanned before earning a certificate.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#FAFAFB] border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold">Department &amp; Year</th>
                  <th className="py-2.5 px-4 font-semibold">Attendance</th>
                  <th className="py-2.5 px-4 font-semibold">Certificate ID</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {rsvps.map((rsvp) => {
                  const cert = issuedMap[rsvp.userId];
                  const attRecord = attendanceMap[rsvp.userId];
                  const attended = Boolean(attRecord);
                  return (
                    <tr key={rsvp.userId}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {rsvp.displayName}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {rsvp.department} · {rsvp.yearOfStudy}
                      </td>
                      <td className="py-2.5 px-4">
                        {attRecord ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Attended ({attRecord.method === 'qr-scan' ? 'QR Scan' : 'Organizer'})
                          </span>
                        ) : (
                          <span className="text-slate-400">Not Attended</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                        {cert ? (
                          <span className="text-emerald-700 font-semibold">
                            {cert.certificateCode}
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            {attended ? 'Eligible' : 'Locked'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                        {cert ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDownloadStudentCert(cert)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1A73E8] border border-[#1A73E8]/30 rounded-md hover:bg-blue-50 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              Download PNG
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRevoke(rsvp.userId, rsvp.displayName)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                            >
                              Revoke
                            </button>
                          </>
                        ) : attended ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleIssueOne(rsvp)}
                            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#1A73E8] rounded-md hover:bg-[#1557B0] disabled:opacity-50 cursor-pointer"
                          >
                            Issue Certificate
                          </button>
                        ) : (
                          <span className="inline-block px-2.5 py-1 text-xs font-medium text-slate-400 bg-slate-50 border border-slate-200 rounded-md">
                            Attendance Required
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
