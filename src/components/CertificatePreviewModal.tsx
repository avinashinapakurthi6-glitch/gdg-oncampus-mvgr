import { useEffect, useState } from 'react';
import { Award, Download, X } from 'lucide-react';
import {
  buildFieldValues,
  downloadCertificatePng,
  PRESET_MVGR_CLASSIC,
  renderCertificateToDataUrl,
} from '../lib/certificateGenerator';
import { formatEventDate } from '../lib/formatters';
import { fetchCertificateTemplate } from '../services/communityService';
import { DEFAULT_CERTIFICATE_FIELDS, type IssuedCertificate } from '../types/community';

interface CertificatePreviewModalProps {
  certificate: IssuedCertificate | null;
  onClose: () => void;
}

export function CertificatePreviewModal({
  certificate,
  onClose,
}: CertificatePreviewModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!certificate) {
      setPreviewUrl(null);
      setError(null);
      return;
    }

    let cancelled = false;
    const generate = async () => {
      setLoading(true);
      setError(null);
      try {
        const savedTemplate = await fetchCertificateTemplate(certificate.eventId);
        const template = savedTemplate ?? {
          eventId: certificate.eventId,
          templateImage: PRESET_MVGR_CLASSIC,
          aspectWidth: 1600,
          aspectHeight: 1131,
          fields: DEFAULT_CERTIFICATE_FIELDS,
          updatedBy: certificate.issuedBy,
        };

        const values = buildFieldValues({
          studentName: certificate.studentName,
          eventTitle: certificate.eventTitle,
          eventDate: certificate.eventDate,
          department: certificate.department,
          yearOfStudy: certificate.yearOfStudy,
          certificateCode: certificate.certificateCode,
        });

        const dataUrl = await renderCertificateToDataUrl(template, values);
        if (!cancelled) {
          setPreviewUrl(dataUrl);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Unable to generate certificate preview.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void generate();
    return () => {
      cancelled = true;
    };
  }, [certificate]);

  if (!certificate) return null;

  const handleDownload = () => {
    if (!previewUrl) return;
    const safeName = certificate.studentName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    downloadCertificatePng(previewUrl, `${certificate.eventId}-${safeName || 'certificate'}.png`);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-preview-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center justify-between gap-3 min-w-0 flex-1">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
              <Award className="w-5 h-5 text-[#1A73E8] shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0 flex-1">
                <h2
                  id="certificate-preview-title"
                  className="text-sm sm:text-base font-bold text-slate-900 truncate"
                >
                  Certificate · {certificate.eventTitle}
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                  {certificate.certificateCode} · {certificate.studentName} ·{' '}
                  {formatEventDate(certificate.eventDate)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              className="sm:hidden w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              disabled={!previewUrl || loading}
              onClick={handleDownload}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              className="hidden sm:inline-flex w-9 h-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 bg-[#FAFAFB]">
          {loading ? (
            <div className="aspect-[16/11] w-full bg-white border border-slate-200 rounded-xl flex items-center justify-center text-sm text-slate-500">
              Rendering personalized certificate...
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs font-medium text-red-800">
              {error}
            </div>
          ) : previewUrl ? (
            <div className="bg-white border border-slate-200 rounded-xl p-2 sm:p-3">
              <img
                src={previewUrl}
                alt={`Certificate for ${certificate.studentName}`}
                className="w-full h-auto rounded-lg block"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
