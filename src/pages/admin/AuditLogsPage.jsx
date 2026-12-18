import React, { useState, useEffect, useContext } from 'react';
import { supabase } from '../../supabaseClient';
import {
  FileTextIcon, SearchIcon, DownloadIcon, RefreshIcon, Trash2Icon,
  GlobeIcon, MonitorIcon, ClockIcon, UserIcon, ShieldIcon, SettingsIcon,
  EyeIcon, EyeOffIcon,
} from '../../icons';
import { AppContext } from '../../context/AppContext';
import { Card, ModalPortal } from '../../components/Navigation';
import { XLSX, applyBlackHeaderRow } from '../../utils/excelExport';
import bcrypt from 'bcryptjs';
import { formatPhTime } from '../../utils/dateTime';
import TimeAgo from '../../components/TimeAgo';
import { AuditLogsPageSkeleton } from '../../components/Skeleton';

const MetaChip = ({ icon: Icon, label, value, title }) => (
  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-xs font-bold text-slate-600 dark:text-slate-300" title={title || label}>
    <Icon className="w-3.5 h-3.5 shrink-0 opacity-70" />
    <span className="truncate max-w-[120px]">{value || '—'}</span>
  </span>
);

const AuditLogsPage = () => {
  const { currentUser, signatories, validators, showToast } = useContext(AppContext);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearKey, setClearKey] = useState('');
  const [clearing, setClearing] = useState(false);
  const [showClearKey, setShowClearKey] = useState(false);

  const isAdmin = currentUser?.roleType === 'Admin';
  const isPersonalLogView = currentUser?.roleType === 'Signatory' || currentUser?.roleType === 'Validator';

  const fetchLogs = async () => {
    setLoading(true);
    let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500);
    if (isPersonalLogView) {
      query = query.eq('user_id', currentUser?.id || '');
    }
    const { data, error } = await query;
    if (error) {
      showToast('Failed to load audit logs: ' + error.message, 'error');
    } else if (data) {
      setLogs(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500);
      if (isPersonalLogView) {
        query = query.eq('user_id', currentUser?.id || '');
      }
      const { data, error } = await query;
      if (!active) return;
      if (error) {
        showToast('Failed to load audit logs: ' + error.message, 'error');
      } else if (data) {
        setLogs(data);
      }
      setLoading(false);
    };
    load();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, isPersonalLogView]);

  const handleClearLogs = async () => {
    const account = currentUser?.roleType === 'Validator'
      ? validators.find(v => v.id === currentUser?.id)
      : signatories.find(s => s.id === currentUser?.id);
    if (!account) return showToast('Could not verify your account.', 'error');
    if (!account.secret_key || !bcrypt.compareSync(clearKey.trim(), account.secret_key)) {
      return showToast('Incorrect secret key. Logs were NOT cleared.', 'error');
    }

    const rollback = [...logs];
    setLogs([]);
    setClearing(true);
    setShowClearModal(false);
    setClearKey('');
    setShowClearKey(false);

    const { error } = await supabase.from('audit_logs').delete().eq('user_id', currentUser?.id || '');
    setClearing(false);

    if (error) {
      setLogs(rollback);
      showToast('Failed to clear logs: ' + error.message, 'error');
    } else {
      showToast('Your audit logs have been cleared.');
    }
  };

  const filtered = logs.filter(l =>
    l.action?.toLowerCase().includes(search.toLowerCase()) ||
    l.user_name?.toLowerCase().includes(search.toLowerCase()) ||
    l.details?.toLowerCase().includes(search.toLowerCase()) ||
    l.ip_address?.toLowerCase().includes(search.toLowerCase())
  );

  const actionStyle = (action = '') => {
    const a = action.toLowerCase();
    if (a.includes('added') || a.includes('created')) {
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/50';
    }
    if (a.includes('deleted') || a.includes('removed') || a.includes('revoked')) {
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800/50';
    }
    if (a.includes('edited') || a.includes('updated')) {
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/50';
    }
    return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800/50';
  };

  const exportToExcel = () => {
    try {
      const headerRow = ['Date & Time (PH)', 'User Name', 'Role', 'Action', 'Details', 'IP Address', 'Device', 'Browser', 'OS'];
      const rows = filtered.map(log => [
        formatPhTime(log.created_at) || '—',
        log.user_name || '—',
        log.user_role || '—',
        log.action || '—',
        log.details || '—',
        log.ip_address || '—',
        log.device || '—',
        log.browser || '—',
        log.os || '—',
      ]);

      const worksheet = XLSX.utils.aoa_to_sheet([headerRow, ...rows]);
      applyBlackHeaderRow(worksheet, headerRow.length);
      worksheet['!cols'] = [
        { wch: 22 }, { wch: 25 }, { wch: 20 }, { wch: 25 }, { wch: 45 },
        { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Audit Logs');

      const prefix = isAdmin ? 'System' : (currentUser?.name || 'User').replace(/[^a-z0-9]/gi, '_');
      XLSX.writeFile(workbook, `${prefix}_AuditLogs_${new Date().toISOString().split('T')[0]}.xlsx`);
      showToast('Audit logs exported successfully!', 'success');
    } catch (err) {
      console.error(err);
      showToast('Export failed: ' + err.message, 'error');
    }
  };

  const btnBase = 'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors duration-150';

  if (loading) {
    return <AuditLogsPageSkeleton showClearButton={isPersonalLogView} rows={7} />;
  }

  return (
    <div className="w-full space-y-6 pb-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#092B9C]/10 dark:bg-blue-600/20 flex items-center justify-center shrink-0">
            <FileTextIcon className="w-5 h-5 text-[#092B9C] dark:text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">Audit Trail</h1>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-1">
              {isAdmin ? 'Complete system activity log for all users' : 'Your personal activity history'}
            </p>
          </div>
        </div>
        <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest lg:text-right">
          {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
        </p>
      </div>

      {/* Toolbar */}
      <Card className="!p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by action, user, details, or IP..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]/20 focus:border-[#092B9C] dark:focus:border-blue-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportToExcel} className={`${btnBase} bg-emerald-600 hover:bg-emerald-700 text-white`}>
              <DownloadIcon className="w-4 h-4" />
              Export Excel
            </button>
            <button type="button" onClick={fetchLogs} className={`${btnBase} bg-[#092B9C] hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white`}>
              <RefreshIcon className="w-4 h-4" />
              Refresh
            </button>
            {isPersonalLogView && (
              <button
                type="button"
                onClick={() => { setShowClearModal(true); setClearKey(''); setShowClearKey(false); }}
                className={`${btnBase} bg-rose-600 hover:bg-rose-700 text-white`}
              >
                <Trash2Icon className="w-4 h-4" />
                Clear My Logs
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Log list */}
      {filtered.length === 0 ? (
        <Card className="!p-12">
          <div className="text-center max-w-sm mx-auto">
            <FileTextIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <p className="font-black text-slate-700 dark:text-slate-300">No logs found</p>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-1">
              Actions you perform in the portal will appear here automatically.
            </p>
          </div>
        </Card>
      ) : (
        <Card className="!p-0 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map(log => (
            <div key={log.id} className="p-4 md:p-5 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors duration-150">
              <div className="flex flex-col xl:flex-row xl:items-start gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className={`shrink-0 text-[10px] font-black uppercase tracking-wide px-2.5 py-1 rounded-md border ${actionStyle(log.action)}`}>
                    {log.action}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm text-slate-900 dark:text-white leading-snug break-words">
                      {log.details || '—'}
                    </p>
                    <p className="flex items-center gap-1.5 mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <UserIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-bold text-slate-700 dark:text-slate-300">{log.user_name || 'Unknown'}</span>
                      {isAdmin && log.user_role && (
                        <span className="text-slate-400 font-bold">· {log.user_role}</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 xl:justify-end shrink-0">
                  <MetaChip icon={GlobeIcon} label="IP Address" value={log.ip_address} />
                  <MetaChip icon={MonitorIcon} label="Device" value={log.device} />
                  <MetaChip icon={FileTextIcon} label="Browser" value={log.browser} />
                  <MetaChip icon={SettingsIcon} label="OS" value={log.os} />
                  <MetaChip
                    icon={ClockIcon}
                    label="Time"
                    title={formatPhTime(log.created_at)}
                    value={<TimeAgo timestamp={log.created_at} />}
                  />
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Clear logs modal */}
      {showClearModal && (
        <ModalPortal>
          <div
            className="flex items-center justify-center p-4 bg-black/40 dark:bg-black/60"
            style={{ position: 'fixed', inset: 0, zIndex: 9999 }}
            onClick={() => { setShowClearModal(false); setShowClearKey(false); }}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-6"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center">
                  <ShieldIcon className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">Clear audit logs</h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">This action is permanent</p>
                </div>
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-4">
                Enter your <span className="font-bold text-slate-800 dark:text-white">secret key</span> to delete all your audit log entries.
              </p>
              <div className="relative mb-4">
                <input
                  type={showClearKey ? "text" : "password"}
                  placeholder="Your secret key..."
                  value={clearKey}
                  onChange={e => setClearKey(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleClearLogs()}
                  className="w-full p-3 pr-12 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 font-mono text-sm"
                  autoFocus
                />
                <button 
                  type="button" 
                  onMouseDown={() => setShowClearKey(true)}
                  onMouseUp={() => setShowClearKey(false)}
                  onMouseLeave={() => setShowClearKey(false)}
                  onTouchStart={(e) => { e.preventDefault(); setShowClearKey(true); }}
                  onTouchEnd={() => setShowClearKey(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="absolute right-4 top-3.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 select-none cursor-pointer"
                >
                  {showClearKey ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setShowClearModal(false); setShowClearKey(false); }}
                  className="flex-1 py-2.5 text-sm font-bold text-slate-700 dark:text-white border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearLogs}
                  disabled={clearing || !clearKey.trim()}
                  className="flex-1 py-2.5 text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors duration-150 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <Trash2Icon className="w-4 h-4" />
                  {clearing ? 'Clearing…' : 'Clear all'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default AuditLogsPage;
