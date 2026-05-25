import React, { useState, useEffect } from 'react';
// 1. IMPORT SUPABASE CLIENT
import { createClient } from '@supabase/supabase-js';

// 2. SETUP KONFIGURASI SUPABASE
const SUPABASE_URL = 'https://yequrmleihmtwhmkxskm.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InllcXVybWxlaWhtdHdobWt4c2ttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk3MTI1OTMsImV4cCI6MjA5NTI4ODU5M30.0ZONgLREkQG5jg9I61xo1ZR4z6ypIGl8vJE88i5kSUE';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export default function App() {
  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [currentUser, setCurrentUser] = useState(null);

  // Navigation & Multi-step States
  const [currentTab, setCurrentTab] = useState('dashboard'); // dashboard | new-request | admin
  const [formStep, setFormStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // State Utama untuk Menampung List Request dari Database
  const [requests, setRequests] = useState([]);

  // UI States (Brief Detail Modal & Image Lightbox Modal)
  const [selectedBrief, setSelectedBrief] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  // State Sementara untuk menampung input link gdrive dari admin sebelum di-approve
  const [adminResultLinks, setAdminResultLinks] = useState({});

  // Form States
  const [formData, setFormData] = useState({
    fullName: '',
    division: 'Media',
    email: '',
    whatsapp: '',
    designType: 'Instagram Feed (1080x1080)',
    priority: 'Medium',
    deadline: '',
    headline: '',
    bodyText: '',
    vibe: [],
    visualRef: '',
  });

  // =======================================================
  // 3. REAL-TIME SINKRONISASI DATABASE
  // =======================================================
  useEffect(() => {
    if (!isAuthenticated) return;

    const fetchExistingRequests = async () => {
      const { data, error } = await supabase
        .from('design_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setRequests(data);
      }
    };

    fetchExistingRequests();

    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', table: 'design_requests' },
        (payload) => {
          setRequests((prev) => [payload.new, ...prev]);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', table: 'design_requests' },
        (payload) => {
          setRequests((prev) =>
            prev.map((req) => (req.id === payload.new.id ? payload.new : req))
          );
          setSelectedBrief((prev) =>
            prev && prev.id === payload.new.id ? payload.new : prev
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', table: 'design_requests' },
        (payload) => {
          // Jika ada data yang dihapus dari database, langsung hilangkan dari UI state secara real-time
          setRequests((prev) =>
            prev.filter((req) => req.id !== payload.old.id)
          );
          setSelectedBrief((prev) =>
            prev && prev.id === payload.old.id ? null : prev
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated]);

  // Handle Update Status Approve Admin & Simpan Link Hasil GDrive ke Database
  const handleApproveRequest = async (requestId) => {
    const resultLink = adminResultLinks[requestId] || '';

    if (!resultLink.trim()) {
      alert(
        '⚠️ Mohon masukkan link Google Drive hasil desain terlebih dahulu sebelum melakukan approval.'
      );
      return;
    }

    try {
      const { error } = await supabase
        .from('design_requests')
        .update({
          status: 'Approved',
          gdrive_link: resultLink,
        })
        .eq('id', requestId);

      if (error) throw error;
      alert(
        '✨ Request Approved! Link hasil desain dan status berhasil di-update secara Real-Time.'
      );

      setAdminResultLinks((prev) => {
        const updated = { ...prev };
        delete updated[requestId];
        return updated;
      });
    } catch (error) {
      console.error('Gagal update status di awan:', error.message);
      alert('Gagal approve: ' + error.message);
    }
  };

  // AKSI BARU: MENYEMBUNYIKAN REQUEST (Ubah status ke Archived)
  const handleHideRequest = async (requestId) => {
    if (
      !window.confirm(
        'Apakah kamu yakin ingin menyembunyikan request ini dari dashboard?'
      )
    )
      return;

    try {
      const { error } = await supabase
        .from('design_requests')
        .update({ status: 'Archived' })
        .eq('id', requestId);

      if (error) throw error;
      alert('👁️ Request berhasil disembunyikan dari dashboard pipeline.');
    } catch (error) {
      alert('Gagal menyembunyikan request: ' + error.message);
    }
  };

  // AKSI BARU: MENGHAPUS REQUEST PERMANEN DARI SUPABASE
  const handleCancelOrDeleteRequest = async (requestId) => {
    if (
      !window.confirm(
        '🚨 PERINGATAN: Kamu yakin ingin menghapus request ini secara PERMANEN dari database cloud? Data tidak bisa dikembalikan.'
      )
    )
      return;

    try {
      const { error } = await supabase
        .from('design_requests')
        .delete()
        .eq('id', requestId);

      if (error) throw error;
      alert('🗑️ Request berhasil dihapus permanen dari cloud server!');
    } catch (error) {
      alert('Gagal menghapus request: ' + error.message);
    }
  };

  // Handle Login Logic
  const handleLoginSubmit = (e) => {
    e.preventDefault();
    setLoginError('');

    if (!loginEmail || !loginPassword) {
      setLoginError('Please fill in all authorization credentials.');
      return;
    }

    if (loginEmail.toLowerCase() === 'admin@mediaflow.com') {
      setIsAuthenticated(true);
      setCurrentUser({ name: 'Media Team', role: 'Admin', avatar: '💼' });
      setCurrentTab('admin');
    } else {
      setIsAuthenticated(true);
      setCurrentUser({
        name: loginEmail.split('@')[0],
        role: 'Requester',
        avatar: '📌',
      });
      setCurrentTab('dashboard');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setLoginEmail('');
    setLoginPassword('');
    setCurrentUser(null);
    setRequests([]);
    setSelectedBrief(null);
  };

  const handleVibeChange = (vibeName) => {
    setFormData((prev) => ({
      ...prev,
      vibe: prev.vibe.includes(vibeName)
        ? prev.vibe.filter((v) => v !== vibeName)
        : [...prev.vibe, vibeName],
    }));
  };

  const handleFormSubmit = async () => {
    setIsLoading(true);

    const newTicket = {
      ticket_id: `REQ-2026-0${Math.floor(Math.random() * 900) + 100}`,
      title: formData.headline || 'Custom ' + formData.designType + ' Request',

      // 🔽 ADD THIS EXACT LINE BELOW
      design_type: formData.designType,

      priority: formData.priority,
      requester: formData.fullName || currentUser?.name || 'Anonymous',
      division: formData.division,
      email: formData.email || `${currentUser?.name}@univ.ac.id`,
      whatsapp: formData.whatsapp || '-',
      deadline: formData.deadline || 'Soon',
      headline: formData.headline,
      vibe: formData.vibe.length > 0 ? formData.vibe : ['Default'],
      body_text:
        formData.bodyText +
        `\n\n[Visual Ref Base64]: ${formData.visualRef || 'None'}`,
      gdrive_link: '',
      status: 'In Progress',
    };

    try {
      const { error } = await supabase
        .from('design_requests')
        .insert([newTicket]);

      if (error) throw error;

      alert(
        '🚀 BOOM! Data berhasil dilempar ke Cloud Database Supabase secara Real-Time!'
      );

      setFormData({
        fullName: '',
        division: 'Media',
        email: '',
        whatsapp: '',
        designType: 'Instagram Feed (1080x1080)',
        priority: 'Medium',
        deadline: '',
        headline: '',
        bodyText: '',
        vibe: [],
        visualRef: '',
      });

      setFormStep(1);
      setCurrentTab('dashboard');
    } catch (error) {
      console.error('Gagal nyambung ke awan Supabase:', error.message);
      alert('Waduh error cloud: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Filter untuk menyembunyikan data berstatus 'Archived' dari dashboard utama
  const activeRequests = requests.filter((req) => req.status !== 'Archived');

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-slate-900 font-sans antialiased flex items-center justify-center p-4 relative">
        <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px] opacity-70 pointer-events-none" />

        <div className="max-w-md w-full bg-white border border-slate-200 window-card rounded-3xl p-6 sm:p-8 shadow-xl relative z-10">
          <div className="flex items-center gap-3 justify-center mb-6">
            <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white font-bold tracking-tighter text-lg">
              M
            </div>
            <span className="font-bold text-xl tracking-tight">
              Media<span className="text-purple-600 font-medium">Flow</span>
            </span>
          </div>

          <div className="text-center mb-6">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              Sign in to Cloud Workspace
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Interconnected database framework via Supabase Infrastructure.
            </p>
          </div>

          <div className="mb-5 p-3 bg-purple-50/60 border border-purple-100 rounded-2xl text-[11px] text-purple-800 leading-relaxed">
            💡 <strong>Quick Prototype Hint:</strong>
            <br />• Use <strong>admin@mediaflow.com</strong> to enter Media
            Team's Monitor Desk.
            <br />• Use any other email to login as a regular Division
            Requester.
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {loginError && (
              <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-xs font-medium">
                ⚠️ {loginError}
              </div>
            )}

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1.5">
                Corporate Email
              </label>
              <input
                type="email"
                placeholder="you@domain.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                  Secure Password
                </label>
              </div>
              <input
                type="password"
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-slate-900/10 mt-2"
            >
              Authenticate & Verify →
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 font-sans antialiased relative">
      <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px] opacity-70 pointer-events-none" />

      {/* --- HEADER --- */}
      <header className="sticky top-0 z-40 w-full bg-[#FAF9F6]/80 backdrop-blur-md border-b border-slate-200/60 px-6 py-4 flex flex-row items-center justify-between">
        <div
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => {
            setCurrentTab('dashboard');
            setSelectedBrief(null);
          }}
        >
          <div className="w-9 h-9 bg-slate-900 rounded-xl flex items-center justify-center text-white font-bold tracking-tighter">
            M
          </div>
          <span className="font-bold text-lg tracking-tight">
            Media<span className="text-purple-600 font-medium">Flow</span>
          </span>
        </div>

        <div className="flex items-center gap-4">
          {currentUser?.role === 'Admin' && (
            <span className="hidden md:inline text-[11px] font-bold uppercase tracking-wider bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-amber-700">
              ⚡ Live Database Active
            </span>
          )}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-purple-200 border border-purple-300 flex items-center justify-center text-xs font-semibold text-purple-700">
                {currentUser?.avatar}
              </div>
              <span className="text-sm font-semibold text-slate-700 hidden sm:inline capitalize">
                {currentUser?.name}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="text-[11px] font-bold text-rose-600 hover:text-rose-700 border border-rose-100 hover:bg-rose-50 px-2 py-1 rounded-lg transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* --- MAIN BODY CONTENT --- */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24">
        {currentTab === 'dashboard' && !selectedBrief && (
          <div className="space-y-6">
            {/* 🍏 APPLE GLASSMORPHISM WELCOME BANNER */}
            <div className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/30 p-7 shadow-[0_8px_32px_0_rgba(31,38,135,0.04)] backdrop-blur-xl">
              {/* Efek Ambient Light di Background Belakang Glass */}
              <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br from-purple-400/20 to-indigo-400/0 blur-2xl pointer-events-none" />
              <div className="absolute -left-10 -bottom-10 h-32 w-32 rounded-full bg-gradient-to-br from-pink-400/10 to-purple-400/0 blur-2xl pointer-events-none" />

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-slate-800 sm:text-3xl">
                    Welcome to{' '}
                    <span className="bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 bg-clip-text text-transparent">
                      Cloud Media Desk
                    </span>
                    ,{' '}
                    <span className="capitalize text-slate-900">
                      {currentUser?.name || 'Media Team'}
                    </span>
                    ! 👋
                  </h1>
                  <p className="mt-1.5 text-xs font-medium text-slate-500/90 max-w-xl leading-relaxed">
                    Sistem antrean brief cerdas yang terintegrasi real-time
                    menuju server cloud database secara otomatis.
                  </p>
                </div>

                {/* Badge Status Server Minimalis */}
                <div className="self-start sm:self-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 backdrop-blur-md">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Cloud Synced
                  </span>
                </div>
              </div>
            </div>

            {/* Analytics Stats & Notes SOP & Action Button */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Kolom 1: Angka Request & Tombol Create Request */}
              <div className="flex flex-col gap-4">
                {/* Card Angka Antrean Glassmorphism */}
                <div className="border border-white/50 bg-white/40 backdrop-blur-lg rounded-3xl p-5 shadow-sm flex flex-col justify-center flex-1 min-h-[105px]">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Total Active Request Queue
                  </p>
                  <p className="text-4xl font-black text-slate-900 mt-1 flex items-baseline gap-2">
                    {activeRequests.length}
                    <span className="text-[10px] font-bold text-purple-600 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-lg uppercase tracking-wider">
                      Live
                    </span>
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-medium">
                    Total masuk: {requests.length} data
                  </p>
                </div>

                {/* Tombol Create Cloud Request */}
                <button
                  onClick={() => {
                    setFormStep(1);
                    setCurrentTab('new-request');
                  }}
                  className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-xs py-3.5 px-4 rounded-2xl shadow-md shadow-indigo-600/10 transition-all transform hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2"
                >
                  <span>✨ Create Cloud Request</span>
                </button>
              </div>

              {/* Kolom 2, 3, 4: Notes PENTING Estetik */}
              <div className="lg:col-span-3 border border-amber-200/50 bg-amber-50/40 backdrop-blur-lg rounded-3xl p-5 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-base">⚠️</span>
                    <h4 className="text-xs font-black text-amber-900 uppercase tracking-wider">
                      Ketentuan Batas Waktu Request (SOP)
                    </h4>
                  </div>

                  {/* List Timeline Grid Internal */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-amber-800 font-medium">
                    <div className="bg-white/50 border border-amber-200/30 p-3 rounded-2xl shadow-sm">
                      <p className="font-bold text-amber-950 mb-0.5 flex items-center gap-1">
                        📱 Feeds / Story Instagram
                      </p>
                      <p className="text-[11px] text-amber-900/80 leading-relaxed">
                        Minimal{' '}
                        <span className="underline font-bold text-amber-950">
                          H-7 sampai H-10
                        </span>{' '}
                        sebelum jadwal posting.
                      </p>
                    </div>
                    <div className="bg-white/50 border border-amber-200/30 p-3 rounded-2xl shadow-sm">
                      <p className="font-bold text-amber-950 mb-0.5 flex items-center gap-1">
                        🎪 Big Event (Backdrop / Merch)
                      </p>
                      <p className="text-[11px] text-amber-900/80 leading-relaxed">
                        Minimal{' '}
                        <span className="underline font-bold text-amber-950">
                          H-14 atau lebih awal
                        </span>{' '}
                        sebelum hari-H.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tautan Dokumen Google Drive SOP */}
                <div className="mt-3 pt-2.5 border-t border-amber-200/20 flex justify-between items-center flex-wrap gap-2">
                  <span className="text-[10px] text-amber-700/80 italic font-medium">
                    Pastikan jadwal aman sebelum membuat request baru!
                  </span>
                  <a
                    href="https://docs.google.com/document/d/1ilkbFq2ZW_uVAPrqn7IkwDe1TuyksN2I/edit?usp=drive_link&ouid=106926755367822245951&rtpof=true&sd=true"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-amber-600/90 hover:bg-amber-600 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl shadow-sm transition-all hover:scale-[1.01]"
                  >
                    📂 Link SOP Google Drive →
                  </a>
                </div>
              </div>
            </div>

            {/* Real-time Submissions Table */}
            <div className="bg-white/80 backdrop-blur-md border border-slate-200/80 rounded-2xl p-6 shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Live Synchronized Pipeline
                  </h3>
                  <p className="text-xs text-slate-500">
                    Menampilkan data aktif yang ditarik real-time dari server
                    cloud. Klik baris untuk detail brief.
                  </p>
                </div>
                {currentUser?.role === 'Admin' && (
                  <button
                    onClick={() => setCurrentTab('admin')}
                    className="text-xs font-semibold text-purple-600 hover:text-purple-700"
                  >
                    Open Admin Control Panel →
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
                      <th className="pb-3">Ticket ID</th>
                      <th className="pb-3">Design Title Asset</th>
                      <th className="pb-3">Division</th>
                      <th className="pb-3">Priority</th>
                      <th className="pb-3 text-center">Result Link</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm divide-y divide-slate-100">
                    {activeRequests.length === 0 ? (
                      <tr>
                        <td
                          colSpan="6"
                          className="py-8 text-center text-xs text-slate-400"
                        >
                          Belum ada request aktif di database.
                        </td>
                      </tr>
                    ) : (
                      activeRequests.map((req) => (
                        <tr
                          key={req.id || req.ticket_id}
                          className="hover:bg-slate-50/50 cursor-pointer transition-colors"
                          onClick={() => setSelectedBrief(req)}
                        >
                          <td className="py-4 font-mono text-xs text-slate-400">
                            {req.ticket_id}
                          </td>
                          <td className="py-4 font-medium text-slate-900">
                            {req.title}
                          </td>
                          <td className="py-4 text-slate-600">
                            {req.division}
                          </td>
                          <td className="py-4">
                            <span
                              className={`text-xs px-2 py-0.5 border rounded-md font-semibold ${
                                req.priority === 'Urgent'
                                  ? 'bg-rose-50 border-rose-100 text-rose-600'
                                  : 'bg-purple-50 border-purple-100 text-purple-600'
                              }`}
                            >
                              {req.priority}
                            </span>
                          </td>
                          <td
                            className="py-4 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {req.gdrive_link &&
                            req.gdrive_link.startsWith('http') ? (
                              <a
                                href={req.gdrive_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-bold text-purple-600 hover:text-purple-800 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200 transition-colors"
                              >
                                📂 Open Design
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400 italic">
                                Not Available
                              </span>
                            )}
                          </td>
                          <td className="py-4">
                            <span
                              className={`text-xs px-2 py-0.5 border rounded-md font-medium ${
                                req.status === 'Approved'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold'
                                  : 'bg-amber-50 border-amber-200 text-amber-700'
                              }`}
                            >
                              {req.status || 'In Progress'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* --- DKV ELEGANT CARD VIEW FOR BRIEF DETAILS --- */}
        {selectedBrief && currentTab === 'dashboard' && (
          <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden p-6 sm:p-8 relative">
            <div className="flex justify-between items-center mb-6">
              <span className="text-xs font-mono bg-slate-100 text-slate-600 px-3 py-1 rounded-full border border-slate-200/40 shadow-sm">
                {selectedBrief.ticket_id}
              </span>
              <button
                onClick={() => setSelectedBrief(null)}
                className="text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 p-2 rounded-full transition-all"
              >
                <svg
                  className="w-4 window"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Title & Status */}
            <div className="mb-6">
              <h2 className="text-2xl font-black text-slate-900 tracking-tight uppercase mb-2">
                {selectedBrief.title}
              </h2>
              <div className="flex flex-wrap gap-2 items-center">
                {/* 📐 THE LIVE DROPDOWN CATEGORY BADGE */}
                <span className="text-xs px-2.5 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-md flex items-center gap-1">
                  📐 {selectedBrief.design_type || 'Instagram Feed (1080x1080)'}
                </span>

                <span
                  className={`text-xs px-2.5 py-0.5 rounded-md font-bold uppercase tracking-wider border ${
                    selectedBrief.priority === 'Urgent'
                      ? 'bg-rose-50 border-rose-100 text-rose-600'
                      : 'bg-purple-50 border-purple-100 text-purple-600'
                  }`}
                >
                  {selectedBrief.priority} Priority
                </span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-md font-semibold border ${
                    selectedBrief.status === 'Approved'
                      ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
                      : 'bg-amber-50 border-amber-100 text-amber-700'
                  }`}
                >
                  ● {selectedBrief.status || 'In Progress'}
                </span>
              </div>
            </div>

            <hr className="border-slate-100 mb-6" />

            {/* Info Grid Structure */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
              <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-100 flex flex-col justify-between">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                  Division Requester
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-800 leading-tight">
                    {selectedBrief.requester}
                  </p>
                  <p className="text-xs font-normal text-slate-500 mt-0.5">
                    ({selectedBrief.division})
                  </p>
                </div>
              </div>

              {/* NEW CONTACT FIELD */}
              <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-100 flex flex-col justify-between col-span-1">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                  Contact Details
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                    📱 {selectedBrief.whatsapp || '-'}
                  </p>
                  <p
                    className="text-[11px] text-slate-500 truncate mt-1"
                    title={selectedBrief.email}
                  >
                    {selectedBrief.email || '-'}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-100 flex flex-col justify-between col-span-2 sm:col-span-1">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                  Target Deadline
                </span>
                <div>
                  <p className="text-sm font-bold text-purple-600 flex items-center gap-1">
                    📅 {selectedBrief.deadline}
                  </p>
                </div>
              </div>
            </div>

            {selectedBrief.status === 'Approved' &&
              selectedBrief.gdrive_link && (
                <div className="mb-6 bg-emerald-50 border border-emerald-200 p-4 rounded-xl">
                  <span className="block text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">
                    Final Design Asset Link
                  </span>
                  <a
                    href={selectedBrief.gdrive_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-bold text-emerald-800 underline hover:text-emerald-950 flex items-center gap-1.5"
                  >
                    🔗 Hasil Design (Klik)
                  </a>
                </div>
              )}

            <div className="mb-6">
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                Headline Copy Content
              </span>
              <p className="text-sm font-medium italic text-slate-900 bg-slate-50 p-4 rounded-xl border border-slate-100/80 before:content-['“'] after:content-['”'] before:text-purple-400 after:text-purple-400">
                {selectedBrief.headline || 'Tidak ada headline khusus.'}
              </p>
            </div>

            <div className="mb-6">
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                Brief Core Description
              </span>
              <div className="bg-slate-50/40 rounded-xl p-4 border border-slate-100 text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                {selectedBrief.body_text
                  ? selectedBrief.body_text.split('\n\n[Visual Ref Base64]:')[0]
                  : 'Tidak ada deskripsi tambahan.'}
              </div>
            </div>

            <div className="mb-6">
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                Aesthetic DNA Vibes
              </span>
              <div className="flex flex-wrap gap-1.5">
                {Array.isArray(selectedBrief.vibe) ? (
                  selectedBrief.vibe.map((vb, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] bg-purple-50 text-purple-700 border border-purple-100 font-medium px-2.5 py-0.5 rounded-md"
                    >
                      {vb}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">-</span>
                )}
              </div>
            </div>

            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                Visual Reference (Moodboard)
              </span>
              {selectedBrief.body_text &&
              selectedBrief.body_text.includes(
                '[Visual Ref Base64]: data:image'
              ) ? (
                <div
                  className="relative group max-w-[180px] overflow-hidden rounded-xl border border-slate-200/80 shadow-md cursor-pointer"
                  onClick={() =>
                    setPreviewImage(
                      selectedBrief.body_text.split('[Visual Ref Base64]: ')[1]
                    )
                  }
                >
                  <img
                    src={
                      selectedBrief.body_text.split('[Visual Ref Base64]: ')[1]
                    }
                    alt="Moodboard Reference"
                    className="w-full h-32 object-cover"
                  />
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]">
                    <span className="text-white text-[11px] font-bold bg-slate-900/80 px-3 py-1.5 rounded-full border border-white/20">
                      🔍 View Image
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 text-slate-400 text-xs rounded-xl border border-dashed border-slate-200">
                  ∅ Tidak ada lampiran gambar referensi visual.
                </div>
              )}
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSelectedBrief(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl"
              >
                ← Back
              </button>
            </div>
          </div>
        )}

        {/* --- MULTI STEP REQUEST FORM --- */}
        {currentTab === 'new-request' && (
          <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="bg-slate-900 px-6 py-4 flex flex-row items-center justify-between text-white">
              <div>
                <span className="text-[10px] font-bold text-purple-400 uppercase tracking-widest block">
                  Step {formStep} of 4
                </span>
                <h2 className="text-lg font-bold">
                  {formStep === 1 && 'Requester Details'}
                  {formStep === 2 && 'Asset Specifications'}
                  {formStep === 3 && 'Content Details & Brand Vibe'}
                  {formStep === 4 && 'Review & Sync Deploy'}
                </h2>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              {formStep === 1 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                        Full Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Reynaldi"
                        value={formData.fullName}
                        onChange={(e) =>
                          setFormData({ ...formData, fullName: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                        Division
                      </label>
                      <select
                        value={formData.division}
                        onChange={(e) =>
                          setFormData({ ...formData, division: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                      >
                        <option>Social Media</option>
                        <option>Event</option>
                        <option>Public Relations</option>
                        <option>Internal Management</option>
                        <option>Finance</option>
                        <option>Project</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                        Email Address
                      </label>
                      <input
                        type="email"
                        placeholder="rey@univ.ac.id"
                        value={formData.email}
                        onChange={(e) =>
                          setFormData({ ...formData, email: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                        WhatsApp Number
                      </label>
                      <input
                        type="tel"
                        placeholder="0812xxxxxx"
                        value={formData.whatsapp}
                        onChange={(e) =>
                          setFormData({ ...formData, whatsapp: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {formStep === 2 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                        Design Type Category
                      </label>
                      <select
                        value={formData.designType}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            designType: e.target.value,
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                      >
                        <option>Instagram Feed (1080x1440)</option>
                        <option>Instagram Story (1080x1920)</option>
                        <option>Poster A4 / Print</option>
                        <option>Event Backdrop / Banner</option>
                        <option>Stiker</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                        Target Deadline Date
                      </label>
                      <input
                        type="date"
                        value={formData.deadline}
                        onChange={(e) =>
                          setFormData({ ...formData, deadline: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-3">
                      Priority Level
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {['Low', 'Medium', 'High', 'Urgent'].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            setFormData({ ...formData, priority: lvl })
                          }
                          className={`py-4 border rounded-xl text-xs font-semibold tracking-wide transition-all ${
                            formData.priority === lvl
                              ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {lvl === 'Urgent' ? '⚠️ Urgent' : lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {formStep === 3 && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                      Main Headline Copy Text
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. GRAND WEBINAR DKV"
                      value={formData.headline}
                      onChange={(e) =>
                        setFormData({ ...formData, headline: e.target.value })
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                      Core Content Description Brief
                    </label>
                    <textarea
                      rows="3"
                      placeholder="Masukkan detail brief text atau materi konten..."
                      value={formData.bodyText}
                      onChange={(e) =>
                        setFormData({ ...formData, bodyText: e.target.value })
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">
                      Select Design Aesthetic DNA
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        'Minimalist',
                        'Elegant',
                        'Fun/Creative',
                        'Scrapbook',
                        'Futuristic',
                        'Corporate',
                      ].map((vibe) => (
                        <button
                          key={vibe}
                          type="button"
                          onClick={() => handleVibeChange(vibe)}
                          className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                            formData.vibe.includes(vibe)
                              ? 'bg-purple-600 border-purple-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {vibe}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 mb-1.5 font-medium">
                      Referensi Gambar (Drop atau Klik di Sini)
                    </label>
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.add(
                          'border-purple-500',
                          'bg-purple-50/50'
                        );
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove(
                          'border-purple-500',
                          'bg-purple-50/50'
                        );
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove(
                          'border-purple-500',
                          'bg-purple-50/50'
                        );
                        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                          const file = e.dataTransfer.files[0];
                          if (file.type.startsWith('image/')) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setFormData({
                                ...formData,
                                visualRef: reader.result,
                              });
                            };
                            reader.readAsDataURL(file);
                          } else {
                            alert('Format file harus gambar ya!');
                          }
                        }
                      }}
                      onClick={() =>
                        document.getElementById('file-ref-input').click()
                      }
                      className="w-full border-2 border-dashed border-slate-200 bg-slate-50 rounded-xl p-4 text-center cursor-pointer hover:border-purple-400 transition-all min-h-[110px] flex flex-col items-center justify-center text-slate-700"
                    >
                      <input
                        id="file-ref-input"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            const file = e.target.files[0];
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setFormData({
                                ...formData,
                                visualRef: reader.result,
                              });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                      {formData.visualRef &&
                      formData.visualRef.startsWith('data:image') ? (
                        <div className="relative w-full flex flex-col items-center gap-1.5">
                          <img
                            src={formData.visualRef}
                            alt="Preview"
                            className="max-h-24 rounded-lg object-contain shadow-sm"
                          />
                          <p className="text-[10px] text-purple-600 font-medium">
                            Gambar siap di-sync! Klik/drag lagi untuk ganti
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1 text-slate-400">
                          <div className="text-sm">🖼️</div>
                          <p className="text-xs font-medium text-slate-600">
                            Drag & drop gambar referensi ke sini
                          </p>
                          <p className="text-[10px]">
                            atau klik untuk pilih file dari device
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {formStep === 4 && (
                <div className="space-y-4 text-sm">
                  <p className="text-xs text-slate-500 border-b border-dashed border-slate-200 pb-2">
                    Begitu lo pencet tombol kirim, data di bawah ini langsung
                    loncat ke database cloud Supabase secara instan.
                  </p>
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2.5 text-xs">
                    <p>
                      <span className="font-bold text-slate-400 block uppercase">
                        Requester
                      </span>{' '}
                      {formData.fullName || 'N/A'} ({formData.division}{' '}
                      Division)
                    </p>
                    <p>
                      <span className="font-bold text-slate-400 block uppercase">
                        Headline Brief
                      </span>{' '}
                      "{formData.headline || 'Untitled Request'}"
                    </p>
                    <p>
                      <span className="font-bold text-slate-400 block uppercase">
                        Aesthetic Choice
                      </span>{' '}
                      {formData.vibe.join(', ') || 'Standard Group Identity'}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-row items-center justify-between pt-4 border-t border-slate-100 mt-6">
                <button
                  type="button"
                  disabled={formStep === 1 || isLoading}
                  onClick={() => setFormStep((prev) => prev - 1)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                >
                  Back
                </button>
                {formStep < 4 ? (
                  <button
                    type="button"
                    onClick={() => setFormStep((prev) => prev + 1)}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleFormSubmit}
                    className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                  >
                    {isLoading
                      ? 'Sending to Cloud...'
                      : '🚀 Push Real-Time Broadcast'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* --- ADMIN DASHBOARD VIEW (HANYA BISA DIAKSES ADMIN) --- */}
        {/* --- ADMIN DASHBOARD VIEW (POLAROID / PINTEREST STYLE GRID) --- */}
        {currentTab === 'admin' && currentUser?.role === 'Admin' && (
          <div className="space-y-6">
            <div className="flex flex-row items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Head of Media Strategy Desk (Admin Panel)
                </h2>
                <p className="text-xs text-slate-500">
                  Gunakan opsi Hide atau Delete untuk membersihkan pipeline yang
                  selesai.
                </p>
              </div>
              <button
                onClick={() => setCurrentTab('dashboard')}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-200 bg-white px-3 py-1.5 rounded-lg"
              >
                ← View Public Table
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-400 shadow-sm">
                Tidak ada request masuk di database cloud.
              </div>
            ) : (
              /* GRID UTAMA UNTUK POLAROID CARD */
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                {requests.map((req) => (
                  <div
                    key={req.id || req.ticket_id}
                    className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 flex flex-col justify-between hover:shadow-md hover:border-slate-300 transition-all bg-gradient-to-b from-white to-slate-50/30"
                  >
                    <div>
                      {/* BOX POLAROID/IMAGE PLACEHOLDER DI ATAS */}
                      <div className="w-full aspect-[4/3] bg-slate-100 rounded-xl border border-slate-200/60 flex flex-col items-center justify-center relative overflow-hidden group mb-4">
                        <div className="text-slate-400 group-hover:scale-110 transition-transform duration-300 flex flex-col items-center gap-1">
                          <span className="text-2xl">🖼️</span>
                          <span className="text-[9px] font-medium font-mono text-slate-400 bg-white/80 border border-slate-200/40 px-1.5 py-0.5 rounded shadow-sm">
                            {req.division
                              ? req.division.substring(0, 2).toUpperCase()
                              : 'RQ'}{' '}
                            ASSET
                          </span>
                        </div>

                        {/* Badge Priority Mengambang di Atas Polaroid */}
                        <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                          <span
                            className={`text-[9px] px-2 py-0.5 shadow-sm rounded-full font-bold uppercase tracking-wider border ${
                              req.priority === 'Urgent'
                                ? 'bg-rose-500 border-rose-600 text-white'
                                : req.priority === 'High'
                                ? 'bg-amber-500 border-amber-600 text-white'
                                : 'bg-purple-500 border-purple-600 text-white'
                            }`}
                          >
                            {req.priority}
                          </span>
                        </div>
                      </div>

                      {/* DETAIL KONTEN / DESKRIPSI DI BAWAH KOTAK */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[9px] text-slate-400 tracking-wider bg-slate-100 border border-slate-200/40 px-1.5 py-0.5 rounded">
                            {req.ticket_id}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 border rounded font-semibold ${
                              req.status === 'Approved'
                                ? 'bg-emerald-50 border-emerald-100 text-emerald-600'
                                : req.status === 'Archived'
                                ? 'bg-slate-100 border-slate-200 text-slate-500'
                                : 'bg-amber-50 border-amber-100 text-amber-600'
                            }`}
                          >
                            {req.status || 'In Progress'}
                          </span>
                        </div>

                        <div>
                          <h4 className="font-bold text-sm text-slate-900 tracking-tight line-clamp-2 min-h-[40px] leading-snug">
                            {req.title}
                          </h4>
                          <div className="text-[11px] text-slate-500 mt-1 space-y-0.5">
                            <p className="truncate">
                              By{' '}
                              <span className="font-semibold text-slate-700">
                                {req.requester}
                              </span>
                            </p>
                            <p className="text-slate-400 text-[10px]">
                              {req.division} Div.
                            </p>
                            <p className="text-rose-600 font-semibold text-[10px] pt-1 flex items-center gap-1">
                              📅 Deadline: {req.deadline}
                            </p>
                          </div>
                        </div>

                        {/* INPUT GDRIVE LINK (Masuk rapi di dalam layout polaroid) */}
                        {req.status !== 'Approved' &&
                          req.status !== 'Archived' && (
                            <div className="pt-2">
                              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                                Gdrive Result Link
                              </label>
                              <input
                                type="url"
                                placeholder="Paste link Drive..."
                                value={adminResultLinks[req.id] || ''}
                                onChange={(e) =>
                                  setAdminResultLinks({
                                    ...adminResultLinks,
                                    [req.id]: e.target.value,
                                  })
                                }
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none focus:border-purple-500 transition-colors"
                              />
                            </div>
                          )}
                      </div>
                    </div>

                    {/* ACTION BUTTONS DI PALING BAWAH CARD */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setSelectedBrief(req);
                          setCurrentTab('dashboard');
                        }}
                        className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold rounded-lg transition-colors text-center"
                      >
                        👁️ Brief
                      </button>

                      {req.status !== 'Approved' &&
                      req.status !== 'Archived' ? (
                        <button
                          onClick={() => handleApproveRequest(req.id)}
                          className="flex-1 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold rounded-lg transition-colors shadow-sm text-center"
                        >
                          ✓ Approve
                        </button>
                      ) : (
                        <div className="flex gap-1 flex-1">
                          {req.status !== 'Archived' && (
                            <button
                              onClick={() => handleHideRequest(req.id)}
                              className="flex-1 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-semibold rounded-lg transition-colors text-center"
                            >
                              🙈 Hide
                            </button>
                          )}
                          <button
                            onClick={() => handleCancelOrDeleteRequest(req.id)}
                            className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-semibold rounded-lg transition-colors text-center"
                            title="Hapus permanen"
                          >
                            🗑️
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* --- LIGHTBOX MODAL --- */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 transition-all"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-4xl max-h-[85vh] flex items-center justify-center">
            <button
              className="absolute -top-12 right-0 text-white bg-white/10 hover:bg-white/20 px-4 py-1.5 rounded-full text-xs font-bold tracking-wide backdrop-blur-sm border border-white/10"
              onClick={() => setPreviewImage(null)}
            >
              ✕ CLOSE PREVIEW
            </button>
            <img
              src={previewImage}
              alt="Fullscreen Preview"
              className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl border border-white/5"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
}
