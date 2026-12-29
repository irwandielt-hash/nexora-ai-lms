'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { computeParticipatoryScore } from '@/lib/grades';
import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  AttendanceWeights,
  ClassEnrollment,
  CourseClass,
  DEFAULT_ATTENDANCE_WEIGHTS,
  Profile,
} from '@/types/lms';
import {
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  Plus,
  Save,
  SlidersHorizontal,
} from 'lucide-react';

export default function AttendancePage() {
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [classes, setClasses] = useState<CourseClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [enrollments, setEnrollments] = useState<ClassEnrollment[]>([]);
  const [allRecords, setAllRecords] = useState<AttendanceRecord[]>([]);
  const [draftStatus, setDraftStatus] = useState<Record<string, AttendanceStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [weights, setWeights] = useState<AttendanceWeights>(DEFAULT_ATTENDANCE_WEIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [newSession, setNewSession] = useState({
    meeting_number: 1,
    session_date: new Date().toISOString().slice(0, 10),
    topic: '',
  });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function loadClassAttendance(targetClassId?: string, targetSessionId?: string) {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, { data: clsData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('classes').select('*').order('course_code'),
    ]);

    setProfile(prof as Profile);
    const clsList = (clsData || []) as CourseClass[];
    setClasses(clsList);

    const activeClassId = targetClassId || selectedClassId || clsList[0]?.id || '';
    setSelectedClassId(activeClassId);

    const activeClass = clsList.find((c) => c.id === activeClassId);
    if (activeClass) {
      setWeights({
        ...DEFAULT_ATTENDANCE_WEIGHTS,
        ...(activeClass.attendance_weights_json || {}),
      });
    }

    if (activeClassId) {
      const [{ data: sessData }, { data: enrData }] = await Promise.all([
        supabase
          .from('attendance_sessions')
          .select('*')
          .eq('class_id', activeClassId)
          .order('meeting_number', { ascending: true }),
        supabase
          .from('class_enrollments')
          .select('*, profiles(id, full_name, nim, email, role)')
          .eq('class_id', activeClassId),
      ]);

      const sessList = (sessData || []) as AttendanceSession[];
      const enrList = ((enrData || []) as unknown as ClassEnrollment[]).sort((a, b) =>
        (a.profiles?.nim || '').localeCompare(b.profiles?.nim || '')
      );
      setSessions(sessList);
      setEnrollments(enrList);

      const nextMeeting =
        sessList.length > 0
          ? Math.min(16, Math.max(...sessList.map((s) => s.meeting_number)) + 1)
          : 1;
      setNewSession((prev) => ({ ...prev, meeting_number: nextMeeting }));

      const sessIds = sessList.map((s) => s.id);
      let recs: AttendanceRecord[] = [];
      if (sessIds.length) {
        const { data: recData } = await supabase
          .from('attendance_records')
          .select('*')
          .in('session_id', sessIds);
        recs = (recData || []) as AttendanceRecord[];
      }
      setAllRecords(recs);

      const activeSessId =
        targetSessionId ||
        (sessList.some((s) => s.id === selectedSessionId)
          ? selectedSessionId
          : sessList[sessList.length - 1]?.id || '');
      setSelectedSessionId(activeSessId);

      // Hydrate draft map for active session
      const statusMap: Record<string, AttendanceStatus> = {};
      const notesMap: Record<string, string> = {};
      for (const e of enrList) {
        const found = recs.find(
          (r) => r.session_id === activeSessId && r.student_id === e.student_id
        );
        statusMap[e.student_id] = (found?.status as AttendanceStatus) || 'H';
        notesMap[e.student_id] = found?.notes || '';
      }
      setDraftStatus(statusMap);
      setDraftNotes(notesMap);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadClassAttendance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectSession(sessId: string) {
    setSelectedSessionId(sessId);
    const statusMap: Record<string, AttendanceStatus> = {};
    const notesMap: Record<string, string> = {};
    for (const e of enrollments) {
      const found = allRecords.find(
        (r) => r.session_id === sessId && r.student_id === e.student_id
      );
      statusMap[e.student_id] = (found?.status as AttendanceStatus) || 'H';
      notesMap[e.student_id] = found?.notes || '';
    }
    setDraftStatus(statusMap);
    setDraftNotes(notesMap);
  }

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClassId) return;
    const { data, error } = await supabase
      .from('attendance_sessions')
      .upsert(
        {
          class_id: selectedClassId,
          meeting_number: Number(newSession.meeting_number),
          session_date: newSession.session_date,
          topic:
            newSession.topic.trim() || `Pertemuan ${newSession.meeting_number}`,
        },
        { onConflict: 'class_id,meeting_number' }
      )
      .select()
      .single();

    if (error) {
      showToast(`Gagal membuat sesi: ${error.message}`);
      return;
    }

    setNewSession((prev) => ({ ...prev, topic: '' }));
    showToast(`Sesi Pertemuan ${newSession.meeting_number} siap diisi.`);
    await loadClassAttendance(selectedClassId, (data as AttendanceSession).id);
  }

  function markAllPresent() {
    const next: Record<string, AttendanceStatus> = {};
    enrollments.forEach((e) => {
      next[e.student_id] = 'H';
    });
    setDraftStatus(next);
    showToast('Semua mahasiswa ditandai Hadir (H). Klik Simpan Absensi untuk menyimpan.');
  }

  async function handleSaveAttendance() {
    if (!selectedSessionId) return;
    setSaving(true);
    const payload = enrollments.map((e) => ({
      session_id: selectedSessionId,
      student_id: e.student_id,
      status: draftStatus[e.student_id] || 'H',
      notes: draftNotes[e.student_id] || '',
    }));

    const { error } = await supabase
      .from('attendance_records')
      .upsert(payload, { onConflict: 'session_id,student_id' });

    setSaving(false);
    if (error) {
      showToast(`Gagal menyimpan: ${error.message}`);
      return;
    }
    showToast('Absensi tersimpan & nilai Aktivitas Partisipatif diperbarui!');
    await loadClassAttendance(selectedClassId, selectedSessionId);
  }

  async function handleSaveWeights() {
    if (!selectedClassId) return;
    await supabase
      .from('classes')
      .update({ attendance_weights_json: weights })
      .eq('id', selectedClassId);
    showToast('Koefisien bobot kehadiran (H/I/S/A) diperbarui!');
    await loadClassAttendance(selectedClassId, selectedSessionId);
  }

  const isLecturer = profile?.role === 'lecturer';

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0D253F] text-white px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Sistem Absensi &amp; Aktivitas Partisipatif
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Pencatatan kehadiran per pertemuan (H/I/S/A) yang terhitung otomatis ke komponen nilai SIAKAD Aktivitas Partisipatif.
          </p>
        </div>

        <select
          value={selectedClassId}
          onChange={(e) => {
            setSelectedClassId(e.target.value);
            loadClassAttendance(e.target.value);
          }}
          className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-[#E8EEF4] rounded-xl focus:outline-none focus:border-[#0D9488]"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.course_code} — {c.name} (Kelas {c.class_group})
            </option>
          ))}
        </select>
      </div>

      {/* Lecturer Controls: Create Session + Attendance Weights */}
      {isLecturer && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleCreateSession}
            className="lms-card p-4 lg:col-span-7 flex flex-wrap items-end gap-3"
          >
            <div className="w-24">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Pertemuan
              </label>
              <input
                type="number"
                min={1}
                max={16}
                required
                value={newSession.meeting_number}
                onChange={(e) =>
                  setNewSession({ ...newSession, meeting_number: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="w-36">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={newSession.session_date}
                onChange={(e) =>
                  setNewSession({ ...newSession, session_date: e.target.value })
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Topik Bahasan
              </label>
              <input
                value={newSession.topic}
                onChange={(e) => setNewSession({ ...newSession, topic: e.target.value })}
                placeholder="Topik pertemuan..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D253F] hover:bg-[#16365A] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Sesi</span>
            </button>
          </form>

          <div className="lms-card p-4 lg:col-span-5 flex flex-wrap items-end justify-between gap-2">
            <div className="w-full flex items-center gap-1.5 text-[11px] font-bold text-slate-700 mb-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Koefisien Nilai Aktivitas Partisipatif</span>
            </div>
            {(['H', 'I', 'S', 'A'] as AttendanceStatus[]).map((code) => (
              <div key={code} className="w-16">
                <label className="block text-[10.5px] font-semibold text-slate-500 mb-0.5">
                  {code}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={1}
                  value={weights[code]}
                  onChange={(e) =>
                    setWeights({ ...weights, [code]: Number(e.target.value) })
                  }
                  className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg text-center font-semibold"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={handleSaveWeights}
              className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </div>
      )}

      {/* Session Selector Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sessions.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => selectSession(s.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition cursor-pointer ${
              selectedSessionId === s.id
                ? 'bg-[#0D9488] text-white shadow-sm'
                : 'bg-white text-slate-600 border border-[#E8EEF4] hover:border-[#0D9488]'
            }`}
          >
            P{s.meeting_number} • {s.session_date}
          </button>
        ))}
      </div>

      {/* Attendance Table */}
      <div className="lms-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-[#0D9488]" />
            <h2 className="text-sm font-bold text-[#0F172A]">
              {selectedSessionId
                ? `Presensi ${
                    sessions.find((s) => s.id === selectedSessionId)?.topic || ''
                  }`
                : 'Belum ada sesi pertemuan'}
            </h2>
          </div>

          {isLecturer && selectedSessionId && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-[#0D9488] text-xs font-semibold cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai Semua Hadir</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAttendance}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Absensi'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F4F7FA] text-slate-500 text-left">
                <th className="py-2.5 px-3 rounded-l-xl font-bold">NIM</th>
                <th className="py-2.5 px-3 font-bold">Nama Mahasiswa</th>
                <th className="py-2.5 px-3 font-bold text-center">Status Sesi Ini</th>
                <th className="py-2.5 px-3 font-bold">Catatan</th>
                <th className="py-2.5 px-3 font-bold text-center">Rekap (H/I/S/A)</th>
                <th className="py-2.5 px-3 rounded-r-xl font-bold text-right">
                  Skor Partisipatif
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Memuat data absensi...
                  </td>
                </tr>
              ) : (
                enrollments.map((enr) => {
                  const st = draftStatus[enr.student_id] || 'H';
                  const { score, counts } = computeParticipatoryScore(
                    enr.student_id,
                    sessions,
                    allRecords,
                    weights,
                    Number(enr.participation_bonus || 0)
                  );
                  return (
                    <tr key={enr.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0D253F]">
                        {enr.profiles?.nim || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {enr.profiles?.full_name || 'Mahasiswa'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center gap-1">
                          {(['H', 'I', 'S', 'A'] as AttendanceStatus[]).map((code) => {
                            const active = st === code;
                            const colors: Record<AttendanceStatus, string> = {
                              H: active ? 'bg-[#0D9488] text-white' : 'bg-slate-100 text-slate-600',
                              I: active ? 'bg-[#3B82C4] text-white' : 'bg-slate-100 text-slate-600',
                              S: active ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600',
                              A: active ? 'bg-[#F05A3F] text-white' : 'bg-slate-100 text-slate-600',
                            };
                            return (
                              <button
                                key={code}
                                type="button"
                                disabled={!isLecturer}
                                onClick={() =>
                                  setDraftStatus({ ...draftStatus, [enr.student_id]: code })
                                }
                                className={`w-8 h-7 rounded-lg font-bold text-[11px] transition ${colors[code]} ${
                                  isLecturer ? 'cursor-pointer hover:opacity-90' : ''
                                }`}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          disabled={!isLecturer}
                          value={draftNotes[enr.student_id] || ''}
                          onChange={(e) =>
                            setDraftNotes({
                              ...draftNotes,
                              [enr.student_id]: e.target.value,
                            })
                          }
                          placeholder="Catatan opsional..."
                          className="w-full min-w-[140px] px-2.5 py-1.5 text-xs bg-[#F4F7FA] border border-transparent focus:border-[#0D9488] focus:bg-white rounded-lg"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-[11px] text-slate-600">
                        <span className="text-emerald-600 font-bold">{counts.H}</span>/
                        <span className="text-sky-600">{counts.I}</span>/
                        <span className="text-amber-600">{counts.S}</span>/
                        <span className="text-red-500">{counts.A}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-teal-50 text-[#0D9488] font-bold">
                          {score.toFixed(1)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
