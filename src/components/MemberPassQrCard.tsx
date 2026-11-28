import { useEffect, useState } from 'react';
import { CheckCircle2, Download, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import {
  buildMemberPassCode,
  buildMemberPassQrPayload,
} from '../services/communityService';

interface MemberPassQrCardProps {
  eventId: string;
  eventTitle: string;
  userId: string;
  displayName: string;
  attended?: boolean;
  compact?: boolean;
}

export function MemberPassQrCard({
  eventId,
  eventTitle,
  userId,
  displayName,
  attended = false,
  compact = false,
}: MemberPassQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const passCode = buildMemberPassCode(eventId, userId);

  useEffect(() => {
    let cancelled = false;
    const payload = buildMemberPassQrPayload(eventId, userId);
    QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [eventId, userId]);

  const handleDownloadPass = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 820;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#1A73E8';
    ctx.fillRect(0, 0, canvas.width, 14);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GDG on Campus · MVGR Attendance Pass', 320, 68);

    ctx.fillStyle = '#1E293B';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(eventTitle.slice(0, 44), 320, 112);

    ctx.fillStyle = '#475569';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(displayName.slice(0, 40), 320, 148);

    const img = new Image();
    img.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    });
    ctx.drawImage(img, 120, 184, 400, 400);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(passCode, 320, 646);

    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Show this QR pass to the organizer at check-in', 320, 696);

    const link = document.createElement('a');
    link.download = `${eventId}-member-pass.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div
      className={`border border-slate-200 rounded-xl bg-white ${
        compact ? 'p-3.5 space-y-3' : 'p-4 space-y-3.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <QrCode className="w-4 h-4 text-[#1A73E8]" />
          <span>Member Attendance Pass</span>
        </div>
        {attended ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified
          </span>
        ) : (
          <span className="text-[11px] font-medium text-slate-500">
            Ready for Check-In
          </span>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Attendance pass QR for ${eventTitle}`}
              className={compact ? 'w-32 h-32 object-contain' : 'w-36 h-36 object-contain'}
            />
          ) : (
            <div className={`${compact ? 'w-32 h-32' : 'w-36 h-36'} bg-slate-100 animate-pulse rounded`} />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              Pass Code
            </p>
            <p className="font-mono text-sm font-bold text-slate-900 tabular-nums break-all">
              {passCode}
            </p>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {attended
              ? 'Your attendance is marked for this event. Certificates unlock after issuance.'
              : 'Show this QR to the organizer at check-in. Attendance is required to earn your certificate.'}
          </p>
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={() => void handleDownloadPass()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-[#FAFAFB] border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Pass PNG
          </button>
        </div>
      </div>
    </div>
  );
}
