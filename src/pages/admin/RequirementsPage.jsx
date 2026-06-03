import React, { useState, useContext } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../supabaseClient';
import { AppContext } from '../../context/AppContext';
import { Card } from '../../components/Navigation';
import { Modal, ModalPortal } from '../../components/Navigation';
import { EyeIcon, EyeOffIcon } from '../../icons';

const RequirementsPage = () => {
  const { currentUser, requirements, setRequirements, showToast, showConfirm, logAction, offices, triggerGlobalSync, userPassword, setUserPassword } = useContext(AppContext);
  const isAdmin = currentUser?.roleType !== 'Signatory' && currentUser?.roleType !== 'Student';

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ title: '', description: '', mandatory: true, office: '' });
  const [selectedOfficeFilter, setSelectedOfficeFilter] = useState('All');

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [showDeletePassword, setShowDeletePassword] = useState(false);

  React.useEffect(() => {
    triggerGlobalSync();
  }, []);

  const isDeptScoped = !isAdmin && ['Dept. Dean', 'Dept. Treasurer', 'Dept. Governor', 'Dept. Adviser'].includes(currentUser?.role);

  const officeReqs = requirements.filter(r => {
    if (isAdmin) return selectedOfficeFilter === 'All' ? true : r.office === selectedOfficeFilter;
    // Signatory: must match their office
    if (r.office !== currentUser?.office) return false;
    // Dept-scoped: only show requirements with no dept_code OR matching their dept
    if (isDeptScoped) return !r.dept_code || r.dept_code === currentUser?.dept_code;
    return true;
  });

  const handleOpenModal = (req = null) => {
    setPwError('');
    setFormPassword('');
    setShowFormPassword(false);
    if (req) {
      setEditingId(req.id);
      setFormData({ title: req.title, description: req.description, mandatory: req.mandatory, office: req.office || '' });
    } else {
      setEditingId(null);
      setFormData({ title: '', description: '', mandatory: true, office: '' });
    }
    setShowModal(true);
  };

  const handleConfirmPassword = () => {
    if (!pwInput.trim()) {
      setPwError("Password is required.");
      return;
    }
    setPwError('');
    if (pendingAction?.type === 'delete') {
      handleDelete(pendingAction.id, pwInput);
    }
  };

  const handleSave = async (overridePassword = null) => {
    // overridePassword is only passed when called from an external verification, otherwise we read formPassword
    const cleanPassword = (typeof overridePassword === 'string') ? overridePassword : null;
    const password = cleanPassword || formPassword;

    if (!password?.trim()) {
      setPwError("Account password is required.");
      return;
    }

    if (isAdmin && !formData.office?.trim()) return showToast("Office is required for Admin assignment.", "error");
    if (!formData.description?.trim()) return showToast("Description is required.", "error");
    const autoTitle = formData.description.trim().substring(0, 60) || 'Requirement';
    
    let assignedOffice = isAdmin ? formData.office : currentUser?.office;

    // Normalize legacy office names in case the user hasn't logged out since the DB migration
    const legacyMap = {
      "Dean's Office": "Department Dean",
      "Dept. Treasurer": "Department Treasurer",
      "Dept. Governor": "Department Governor",
      "Dept. Adviser": "Department Adviser"
    };
    if (legacyMap[assignedOffice]) assignedOffice = legacyMap[assignedOffice];

    if (editingId) {
      // Non-admins can only edit requirements they posted
      const existingReq = requirements.find(r => r.id === editingId);
      if (!isAdmin && existingReq?.author !== currentUser?.email) {
        return showToast("You can only edit requirements you posted.", "error");
      }

      const { data, error } = await supabase.rpc('update_requirement_secure', {
        p_author_email: currentUser?.email,
        p_password: password,
        p_requirement_id: editingId,
        p_office: isAdmin ? formData.office : existingReq?.office,
        p_description: formData.description,
        p_mandatory: formData.mandatory,
        p_is_admin: isAdmin
      });

      if (error) return showToast("DB Error: " + error.message, "error");
      if (!data?.success) {
        if (data?.message?.includes("Invalid password") || data?.message?.includes("password")) {
          setPwError("Incorrect password. Please try again.");
        } else {
          showToast(data?.message || "Failed to update requirement", "error");
        }
        return;
      }

      setRequirements(prev => prev.map(r => r.id === editingId ? { ...r, title: autoTitle, description: formData.description, mandatory: formData.mandatory, office: isAdmin ? formData.office : existingReq?.office } : r));
      triggerGlobalSync();
      showToast("Requirement updated globally!");
      logAction(currentUser, 'Edited Requirement', `Updated: "${formData.title}" in ${assignedOffice} office`);
    } else {
      // Call secure RPC function for posting requirement (dual-path: immediate response + Realtime broadcast)
      const { data, error } = await supabase.rpc('post_new_requirement_secure', {
        p_author_email: currentUser?.email,
        p_password: password,
        p_office: assignedOffice,
        p_description: formData.description,
        p_mandatory: formData.mandatory,
        p_dept_code: currentUser?.dept_code || null,
        p_is_admin: isAdmin
      });

      if (error) return showToast("DB Error: " + error.message, "error");
      if (!data?.success) {
        if (data?.message?.includes("Invalid password") || data?.message?.includes("password")) {
          setPwError("Incorrect password. Please try again.");
        } else {
          showToast(data?.message || "Failed to post requirement", "error");
        }
        return;
      }

      const newRequirement = {
        id: data.id,
        author: data.author,
        office: data.office,
        title: data.title,
        description: data.description,
        mandatory: data.mandatory,
        dept_code: data.dept_code,
        created_at: data.created_at
      };

      setRequirements(prev => prev.find(r => r.id === newRequirement.id) ? prev : [...prev, newRequirement]);
      showToast("New requirement globally published!");
      logAction(currentUser, 'Added Requirement', `Published: "${newRequirement.title}" for ${assignedOffice} office`);
      
      // Trigger global sync after 1 second as fallback if Realtime misses it
      setTimeout(() => {
        console.log('⏱️ Triggering fallback sync (1s after post)...');
        triggerGlobalSync();
      }, 1000);
    }
    setShowModal(false);
    setPwModalOpen(false);
    setPwInput('');
    setFormPassword('');
    setPwError('');
    setPendingAction(null);
    setShowFormPassword(false);
    setShowDeletePassword(false);
  };

  const handleDelete = async (id, overridePassword = null) => {
    const password = (typeof overridePassword === 'string') ? overridePassword : null;
    if (!password) {
      setPendingAction({ type: 'delete', id });
      setShowDeletePassword(false);
      setPwModalOpen(true);
      return;
    }

    const req = requirements.find(r => r.id === id);
    // Non-admins can only delete their own requirements
    if (!isAdmin && req?.author !== currentUser?.email) {
      return showToast("You can only delete requirements you posted.", "error");
    }

    if (overridePassword || await showConfirm("Are you sure you want to completely destroy this requirement globally?")) {
      const { data, error } = await supabase.rpc('delete_requirement_secure', {
        p_author_email: currentUser?.email,
        p_password: password,
        p_requirement_id: id,
        p_is_admin: isAdmin
      });

      if (error) return showToast("Failed: " + error.message, "error");
      if (!data?.success) {
        if (data?.message?.includes("Invalid password") || data?.message?.includes("password")) {
          setPwError("Incorrect password. Please try again.");
          setPendingAction({ type: 'delete', id });
          setPwModalOpen(true);
        } else {
          showToast(data?.message || "Failed to delete requirement", "error");
        }
        return;
      }

      setRequirements(prev => prev.filter(r => r.id !== id));
      triggerGlobalSync();
      showToast("Requirement removed from master database.", "error");
      logAction(currentUser, 'Deleted Requirement', `Removed a requirement from the system`);
      setPwModalOpen(false);
      setPwInput('');
      setPwError('');
      setPendingAction(null);
      setShowDeletePassword(false);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 p-4 border border-[#092B9C]/20 bg-[#092B9C]/5 dark:bg-blue-900/10 rounded-xl">
        <div>
          <h2 className="text-3xl font-black text-slate-800 dark:text-white uppercase tracking-tight">
            {isAdmin ? (selectedOfficeFilter === 'All' ? 'Global Requirements' : `${selectedOfficeFilter} Requirements`) : `${currentUser?.office} Requirements`}
          </h2>
          <p className="text-slate-500 dark:text-slate-400 font-bold mt-1">Design clearance tasks that automatically block student records from clearing.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
              {/* Admin sees all distinct offices from requirements, not just the global list */}
            {isAdmin && (
            <select value={selectedOfficeFilter} onChange={(e) => setSelectedOfficeFilter(e.target.value)} className="p-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold text-slate-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] shadow-sm cursor-pointer">
              <option value="All">All Offices</option>
              {[...new Set(requirements.map(r => r.office).filter(Boolean))].sort().map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          )}
          <button onClick={() => handleOpenModal()} className="bg-[#092B9C] text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-800 transition shadow-lg whitespace-nowrap">+ Add Requirement</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {officeReqs.map(r => (
          <Card key={r.id} className="border-l-4 border-[#092B9C] flex flex-col justify-between shadow-md">
            <div>
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-black text-xl text-slate-800 dark:text-white">
                  {isAdmin && <span className="text-[#092B9C] dark:text-blue-500 text-xs block mb-1 uppercase tracking-widest">{r.office} {r.author && `• Posted by ${r.author}`}</span>}
                  {r.title}
                </h3>
                {r.mandatory && <span className="bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 text-xs font-black uppercase px-3 py-1 rounded shadow-sm">Mandatory</span>}
              </div>
              <p className="text-slate-600 dark:text-slate-400 mb-6 font-medium leading-relaxed">{r.description}</p>
            </div>
            <div className="flex gap-4 pt-4 border-t dark:border-slate-700/50">
              <button onClick={() => handleOpenModal(r)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-bold hover:bg-slate-200 transition border dark:border-slate-700">Edit Info</button>
              <button onClick={() => handleDelete(r.id)} className="px-4 py-2 bg-rose-50 dark:bg-rose-900/20 text-rose-600 rounded-lg font-bold hover:bg-rose-100 transition border border-rose-200 dark:border-rose-900/50">Delete Task</button>
            </div>
          </Card>
        ))}
        {officeReqs.length === 0 && (
          <div className="md:col-span-2 p-12 text-center text-slate-500 italic bg-white dark:bg-slate-900 shadow-sm rounded-2xl border border-dashed dark:border-slate-700 font-bold">
            No specific requirements setup yet. Students naturally only need standard clearance right now.
          </div>
        )}
      </div>

      {showModal && (
        <ModalPortal>
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.30)', transition: 'opacity 0.2s ease', overflowY: 'auto' }} className="flex items-start sm:items-center justify-center p-4 py-6 animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-[0_30px_60px_rgba(0,0,0,0.12)] border border-slate-200/50 dark:border-slate-800/50 transform transition-opacity duration-200 ease-in-out">
            <h2 className="text-2xl font-black mb-2 text-slate-800 dark:text-white">{editingId ? 'Edit Configuration' : 'Define New Requirement'}</h2>
            <p className="text-slate-500 dark:text-slate-400 mb-6 text-sm">Dictate explicit instructions for students completing their clearance under {currentUser?.office}.</p>
            
            <div className="space-y-5 mb-8">
              {isAdmin && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Assign to Office <span className="text-rose-500">*</span></label>
                  <select value={formData.office} onChange={e=>setFormData({...formData, office: e.target.value})} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]">
                    <option value="" disabled>Select Office</option>
                    {offices.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Elaborate Description</label>
                <textarea placeholder="Detailed instructions for the student..." value={formData.description} onChange={e=>setFormData({...formData, description: e.target.value})} className="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C] min-h-[120px]"></textarea>
              </div>
              <label className="flex items-center gap-3 cursor-pointer p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-xl transition shadow-sm">
                <input type="checkbox" checked={formData.mandatory} onChange={e=>setFormData({...formData, mandatory: e.target.checked})} className="w-5 h-5 rounded border-slate-300 text-[#092B9C] focus:ring-[#092B9C] bg-white cursor-pointer" />
                <span className="font-bold text-slate-700 dark:text-slate-300 cursor-pointer">Strict Mandatory Blocker</span>
              </label>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Account Password <span className="text-rose-500">*</span></label>
                <div className="relative">
                  <input 
                    type={showFormPassword ? "text" : "password"}
                    placeholder="Enter your password to authorize"
                    value={formPassword}
                    onChange={e => {
                      setFormPassword(e.target.value);
                      if (pwError) setPwError('');
                    }}
                    onKeyDown={e => e.key === 'Enter' && handleSave()}
                    className="w-full p-3 pr-12 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]"
                  />
                  <button 
                    type="button" 
                    onMouseDown={() => setShowFormPassword(true)}
                    onMouseUp={() => setShowFormPassword(false)}
                    onMouseLeave={() => setShowFormPassword(false)}
                    onTouchStart={(e) => { e.preventDefault(); setShowFormPassword(true); }}
                    onTouchEnd={() => setShowFormPassword(false)}
                    onContextMenu={(e) => e.preventDefault()}
                    className="absolute right-4 top-3.5 text-slate-500 hover:text-[#092B9C] dark:text-slate-400 dark:hover:text-blue-400 select-none cursor-pointer"
                  >
                    {showFormPassword ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                  </button>
                </div>
                {pwError && <p className="text-rose-500 text-xs font-bold mt-1.5">{pwError}</p>}
              </div>
            </div>

            <div className="flex gap-4 mt-2">
              <button onClick={() => setShowModal(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition">Cancel Setup</button>
              <button onClick={() => handleSave()} className="flex-1 py-3 bg-[#092B9C] text-white font-bold rounded-2xl shadow-md hover:bg-blue-800 transition">Save Condition</button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {pwModalOpen && (
        <ModalPortal>
          <div style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.30)', transition: 'opacity 0.2s ease' }} className="flex items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-[0_30px_60px_rgba(0,0,0,0.12)] border border-slate-200/50 dark:border-slate-800/50">
              <h2 className="text-2xl font-black mb-2 text-slate-800 dark:text-white">Verify Your Password</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6 text-sm">To perform this action, please re-enter your account password for security validation.</p>
              
              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Password</label>
                  <div className="relative">
                    <input 
                      type={showDeletePassword ? "text" : "password"} 
                      value={pwInput} 
                      onChange={e => setPwInput(e.target.value)} 
                      onKeyDown={e => e.key === 'Enter' && handleConfirmPassword()}
                      className="w-full p-3 pr-12 border border-slate-300 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#092B9C]" 
                      placeholder="Enter your account password"
                      autoFocus
                    />
                    <button 
                      type="button" 
                      onMouseDown={() => setShowDeletePassword(true)}
                      onMouseUp={() => setShowDeletePassword(false)}
                      onMouseLeave={() => setShowDeletePassword(false)}
                      onTouchStart={(e) => { e.preventDefault(); setShowDeletePassword(true); }}
                      onTouchEnd={() => setShowDeletePassword(false)}
                      onContextMenu={(e) => e.preventDefault()}
                      className="absolute right-4 top-3.5 text-slate-500 hover:text-[#092B9C] dark:text-slate-400 dark:hover:text-blue-400 select-none cursor-pointer"
                    >
                      {showDeletePassword ? <EyeOffIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                    </button>
                  </div>
                  {pwError && <p className="text-rose-500 text-xs font-bold mt-1.5">{pwError}</p>}
                </div>
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={() => {
                    setPwModalOpen(false);
                    setPwInput('');
                    setPwError('');
                    setPendingAction(null);
                  }} 
                  className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleConfirmPassword} 
                  className="flex-1 py-3 bg-[#092B9C] text-white font-bold rounded-2xl shadow-md hover:bg-blue-800 transition"
                >
                  Verify
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default RequirementsPage;
