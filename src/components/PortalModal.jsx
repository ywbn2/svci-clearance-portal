import React, { useContext, useEffect, useId, useRef } from 'react';
import ReactDOM from 'react-dom';
import { AppContext } from '../context/AppContext';
import { AlertTriangleIcon, KeyIcon, EyeIcon, EyeOffIcon } from '../icons';

const VARIANTS = {
  primary: {
    header: 'bg-svci-navy border-b border-svci-gold/40',
    subtitle: 'text-blue-100/90',
    labelAccent: 'text-svci-navy dark:text-blue-300',
    targetBorder: 'border-slate-200 dark:border-slate-700/80',
    targetBg: 'bg-slate-50/90 dark:bg-slate-800/60',
    avatarBg: 'bg-svci-navy/10 dark:bg-blue-900/40 text-svci-navy dark:text-blue-300 border-svci-navy/20 dark:border-blue-700/50',
    confirmBtn: 'bg-svci-navy hover:bg-svci-navy-hover shadow-sm',
    focusRing: 'focus:border-svci-navy dark:focus:border-blue-400 focus:ring-2 focus:ring-svci-navy/20',
  },
  danger: {
    header: 'bg-rose-700 border-b border-rose-500/30',
    subtitle: 'text-rose-100/90',
    labelAccent: 'text-rose-700 dark:text-rose-300',
    targetBorder: 'border-rose-200/80 dark:border-rose-800/50',
    targetBg: 'bg-rose-50/60 dark:bg-rose-950/30',
    avatarBg: 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-700/50',
    confirmBtn: 'bg-rose-600 hover:bg-rose-700 shadow-sm',
    focusRing: 'focus:border-rose-500 dark:focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20',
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
  'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

export const modalInputClass =
  'w-full px-3.5 py-3 border border-slate-300 dark:border-slate-700 focus:border-svci-navy dark:focus:border-blue-400 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm font-medium outline-none transition-colors focus:ring-2 focus:ring-svci-navy/15';

export const ModalBackdrop = ({ onClose, children, className = '' }) => (
  <div
    className={`flex justify-center items-start overflow-y-auto p-4 animate-fade-in bg-slate-950/55 dark:bg-slate-950/75 ${className}`}
    style={{ position: 'fixed', inset: 0, zIndex: 9999 }}
    onClick={onClose}
  >
    {children}
  </div>
);

export const ModalTarget = ({ label, title, subtitle, initials, variant = 'primary' }) => {
  const v = VARIANTS[variant] || VARIANTS.primary;
  return (
    <div className={`rounded-xl border ${v.targetBorder} ${v.targetBg} p-4`}>
      <p className={`text-xs font-semibold ${v.labelAccent} mb-2`}>{label}</p>
      <div className="flex items-center gap-3">
        {initials && (
          <div className={`w-10 h-10 rounded-full ${v.avatarBg} flex items-center justify-center font-bold text-sm shrink-0 border`}>
            {initials}
          </div>
        )}
        <div className="min-w-0">
          {title && <p className="font-bold text-base text-slate-900 dark:text-white truncate">{title}</p>}
          {subtitle && <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">{subtitle}</p>}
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
        className="flex-1 py-2.5 text-sm text-slate-700 dark:text-slate-200 font-semibold border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
      >
        {cancelText}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={confirmDisabled || loading}
        className={`flex-1 py-2.5 text-sm text-white font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${v.confirmBtn}`}
      >
        {loading ? 'Please wait…' : confirmText}
      </button>
    </div>
  );
};

const NativeDialog = ({ isOpen, onClose, stopBackdropClose = false, size = 'md', ariaLabelledBy, children }) => {
  const { darkMode } = useContext(AppContext);
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleCancel = (e) => {
    e.preventDefault();
    onClose?.();
  };

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    if (isOpen) onClose?.();
  };

  const handlePointerDown = (e) => {
    if (stopBackdropClose) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (dialog) pressedOutsideRef.current = isOutside(e, dialog);
  };

  const handlePointerUp = (e) => {
    if (stopBackdropClose) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (dialog && pressedOutsideRef.current && isOutside(e, dialog)) {
      onClose?.();
    }
    pressedOutsideRef.current = false;
  };

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={ariaLabelledBy}
      closedby={stopBackdropClose ? 'closerequest' : 'any'}
      onCancel={handleCancel}
      onClose={handleClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className={`svci-dialog w-[calc(100vw-2rem)] ${SIZE_CLASS[size] || SIZE_CLASS.md} ${darkMode ? 'dark' : ''}`}
    >
      <div className="w-full max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-modal border border-slate-200/80 dark:border-slate-700/80">
        {children}
      </div>
    </dialog>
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
  const titleId = useId();
  if (!isOpen) return null;
  const v = VARIANTS[variant] || VARIANTS.primary;

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose || onCancel}
      stopBackdropClose={stopBackdropClose}
      size={size}
      ariaLabelledBy={titleId}
    >
      <div className={`${v.header} px-6 py-5 rounded-t-2xl`}>
        <div className="flex items-center gap-3.5">
          {Icon && (
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-svci-gold/40 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <h1 id={titleId} className="text-lg font-bold text-white tracking-tight">{title}</h1>
            {subtitle && <p className={`${v.subtitle} text-xs font-medium mt-0.5`}>{subtitle}</p>}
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
    </NativeDialog>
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
  const titleId = useId();
  if (!isOpen) return null;
  const variant = isDanger ? 'danger' : 'primary';
  const v = VARIANTS[variant];
  const DefaultIcon = isDanger ? AlertTriangleIcon : null;

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onCancel}
      size="md"
      ariaLabelledBy={titleId}
    >
      <div className={`${v.header} px-6 py-5 rounded-t-2xl`}>
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            {DefaultIcon ? (
              <DefaultIcon className="w-5 h-5 text-white" />
            ) : (
              <svg aria-hidden="true" className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
          </div>
          <div>
            <h1 id={titleId} className="text-lg font-bold text-white tracking-tight">{title}</h1>
            <p className={`${v.subtitle} text-xs font-medium mt-0.5`}>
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
    </NativeDialog>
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
