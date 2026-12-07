import { Check, Copy, ExternalLink, Link2, MessageCircle, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface ShareStudentLinkModalProps {
  open: boolean;
  courseTitle: string;
  semesterLabel: string;
  onClose: () => void;
  onCopied: (message: string) => void;
}

type ShareTarget = 'overview' | 'available' | 'register' | 'ideas';

const SHARE_TARGETS: { id: ShareTarget; label: string; query: string }[] = [
  { id: 'overview', label: 'Student Portal Home', query: '' },
  { id: 'available', label: 'Available Students', query: '?tab=available' },
  { id: 'register', label: 'Submit Group & Idea', query: '?tab=register' },
  { id: 'ideas', label: 'Registered Ideas', query: '?tab=ideas' },
];

function resolveStudentOrigin(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  // In AI Studio dev preview (ais-dev-*), students need the shared preview origin (ais-pre-*).
  return origin.replace('://ais-dev-', '://ais-pre-');
}

export function ShareStudentLinkModal({
  open,
  courseTitle,
  semesterLabel,
  onClose,
  onCopied,
}: ShareStudentLinkModalProps) {
  const baseOrigin = useMemo(() => resolveStudentOrigin(), []);

  const [target, setTarget] = useState<ShareTarget>('overview');
  const [customUrl, setCustomUrl] = useState('');
  const [isCustomEdited, setIsCustomEdited] = useState(false);
  const [copiedType, setCopiedType] = useState<'link' | 'message' | null>(null);

  const defaultShareUrl = useMemo(() => {
    const selected = SHARE_TARGETS.find((t) => t.id === target);
    const suffix = selected?.query || '';
    return `${baseOrigin}${suffix}`;
  }, [baseOrigin, target]);

  const activeShareUrl = isCustomEdited ? customUrl.trim() || defaultShareUrl : defaultShareUrl;

  const whatsappMessage = useMemo(
    () =>
      `${courseTitle} (${semesterLabel}) — Student Project Portal\n` +
      `Form a 3-member group and submit your HTML & CSS website idea here:\n` +
      `${activeShareUrl}`,
    [courseTitle, semesterLabel, activeShareUrl]
  );

  const whatsappShareHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`,
    [whatsappMessage]
  );

  useEffect(() => {
    if (!open) return;
    setCopiedType(null);
  }, [open]);

  if (!open) return null;

  async function handleCopy(text: string, type: 'link' | 'message', toastMsg: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      onCopied(toastMsg);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      onCopied('Could not access clipboard — please copy the link manually.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-whatsapp-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageCircle className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h2
                id="share-whatsapp-title"
                className="text-base font-semibold text-slate-900 truncate"
              >
                Share Student Link on WhatsApp
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Send this link to your {courseTitle} WhatsApp group so students can access the portal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Student Destination */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Student Landing Section
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              {SHARE_TARGETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTarget(item.id);
                    setIsCustomEdited(false);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                    !isCustomEdited && target === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Direct Student Access URL */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="student-share-link"
                className="text-xs font-medium text-slate-700 flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5 text-slate-400" />
                Student Access Link
              </label>
              {isCustomEdited && (
                <button
                  type="button"
                  onClick={() => setIsCustomEdited(false)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Link
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                id="student-share-link"
                type="url"
                value={isCustomEdited ? customUrl : defaultShareUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setIsCustomEdited(true);
                }}
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              />
              <button
                type="button"
                onClick={() =>
                  handleCopy(activeShareUrl, 'link', 'Student access link copied to clipboard.')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Students opening this link automatically land in Student View without access to Instructor View.
            </p>
          </div>

          {/* WhatsApp Group Message Preview */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              WhatsApp Group Message Preview
            </span>
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 whitespace-pre-line break-all leading-relaxed">
              {whatsappMessage}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  whatsappMessage,
                  'message',
                  'WhatsApp message and link copied to clipboard.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedType === 'message' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Message Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy WhatsApp Message
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Share on WhatsApp
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
