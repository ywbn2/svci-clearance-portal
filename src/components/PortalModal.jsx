import React, { useContext } from 'react';
import ReactDOM from 'react-dom';
import { AppContext } from '../context/AppContext';
import { AlertTriangleIcon, KeyIcon, EyeIcon, EyeOffIcon } from '../icons';

const VARIANTS = {
  primary: {
    header: 'bg-blue-600',
    subtitle: 'text-blue-100/90',
    labelAccent: 'text-blue-700/80 dark:text-blue-400',
    targetBorder: 'border-blue-200/70 dark:border-blue-800/40',
    targetBg: 'bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:from-blue-950/30 dark:via-slate-900 dark:to-blue-950/20',
    avatarBg: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-700/50',
    confirmBtn: 'bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-900/20',
    focusRing: 'focus:border-blue-500 dark:focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15',
  },
  danger: {
    header: 'bg-rose-600',
    subtitle: 'text-rose-100/90',
    labelAccent: 'text-rose-700/80 dark:text-rose-400',
    targetBorder: 'border-rose-200/70 dark:border-rose-800/40',
    targetBg: 'bg-gradient-to-br from-rose-50 via-white to-rose-50 dark:from-rose-950/30 dark:via-slate-900 dark:to-rose-950/20',
    avatarBg: 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-700/50',
    confirmBtn: 'bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-900/20',
    focusRing: 'focus:border-rose-500 dark:focus:border-rose-400 focus:ring-4 focus:ring-rose-500/15',
  },
};

const SIZE_CLASS = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '4xl': 'max-w-4xl',
};

export const ModalPortal = ({ children }) => {
  const { darkMode } = useContext(AppContext);
  if (typeof document === 'undefined') return null;
  return ReactDOM.createPortal(
    <div className={darkMode ? 'dark' : ''} style={{ position: 'fixed', inset: 0, zIndex: 9999 }}>
      {children}
    </div>,
    document.body
  );
};

export const modalLabelClass =
  'block text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2';

export const modalInputClass =
  'w-full p-4 border-2 border-slate-200 dark:border-slate-700 focus:border-blue-500 dark:focus:border-blue-400 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-medium outline-none transition shadow-inner focus:ring-4 focus:ring-blue-500/15';

export const ModalBackdrop = ({ onClose, children, scrollable = false, className = '' }) => (
  <div
    className={`flex items-center justify-center p-4 animate-fade-in bg-black/30 dark:bg-black/60 backdrop-blur-sm ${scrollable ? 'items-start sm:items-center overflow-y-auto py-6' : ''} ${className}`}
    style={{ position: 'fixed', inset: 0, zIndex: 9999 }}
    onClick={onClose}
  >
    {children}
  </div>
);

export const ModalTarget = ({ label, title, subtitle, initials, variant = 'primary' }) => {
  const v = VARIANTS[variant] || VARIANTS.primary;
  return (
    <div className={`rounded-2xl border ${v.targetBorder} ${v.targetBg} p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-none`}>
      <p className={`text-xs font-black uppercase tracking-widest ${v.labelAccent} mb-3`}>{label}</p>
      <div className="flex items-center gap-3">
        {initials && (
          <div className={`w-11 h-11 rounded-full ${v.avatarBg} flex items-center justify-center font-black text-sm shrink-0 border shadow-sm`}>
            {initials}
          </div>
        )}
        <div className="min-w-0">
          {title && <p className="font-black text-base text-slate-800 dark:text-white truncate">{title}</p>}
          {subtitle && <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>
    </div>
  );
};

export const ModalFooter = ({
  onCancel,
  onConfirm,
  cancelText = 'Cancel',
  confirmText = 'Confirm',
  variant = 'primary',
  confirmDisabled = false,
  loading = false,
  children,
}) => {
  const v = VARIANTS[variant] || VARIANTS.primary;
  if (children) {
    return <div className="flex gap-3 pt-1">{children}</div>;
  }
  return (
    <div className="flex gap-3 pt-1">
      <button
        type="button"
        onClick={onCancel}
        className="flex-1 py-3 text-slate-700 dark:text-white font-bold border border-slate-200 dark:border-slate-600 rounded-2xl bg-white dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors duration-150"
      >
        {cancelText}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={confirmDisabled || loading}
        className={`flex-1 py-3 text-white font-bold rounded-2xl transition disabled:opacity-50 disabled:cursor-not-allowed ${v.confirmBtn}`}
      >
        {loading ? 'Please wait…' : confirmText}
      </button>
    </div>
  );
};

export const FormModal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon: Icon,
  variant = 'primary',
  size = 'md',
  scrollable = true,
  children,
  footer,
  onCancel,
  onConfirm,
  cancelText,
  confirmText,
  confirmDisabled,
  loading,
  stopBackdropClose = false,
}) => {
  if (!isOpen) return null;
  const v = VARIANTS[variant] || VARIANTS.primary;

  return (
    <ModalPortal>
      <ModalBackdrop
        scrollable={scrollable}
        onClose={stopBackdropClose ? undefined : onClose}
      >
        <div
          className={`w-full ${SIZE_CLASS[size] || SIZE_CLASS.md} bg-white dark:bg-slate-900 rounded-3xl shadow-[0_32px_80px_rgba(0,0,0,0.28)] border border-slate-200/60 dark:border-slate-700/60 overflow-hidden my-auto`}
          onClick={e => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
        >
          <div className={`${v.header} px-6 pt-6 pb-5`}>
            <div className="flex items-center gap-4">
              {Icon && (
                <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0 shadow-lg">
                  <Icon className="w-6 h-6 text-white" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-xl font-black text-white tracking-tight">{title}</h2>
                {subtitle && <p className={`${v.subtitle} text-sm font-medium mt-0.5`}>{subtitle}</p>}
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {children}
            {footer ?? (
              (onCancel || onConfirm) && (
                <ModalFooter
                  onCancel={onCancel || onClose}
                  onConfirm={onConfirm}
                  cancelText={cancelText}
                  confirmText={confirmText}
                  variant={variant}
                  confirmDisabled={confirmDisabled}
                  loading={loading}
                />
              )
            )}
          </div>
        </div>
      </ModalBackdrop>
    </ModalPortal>
  );
};

export const Modal = ({
  isOpen,
  title,
  text,
  confirmText = 'Yes, Proceed',
  onConfirm,
  onCancel,
  isDanger = false,
  targetTitle,
  targetSubtitle,
  targetInitials,
}) => {
  if (!isOpen) return null;
  const variant = isDanger ? 'danger' : 'primary';
  const v = VARIANTS[variant];
  const DefaultIcon = isDanger ? AlertTriangleIcon : null;

  return (
    <ModalPortal>
      <ModalBackdrop onClose={onCancel}>
        <div
          className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-[0_32px_80px_rgba(0,0,0,0.28)] border border-slate-200/60 dark:border-slate-700/60 overflow-hidden"
          onClick={e => e.stopPropagation()}
          role="alertdialog"
          aria-modal="true"
        >
          <div className={`${v.header} px-6 pt-6 pb-5`}>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0 shadow-lg">
                {DefaultIcon ? (
                  <DefaultIcon className="w-6 h-6 text-white" />
                ) : (
                  <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
              </div>
              <div>
                <h2 className="text-xl font-black text-white tracking-tight">{title}</h2>
                <p className={`${v.subtitle} text-sm font-medium mt-0.5`}>
                  {isDanger ? 'This action may be permanent' : 'Please review before continuing'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <ModalTarget
              label={isDanger ? 'Confirm Action' : 'Action Details'}
              title={targetTitle}
              subtitle={targetSubtitle || text}
              initials={targetInitials}
              variant={variant}
            />

            <ModalFooter
              onCancel={onCancel}
              onConfirm={onConfirm}
              cancelText="Cancel"
              confirmText={confirmText}
              variant={variant}
            />
          </div>
        </div>
      </ModalBackdrop>
    </ModalPortal>
  );
};

export const SecretKeyModal = ({
  isOpen,
  title = 'Confirm Validation',
  subtitle = 'Enter your secret key to continue',
  targetLabel = 'Validation Target',
  targetTitle,
  targetSubtitle = 'Enter your secret key to proceed with this student.',
  targetInitials,
  keyInput,
  onKeyInputChange,
  showSecretKey,
  onShowSecretKey,
  onHideSecretKey,
  onCancel,
  onConfirm,
  confirmText = 'Confirm',
}) => (
  <FormModal
    isOpen={isOpen}
    onClose={onCancel}
    title={title}
    subtitle={subtitle}
    icon={KeyIcon}
    stopBackdropClose
    footer={
      <ModalFooter onCancel={onCancel} onConfirm={onConfirm} confirmText={confirmText} />
    }
  >
    <ModalTarget
      label={targetLabel}
      title={targetTitle}
      subtitle={targetSubtitle}
      initials={targetInitials}
    />

    <div>
      <label className={modalLabelClass}>Secret Key</label>
      <div className="relative">
        <input
          type={showSecretKey ? 'text' : 'password'}
          value={keyInput}
          onChange={e => onKeyInputChange(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && onConfirm()}
          className="w-full p-4 pr-16 border-2 border-slate-200 dark:border-slate-700 focus:border-blue-500 dark:focus:border-blue-400 rounded-2xl bg-slate-50 dark:bg-slate-800 dark:text-white font-mono font-bold text-lg outline-none transition shadow-inner focus:ring-4 focus:ring-blue-500/15"
          placeholder="Enter your secret key..."
          autoFocus
        />
        <button
          type="button"
          onMouseDown={onShowSecretKey}
          onMouseUp={onHideSecretKey}
          onMouseLeave={onHideSecretKey}
          onTouchStart={e => { e.preventDefault(); onShowSecretKey(); }}
          onTouchEnd={onHideSecretKey}
          onContextMenu={e => e.preventDefault()}
          className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 select-none cursor-pointer"
        >
          {showSecretKey ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
        </button>
      </div>
    </div>
  </FormModal>
);
