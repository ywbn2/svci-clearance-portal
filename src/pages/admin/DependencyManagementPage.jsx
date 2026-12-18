import React, { useState, useContext, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { AppContext } from '../../context/AppContext';
import { Card, ModalPortal } from '../../components/Navigation';
import { SettingsIcon, PlusIcon, Trash2Icon, SaveIcon, AlertTriangleIcon, CheckCircleIcon, LockIcon, XIcon } from '../../icons';
import { validateDependencies, suggestSigningOrder } from '../../utils/dependencyHelpers';

const DependencyManagementPage = () => {
  const { offices, officeDependencies, setOfficeDependencies, currentUser, showToast, showConfirm, logAction } = useContext(AppContext);
  
  const [editingOffice, setEditingOffice] = useState(null);
  const [selectedDependencies, setSelectedDependencies] = useState([]);
  const [showAddDependency, setShowAddDependency] = useState(false);
  const [depToAdd, setDepToAdd] = useState('');
  const [bulkSelection, setBulkSelection] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [showEditorModal, setShowEditorModal] = useState(false);

  const suggestedOrder = useMemo(() => {
    return suggestSigningOrder(offices, officeDependencies);
  }, [offices, officeDependencies]);

  // Super Admin check
  if (currentUser?.role !== 'Super Admin') {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="bg-red-100 dark:bg-red-900/30 border-l-4 border-red-500 text-red-800 dark:text-red-300 p-5 rounded-r-2xl">
          <div className="flex items-center gap-3">
            <AlertTriangleIcon className="w-6 h-6" />
            <span className="font-bold">Access Denied</span>
          </div>
          <p className="mt-2">Only Super Admins can manage office dependencies.</p>
        </div>
      </div>
    );
  }

  const handleSelectOffice = (office) => {
    setEditingOffice(office);
    setSelectedDependencies(officeDependencies?.[office] || []);
    setShowAddDependency(false);
    setBulkSelection([]);
    setShowEditorModal(true);
  };

  const handleAddDependency = () => {
    if (!depToAdd || selectedDependencies.includes(depToAdd)) {
      showToast('Invalid or duplicate dependency', 'error');
      return;
    }
    if (depToAdd === editingOffice) {
      showToast('An office cannot depend on itself', 'error');
      return;
    }
    setSelectedDependencies([...selectedDependencies, depToAdd]);
    setDepToAdd('');
    setShowAddDependency(false);
  };

  const handleRemoveDependency = async (dep) => {
    if (await showConfirm(`Remove "${dep}" as a dependency?`)) {
      setSelectedDependencies(selectedDependencies.filter(d => d !== dep));
    }
  };

  const handleSaveDependencies = async () => {
    if (!editingOffice) return;

    setIsSaving(true);
    try {
      const updated = { ...officeDependencies };
      
      if (selectedDependencies.length === 0) {
        delete updated[editingOffice];
      } else {
        updated[editingOffice] = selectedDependencies;
      }

      // Validate before saving
      const validation = validateDependencies(updated, offices);
      if (!validation.isValid) {
        showToast(`Validation Error: ${validation.errors[0]}`, 'error');
        setIsSaving(false);
        return;
      }

      // Update database
      const { error } = await supabase
        .from('app_settings')
        .update({ office_dependencies: updated })
        .eq('id', 1);

      if (error) {
        showToast(`Failed to save: ${error.message}`, 'error');
        setIsSaving(false);
        return;
      }

      setOfficeDependencies(updated);
      await logAction(currentUser, 'DEPENDENCY_UPDATED', `Updated dependencies for ${editingOffice}`);
      showToast('Dependencies saved successfully!', 'success');
      setEditingOffice(null);
      setSelectedDependencies([]);
      setShowEditorModal(false);
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetAll = async () => {
    if (await showConfirm('Reset ALL dependencies? This will remove all dependency rules.', 'Reset All Dependencies', true)) {
      setIsSaving(true);
      try {
        const { error } = await supabase
          .from('app_settings')
          .update({ office_dependencies: {} })
          .eq('id', 1);

        if (error) {
          showToast(`Failed: ${error.message}`, 'error');
          setIsSaving(false);
          return;
        }

        setOfficeDependencies({});
        await logAction(currentUser, 'DEPENDENCIES_RESET', 'Reset all office dependencies');
        showToast('All dependencies reset.', 'success');
        setEditingOffice(null);
      } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
      } finally {
        setIsSaving(false);
      }
    }
  };

  const getDownstreamDeps = (office) => {
    return Object.keys(officeDependencies || {}).filter(o =>
      (officeDependencies[o] || []).includes(office)
    );
  };

  const availableOffices = offices.filter(o => o !== editingOffice && !selectedDependencies.includes(o));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-black text-slate-800 dark:text-white">Clearance Dependencies</h2>
        <p className="text-slate-500 dark:text-slate-400">Define the office signing sequence and control workflow rules</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 border-b dark:border-slate-700">
        {[
          { id: 'overview', label: '📋 Overview', icon: '📋' },
          { id: 'signing-order', label: '📊 Signing Order', icon: '📊' },
          { id: 'manage', label: '⚙️ Manage Dependencies', icon: '⚙️' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-3 font-bold transition border-b-2 ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-900/30">
              <div className="text-center">
                <div className="text-3xl font-black text-blue-600 dark:text-blue-400">{offices.length}</div>
                <p className="text-sm font-bold text-slate-600 dark:text-slate-400 mt-1">Total Offices</p>
              </div>
            </Card>
            <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-900/30">
              <div className="text-center">
                <div className="text-3xl font-black text-purple-600 dark:text-purple-400">
                  {Object.keys(officeDependencies || {}).length}
                </div>
                <p className="text-sm font-bold text-slate-600 dark:text-slate-400 mt-1">With Rules</p>
              </div>
            </Card>
            <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-900/30">
              <div className="text-center">
                <div className="text-3xl font-black text-green-600 dark:text-green-400">
                  {offices.filter(o => !officeDependencies?.[o]).length}
                </div>
                <p className="text-sm font-bold text-slate-600 dark:text-slate-400 mt-1">Unrestricted</p>
              </div>
            </Card>
          </div>

          {/* Active Dependencies Summary */}
          {Object.keys(officeDependencies || {}).length > 0 ? (
            <Card>
              <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white flex items-center gap-2">
                <LockIcon className="w-5 h-5 text-blue-600" />
                Active Dependency Rules
              </h3>
              <div className="space-y-3">
                {Object.entries(officeDependencies).map(([office, deps]) => (
                  <div key={office} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/40 rounded-lg border dark:border-slate-700">
                    <div className="flex-1">
                      <p className="font-bold text-slate-800 dark:text-white">{office}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                        Requires: <span className="font-bold text-blue-600 dark:text-blue-400">{deps.join(', ')}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => handleSelectOffice(office)}
                      className="px-3 py-1 text-sm bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50 transition font-bold"
                    >
                      Edit
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card className="text-center py-12 border-2 border-dashed">
              <CheckCircleIcon className="w-12 h-12 text-green-500 mx-auto mb-3" />
              <p className="text-slate-600 dark:text-slate-400 font-medium">No dependency rules configured</p>
              <p className="text-sm text-slate-500 dark:text-slate-500 mt-1">All offices can be signed in any order</p>
            </Card>
          )}
        </div>
      )}

      {/* SIGNING ORDER TAB */}
      {activeTab === 'signing-order' && (
        <div className="space-y-6">
          {suggestedOrder.length > 0 ? (
            <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border-l-4 border-blue-500">
              <h3 className="font-bold text-lg mb-6 text-slate-800 dark:text-white">Recommended Signing Sequence</h3>
              
              {/* Vertical Timeline */}
              <div className="space-y-3">
                {suggestedOrder.map((office, idx) => (
                  <div key={office} className="flex items-center gap-4">
                    {/* Step Number */}
                    <div className="flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                        {idx + 1}
                      </div>
                      {idx < suggestedOrder.length - 1 && (
                        <div className="w-0.5 h-6 bg-blue-300 dark:bg-blue-700 mt-1"></div>
                      )}
                    </div>
                    
                    {/* Office Card */}
                    <div className="flex-1 p-3 bg-white dark:bg-slate-800 rounded-lg border dark:border-slate-700 hover:shadow-md transition">
                      <p className="font-bold text-slate-800 dark:text-white">{office}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Step {idx + 1} of {suggestedOrder.length}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Help Text */}
              <div className="mt-6 p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg border border-blue-300 dark:border-blue-700">
                <p className="text-sm text-blue-800 dark:text-blue-300">
                  ℹ️ This sequence is automatically calculated based on your dependency rules to ensure proper workflow.
                </p>
              </div>
            </Card>
          ) : (
            <Card className="text-center py-12 border-2 border-dashed">
              <AlertTriangleIcon className="w-12 h-12 text-amber-500 mx-auto mb-3" />
              <p className="text-slate-600 dark:text-slate-400 font-medium">No signing order rules defined</p>
              <p className="text-sm text-slate-500 dark:text-slate-500 mt-1">Add dependencies to establish a signing sequence</p>
              <button
                onClick={() => setActiveTab('manage')}
                className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition inline-block"
              >
                Go to Dependencies
              </button>
            </Card>
          )}
        </div>
      )}

      {/* MANAGE TAB */}
      {activeTab === 'manage' && (
        <div className="space-y-6">
          {/* Office List */}
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-800 dark:text-white flex items-center gap-2">
                <SettingsIcon className="w-5 h-5" />
                Manage Office Rules
              </h3>
              {Object.keys(officeDependencies || {}).length > 0 && (
                <button
                  onClick={handleResetAll}
                  className="px-3 py-1 text-sm bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded hover:bg-red-200 dark:hover:bg-red-900/50 transition font-bold"
                >
                  Reset All
                </button>
              )}
            </div>

            {/* Difficulty Legend */}
            <div className="flex flex-wrap items-center gap-3 mb-4 p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border dark:border-slate-700">
              <span className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mr-1">Difficulty:</span>
              {[
                { label: 'Critical (10+)',   dot: 'bg-purple-600',  text: 'text-purple-700 dark:text-purple-400' },
                { label: 'Hard (5–9)',       dot: 'bg-rose-500',    text: 'text-rose-700 dark:text-rose-400' },
                { label: 'Challenging (3–4)',dot: 'bg-orange-500',  text: 'text-orange-700 dark:text-orange-400' },
                { label: 'Medium (2)',       dot: 'bg-amber-500',   text: 'text-amber-700 dark:text-amber-400' },
                { label: 'Easy (1)',         dot: 'bg-yellow-500',  text: 'text-yellow-700 dark:text-yellow-500' },
                { label: 'Free (0)',         dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
              ].map(l => (
                <span key={l.label} className={`flex items-center gap-1.5 text-xs font-bold ${l.text}`}>
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${l.dot}`} />
                  {l.label}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[...offices]
                .sort((a, b) => {
                  const aC = (officeDependencies?.[a] || []).length;
                  const bC = (officeDependencies?.[b] || []).length;
                  if (bC !== aC) return bC - aC; // hardest first
                  return a.localeCompare(b);      // alphabetical tie-break
                })
                .map(office => {
                  const deps = officeDependencies?.[office] || [];
                  const depCount = deps.length;

                  // Difficulty tier — 6 levels
                  const tier = depCount >= 10 ? 'critical'
                    : depCount >= 5 ? 'hard'
                    : depCount >= 3 ? 'challenging'
                    : depCount === 2 ? 'medium'
                    : depCount === 1 ? 'easy'
                    : 'free';

                  const cardStyle = {
                    critical:    'border-purple-500  dark:border-purple-700  bg-purple-50  dark:bg-purple-950/20  hover:border-purple-600  hover:shadow-purple-100  dark:hover:shadow-none',
                    hard:        'border-rose-400    dark:border-rose-700    bg-rose-50    dark:bg-rose-950/20    hover:border-rose-500    hover:shadow-rose-100    dark:hover:shadow-none',
                    challenging: 'border-orange-400  dark:border-orange-700  bg-orange-50  dark:bg-orange-950/20  hover:border-orange-500  hover:shadow-orange-100  dark:hover:shadow-none',
                    medium:      'border-amber-400   dark:border-amber-700   bg-amber-50   dark:bg-amber-950/20   hover:border-amber-500   hover:shadow-amber-100   dark:hover:shadow-none',
                    easy:        'border-yellow-400  dark:border-yellow-700  bg-yellow-50  dark:bg-yellow-950/20  hover:border-yellow-500  hover:shadow-yellow-100  dark:hover:shadow-none',
                    free:        'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/10 hover:border-emerald-500 hover:shadow-emerald-100 dark:hover:shadow-none',
                  }[tier];

                  const badgeStyle = {
                    critical:    'bg-purple-100  text-purple-700  dark:bg-purple-900/40  dark:text-purple-300',
                    hard:        'bg-rose-100    text-rose-700    dark:bg-rose-900/40    dark:text-rose-300',
                    challenging: 'bg-orange-100  text-orange-700  dark:bg-orange-900/40  dark:text-orange-300',
                    medium:      'bg-amber-100   text-amber-700   dark:bg-amber-900/40   dark:text-amber-300',
                    easy:        'bg-yellow-100  text-yellow-700  dark:bg-yellow-900/40  dark:text-yellow-300',
                    free:        'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
                  }[tier];

                  const badgeLabel = {
                    critical: '🟣 Critical', hard: '🔴 Hard', challenging: '🟠 Challenging',
                    medium: '🟡 Medium', easy: '🫨 Easy', free: '🟢 Free'
                  }[tier];

                  return (
                    <button
                      key={office}
                      onClick={() => handleSelectOffice(office)}
                      className={`p-4 text-left rounded-xl border-2 transition hover:shadow-md ${cardStyle}`}
                    >
                      <div className="flex items-start justify-between mb-2 gap-2">
                        <p className="font-bold text-slate-800 dark:text-white text-sm leading-snug">{office}</p>
                        <span className={`shrink-0 px-2 py-0.5 text-[10px] font-black rounded-full uppercase tracking-wide ${badgeStyle}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      {depCount > 0 ? (
                        <>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                            <span className="font-black">{depCount}</span> prerequisite{depCount > 1 ? 's' : ''}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            Requires: <span className="font-bold">{deps.join(', ')}</span>
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 italic">No restrictions — sign anytime</p>
                      )}
                    </button>
                  );
                })}
            </div>
          </Card>
        </div>
      )}

      {/* Editor Modal */}
      {showEditorModal && editingOffice && (
        <ModalPortal>
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowEditorModal(false);
            }}
            className="animate-fade-in"
          >
            {/* Modal Content */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/50 dark:border-slate-800/50 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              {/* Header Section */}
              <div className="p-8 border-b dark:border-slate-700">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                      Dependencies for <span className="text-blue-600">{editingOffice}</span>
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">Define which offices must sign before this one</p>
                  </div>
                  <button
                    onClick={() => setShowEditorModal(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition flex-shrink-0"
                  >
                    <XIcon className="w-6 h-6" />
                  </button>
                </div>
              </div>

              {/* Content Section */}
              <div className="p-8 space-y-8">
                {/* Current Dependencies */}
                <div>
                  <h3 className="font-bold text-sm mb-4 text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <LockIcon className="w-4 h-4 text-blue-600" />
                    Required Offices
                  </h3>
                  {selectedDependencies.length === 0 ? (
                    <p className="text-slate-500 italic p-4 bg-slate-50 dark:bg-slate-900/40 rounded-lg border dark:border-slate-700">
                      No dependencies set. This office can be signed at any time.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedDependencies.map(dep => (
                        <div key={dep} className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg border dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                          <span className="font-medium text-slate-800 dark:text-slate-200">{dep}</span>
                          <button
                            onClick={() => handleRemoveDependency(dep)}
                            className="text-red-600 hover:text-red-700 dark:text-red-500 dark:hover:text-red-400 transition p-1"
                          >
                            <Trash2Icon className="w-5 h-5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ── Bulk Add Section ── */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-sm text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                      <PlusIcon className="w-4 h-4 text-green-600" />
                      Add Required Offices
                    </h3>
                    {showAddDependency && availableOffices.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setBulkSelection(availableOffices)}
                          className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Select All
                        </button>
                        <span className="text-slate-300 dark:text-slate-600">|</span>
                        <button
                          onClick={() => setBulkSelection([])}
                          className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {showAddDependency ? (
                    <div className="space-y-3">
                      {availableOffices.length === 0 ? (
                        <p className="text-center text-sm text-slate-400 dark:text-slate-500 italic py-6">
                          All available offices have already been added.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border dark:border-slate-700 max-h-64 overflow-y-auto">
                          {availableOffices.map(o => {
                            const checked = bulkSelection.includes(o);
                            return (
                              <button
                                key={o}
                                type="button"
                                onClick={() =>
                                  setBulkSelection(prev =>
                                    checked ? prev.filter(x => x !== o) : [...prev, o]
                                  )
                                }
                                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border-2 text-left transition text-sm font-medium ${
                                  checked
                                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-900/10'
                                }`}
                              >
                                <span className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition ${
                                  checked
                                    ? 'bg-blue-600 border-blue-600'
                                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                                }`}>
                                  {checked && (
                                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 12 12" stroke="currentColor" strokeWidth={3}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M2 6l3 3 5-5" />
                                    </svg>
                                  )}
                                </span>
                                <span className="leading-snug">{o}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Action row */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            if (bulkSelection.length === 0) {
                              showToast('Please select at least one office.', 'error');
                              return;
                            }
                            setSelectedDependencies(prev => [
                              ...prev,
                              ...bulkSelection.filter(o => !prev.includes(o))
                            ]);
                            setBulkSelection([]);
                            setShowAddDependency(false);
                          }}
                          disabled={bulkSelection.length === 0}
                          className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition text-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                          <PlusIcon className="w-4 h-4" />
                          {bulkSelection.length > 0 ? `Add Selected (${bulkSelection.length})` : 'Add Selected'}
                        </button>
                        <button
                          onClick={() => { setShowAddDependency(false); setBulkSelection([]); }}
                          className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setShowAddDependency(true); setBulkSelection([]); }}
                      className="w-full px-4 py-3 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-xl font-bold hover:bg-blue-100 dark:hover:bg-blue-900/30 transition flex items-center justify-center gap-2 border-2 border-blue-200 dark:border-blue-800"
                    >
                      <PlusIcon className="w-5 h-5" />
                      Add Required Offices
                    </button>
                  )}
                </div>

                {/* Downstream Info */}
                {getDownstreamDeps(editingOffice).length > 0 && (
                  <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border-l-4 border-amber-400 rounded-lg">
                    <p className="text-sm text-amber-800 dark:text-amber-300">
                      <strong>⚠️ Dependencies:</strong> These offices depend on {editingOffice}: <span className="font-bold">{getDownstreamDeps(editingOffice).join(', ')}</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Footer Section */}
              <div className="p-8 border-t dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex gap-3">
                <button
                  onClick={handleSaveDependencies}
                  disabled={isSaving}
                  className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <SaveIcon className="w-5 h-5" />
                  {isSaving ? 'Saving...' : 'Save Dependencies'}
                </button>
                <button
                  onClick={() => setShowEditorModal(false)}
                  className="flex-1 px-4 py-3 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white rounded-lg font-bold hover:bg-slate-300 dark:hover:bg-slate-600 transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default DependencyManagementPage;
