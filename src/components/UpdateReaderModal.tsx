import { X } from 'lucide-react';
import { formatEventDate } from '../lib/formatters';
import type { CommunityUpdate } from '../types/community';

interface UpdateReaderModalProps {
  update: CommunityUpdate | null;
  onClose: () => void;
}

export function UpdateReaderModal({ update, onClose }: UpdateReaderModalProps) {
  if (!update) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-reader-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
            <span>{update.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatEventDate(update.publishedAt)}</span>
            {update.pinned && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#1A73E8] font-semibold">Pinned Notice</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close update reader"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <article className="p-6 sm:p-8 space-y-5">
          <h2
            id="update-reader-title"
            className="text-2xl font-bold text-slate-900 tracking-tight text-balance"
          >
            {update.title}
          </h2>
          <p className="text-sm text-slate-500">
            By {update.authorName} · {update.authorRole}
          </p>
          <div className="border-t border-slate-200 pt-5 text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
            {update.body}
          </div>
        </article>
      </div>
    </div>
  );
}
