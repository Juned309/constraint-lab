import React, { useState, useEffect, useRef } from 'react';
import { 
  Users, 
  BookOpen, 
  Home, 
  Cpu, 
  Plus, 
  Trash2, 
  Loader2,
  Settings2,
  ListPlus,
  ArrowRight,
  Clock,
  Coffee,
  Utensils,
  Download,
  Layout,
  Save,
  AlertTriangle,
  GraduationCap,
  Info,
  Calendar,
  Layers,
  Eye,
  FileText,
  Search,
  ChevronDown
} from 'lucide-react';
import { Faculty, Subject, Room, ResourceType, TimetableEntry, DAYS, GeneratorConfig, TeachingAssignment } from './types';
import { generateTimetable } from './services/geminiService';
import { db } from './firebase-config';
import { collection, addDoc, deleteDoc, doc, onSnapshot, writeBatch, query, orderBy, getDocs, where } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ResourceType>('faculty');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const timetableRef = useRef<HTMLDivElement>(null);
  const hiddenRef = useRef<HTMLDivElement>(null);

  const [facultyList, setFacultyList] = useState<Faculty[]>([]);
  const [subjectList, setSubjectList] = useState<Subject[]>([]);
  const [roomList, setRoomList] = useState<Room[]>([]);
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [globalSchedules, setGlobalSchedules] = useState<any[]>([]);

  const [config, setConfig] = useState<GeneratorConfig>({
    department: 'INFORMATION TECHNOLOGY',
    semester: 'BE3A',
    division: 'Div A',
    facultyFilter: '',
    prioritizeLabs: true,
    timeConfig: {
      startTime: '10:30 AM',
      endTime: '05:15 PM',
      lunchStart: '12:30 PM',
      lunchEnd: '01:00 PM',
      refreshStart: '03:00 PM',
      refreshEnd: '03:15 PM'
    }
  });

  const [assignmentForm, setAssignmentForm] = useState({
    facultyId: '',
    facultyName: '',
    subjectId: '',
    subjectName: '',
    hours: 1,
    isLab: false,
    isContinuous: false
  });

  const [facultyForm, setFacultyForm] = useState({ name: '', designation: '', subject: '' });
  const [subjectForm, setSubjectForm] = useState({ code: '', name: '', type: 'Theory' as const, semester: 1 });
  const [roomForm, setRoomForm] = useState({ number: '', capacity: 0, type: 'Classroom' as const });

  useEffect(() => {
    const unsubFaculty = onSnapshot(collection(db, "faculty"), (snapshot) => {
      setFacultyList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Faculty)));
    });
    
    const unsubSubjects = onSnapshot(collection(db, "subjects"), (snapshot) => {
      setSubjectList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Subject)));
    });

    const unsubRooms = onSnapshot(collection(db, "rooms"), (snapshot) => {
      setRoomList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Room)));
    });

    const unsubAssignments = onSnapshot(query(collection(db, "teaching_assignments"), orderBy("createdAt", "desc")), (snapshot) => {
      setAssignments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TeachingAssignment)));
    });

    const unsubGlobal = onSnapshot(collection(db, "final_schedules"), (snapshot) => {
      setGlobalSchedules(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => { 
      unsubFaculty(); 
      unsubSubjects(); 
      unsubRooms(); 
      unsubAssignments(); 
      unsubGlobal(); 
    };
  }, []);

  const handleAddAssignment = async () => {
    let facultyId = assignmentForm.facultyId;
    let facultyName = assignmentForm.facultyName;
    let subjectId = assignmentForm.subjectId;
    let subjectName = assignmentForm.subjectName;

    if (!facultyId && facultyName) {
      const found = facultyList.find(f => f.name === facultyName);
      if (found) facultyId = found.id;
    }

    if (!subjectId && subjectName) {
      const found = subjectList.find(s => `${s.code} - ${s.name}` === subjectName);
      if (found) subjectId = found.id;
    }

    if (!facultyName || !subjectName) {
      alert("Please select both a faculty and a course.");
      return;
    }

    await addDoc(collection(db, "teaching_assignments"), {
      facultyName: facultyName,
      subjectName: subjectName,
      weeklyHours: assignmentForm.isLab ? 2 : assignmentForm.hours,
      isLab: assignmentForm.isLab,
      isContinuous: assignmentForm.isContinuous,
      createdAt: Date.now()
    });

    setAssignmentForm({
      ...assignmentForm,
      facultyId: '',
      facultyName: '',
      subjectId: '',
      subjectName: '',
      isLab: false
    });
  };

  const deleteAssignment = async (id: string) => {
    try {
      await deleteDoc(doc(db, "teaching_assignments", id));
    } catch (error) {
      console.error("Error deleting assignment:", error);
    }
  };

  const handleAddResource = async (e: React.FormEvent, type: ResourceType) => {
    e.preventDefault();
    try {
      if (type === 'faculty') { 
        await addDoc(collection(db, "faculty"), facultyForm); 
        setFacultyForm({name:'',designation:'',subject:''}); 
      }
      else if (type === 'subject') { 
        if (!subjectForm.code || !subjectForm.name) return alert("Code and Name are required.");
        await addDoc(collection(db, "subjects"), subjectForm); 
        setSubjectForm({code:'',name:'',type:'Theory',semester:1}); 
      }
      else if (type === 'room') { 
        await addDoc(collection(db, "rooms"), roomForm); 
        setRoomForm({number:'',capacity:0,type:'Classroom'}); 
      }
    } catch (err: any) {
      console.error("Firebase error adding resource:", err);
      alert("Failed to sync with cloud: " + err.message);
    }
  };

  const triggerAIGeneration = async () => {
    if (assignments.length === 0) return alert("Queue at least one assignment first.");
    setIsGenerating(true);
    try {
      const result = await generateTimetable(facultyList, subjectList, roomList, config, assignments, globalSchedules);
      setTimetable(result);
    } catch (err) { console.error(err); }
    finally { setIsGenerating(false); }
  };

  const finalizeSchedule = async () => {
    if (timetable.length === 0) return;
    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      timetable.forEach((entry) => {
        const newDocRef = doc(collection(db, "final_schedules"));
        batch.set(newDocRef, {
          ...entry,
          department: config.department,
          semester: config.semester,
          division: config.division,
          finalizedAt: Date.now(),
          institution: "LDCE"
        });
      });
      await batch.commit();
      alert("Timetable finalized and synced to cloud.");
    } catch (error) {
      console.error(error);
      alert("Failed to sync timetable.");
    } finally {
      setIsSaving(false);
    }
  };

  const deleteSavedTimetable = async (dept: string, sem: string, div: string) => {
    if (!dept || !sem || !div) return;
    
    const confirmMessage = `Are you sure you want to permanently delete the timetable for ${sem} in ${dept}?`;
    if (!window.confirm(confirmMessage)) return;
    
    setIsSaving(true);
    try {
      // Query Firestore directly to find the documents to delete
      const schedulesRef = collection(db, "final_schedules");
      const q = query(
        schedulesRef, 
        where("department", "==", dept),
        where("semester", "==", sem),
        where("division", "==", div)
      );
      
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        alert("Could not find this record in the database.");
        setIsSaving(false);
        return;
      }

      const batch = writeBatch(db);
      querySnapshot.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      
      await batch.commit();
      
      // Clear current timetable if it matches the one deleted
      if (config.department === dept && config.semester === sem && config.division === div) {
        setTimetable([]);
      }
      
      alert(`Timetable deleted successfully (${querySnapshot.size} slots removed).`);
    } catch (error: any) {
      console.error("Critical Deletion Error:", error);
      alert("Failed to delete from cloud: " + (error.message || "Unknown error"));
    } finally {
      setIsSaving(false);
    }
  };

  const previewSavedTimetable = (dept: string, sem: string, div: string) => {
    const matched = globalSchedules.filter(s => s.department === dept && s.semester === sem && s.division === div);
    setTimetable(matched);
    setConfig(prev => ({ ...prev, department: dept, semester: sem, division: div }));
    setActiveTab('ai-generator');
    setTimeout(() => {
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    }, 100);
  };

  const downloadPDF = async (targetRef?: React.RefObject<HTMLDivElement | null>) => {
    const element = targetRef?.current || timetableRef.current;
    if (!element) {
      alert("Timetable container not found. Please wait and try again.");
      return;
    }
    
    setIsExporting(true);
    const originalStyle = element.style.cssText;
    
    element.style.width = '1200px';
    element.style.maxWidth = 'none';
    element.style.overflow = 'visible';
    element.style.position = 'relative';
    element.style.left = '0';
    element.style.top = '0';
    element.style.display = 'block';
    element.style.visibility = 'visible';
    
    try {
      const canvas = await html2canvas(element, { 
        scale: 2, 
        useCORS: true, 
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('l', 'px', 'a4');
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const ratio = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
      const canvasWidth = canvas.width * ratio;
      const canvasHeight = canvas.height * ratio;
      pdf.addImage(imgData, 'PNG', (pageWidth - canvasWidth) / 2, (pageHeight - canvasHeight) / 2, canvasWidth, canvasHeight);
      pdf.save(`LDCE_${config.semester}_Timetable.pdf`);
    } catch (e) {
      console.error("Export Error:", e);
      alert("Export failed.");
    } finally { 
      element.style.cssText = originalStyle;
      setIsExporting(false); 
    }
  };

  const downloadSavedAsPDF = async (dept: string, sem: string, div: string) => {
    const matched = globalSchedules.filter(s => s.department === dept && s.semester === sem && s.division === div);
    if (matched.length === 0) {
        alert("No data found for this schedule.");
        return;
    }
    
    setTimetable(matched);
    setConfig(prev => ({ ...prev, department: dept, semester: sem, division: div }));
    
    setTimeout(async () => {
      await downloadPDF(hiddenRef);
    }, 500);
  };

  const uniqueTimeSlots = Array.from(new Set(timetable.map(t => t.time))).sort((a, b) => {
    const getMinutes = (t: string) => {
      const match = t.match(/(\d+):(\d+)\s*(AM|PM)/i);
      if (!match) return 0;
      let [_, h, m, ampm] = match;
      let hours = parseInt(h);
      if (ampm.toUpperCase() === 'PM' && hours !== 12) hours += 12;
      if (ampm.toUpperCase() === 'AM' && hours === 12) hours = 0;
      return hours * 60 + parseInt(m);
    };
    return getMinutes(a) - getMinutes(b);
  });

  const groupedSavedSchedules = globalSchedules.reduce((acc: any, curr: any) => {
    const key = `${curr.department}-${curr.semester}-${curr.division}`;
    if (!acc[key]) {
      acc[key] = {
        department: curr.department,
        semester: curr.semester,
        division: curr.division,
        count: 0,
        lastUpdated: curr.finalizedAt || 0
      };
    }
    acc[key].count++;
    if (curr.finalizedAt > acc[key].lastUpdated) acc[key].lastUpdated = curr.finalizedAt;
    return acc;
  }, {});

  const savedList = Object.values(groupedSavedSchedules).sort((a: any, b: any) => b.lastUpdated - a.lastUpdated);

  const TimetableGrid = ({ targetRef, config, timetable, uniqueTimeSlots }: { targetRef: React.RefObject<HTMLDivElement | null>, config: GeneratorConfig, timetable: TimetableEntry[], uniqueTimeSlots: string[] }) => (
    <div ref={targetRef} className="bg-white rounded-[1.5rem] shadow-2xl border border-slate-200 overflow-hidden mx-auto max-w-full print:border-0 print:shadow-none p-4">
      <div className="p-6 bg-white border-b border-slate-100">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6 mb-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-navy rounded-xl flex items-center justify-center text-cyan shadow-lg shadow-navy/10"><GraduationCap size={24}/></div>
                <div>
                  <h2 className="text-lg font-black text-navy tracking-tight uppercase leading-tight">L.D. College of Engineering</h2>
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.15em]">{config.department} DEPT</p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-x-6 gap-y-1 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200 shadow-inner">
                <div className="flex flex-col"><span className="text-[7px] font-black text-slate-400 uppercase">Term</span><span className="text-[9px] font-black text-navy whitespace-nowrap">{config.division}</span></div>
                <div className="flex flex-col"><span className="text-[7px] font-black text-slate-400 uppercase">Class</span><span className="text-[9px] font-black text-navy">{config.semester}</span></div>
                <div className="flex flex-col"><span className="text-[7px] font-black text-slate-400 uppercase">Year</span><span className="text-[9px] font-black text-navy">2025-26</span></div>
                <div className="flex flex-col"><span className="text-[7px] font-black text-slate-400 uppercase">Status</span><span className="text-[9px] font-black text-green-500 uppercase flex items-center gap-1"><div className="w-1 h-1 bg-green-500 rounded-full"></div> OK</span></div>
              </div>
          </div>
          <div className="bg-cyan border-y border-navy/10 py-1 text-center">
              <p className="text-[9px] font-black text-navy uppercase tracking-[0.6em]">MATRIX GRID</p>
          </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-cyan">
                <th className="p-2 border border-navy/10 text-navy font-black uppercase text-[9px] w-20">DAY</th>
                {uniqueTimeSlots.map(slot => (
                  <th key={slot} className="p-2 border border-navy/10 text-navy font-black uppercase text-[8px] tracking-tight whitespace-nowrap">{slot}</th>
                ))}
            </tr>
          </thead>
          <tbody className="bg-white">
            {DAYS.map(day => (
              <tr key={day}>
                <td className="p-2 border border-slate-200 bg-cyan font-black text-[9px] text-center uppercase text-navy tracking-widest">{day.substring(0,3)}</td>
                {uniqueTimeSlots.map(slot => {
                  const entry = timetable.find(e => e.day.toUpperCase() === day && e.time === slot);
                  if (entry?.type === 'Break') return <td key={`${day}-${slot}`} className="p-1 border border-slate-200 bg-slate-50 text-center font-black text-[8px] text-navy/20 uppercase tracking-[0.2em] italic">{entry.subject}</td>;
                  const isLab = entry?.type?.toLowerCase().includes('lab') || entry?.type?.toLowerCase().includes('practical');
                  const cellBg = isLab ? 'bg-[#F0FDFA]' : entry ? 'bg-white' : 'bg-[#FAFAFA]';
                  return (
                    <td key={`${day}-${slot}`} className={`p-1.5 border border-slate-200 min-w-[110px] h-20 align-middle text-center ${cellBg}`}>
                      {entry ? (
                        <div className="flex flex-col justify-center items-center gap-0.5 leading-tight">
                            <p className="font-black text-[9px] text-navy uppercase tracking-tighter leading-none">{entry.subject}</p>
                            <p className="text-[8px] font-bold text-slate-500 uppercase tracking-tight leading-none">{entry.faculty}</p>
                            <div className="h-[0.5px] w-4 bg-navy/10 my-0.5"></div>
                            <p className="text-[8px] font-black text-slate-400 uppercase tracking-tighter leading-none">{entry.room}</p>
                        </div>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden text-slate-800 bg-[#F1F5F9]">
      <aside className="w-64 bg-navy text-white flex flex-col shadow-2xl z-20 no-print">
        <div className="p-6 flex items-center gap-3 border-b border-white/5">
          <div className="w-10 h-10 rounded-lg bg-cyan p-1 flex items-center justify-center shadow-lg shadow-cyan/10">
             <GraduationCap className="text-navy" size={24} />
          </div>
          <div>
            <h1 className="font-black text-lg leading-tight tracking-tight text-white italic">CONSTRAINT<span className="text-cyan text-[0.9em]">LAB</span></h1>
            <p className="text-[8px] text-white/40 tracking-[0.2em] font-black uppercase tracking-widest">Institution ERP</p>
          </div>
        </div>
        <nav className="flex-1 mt-6 px-3 space-y-1.5">
          <NavItem icon={<Users size={16} />} label="Faculty Registry" active={activeTab === 'faculty'} onClick={() => setActiveTab('faculty')} />
          <NavItem icon={<BookOpen size={16} />} label="Subject Master" active={activeTab === 'subject'} onClick={() => setActiveTab('subject')} />
          <NavItem icon={<Home size={16} />} label="Rooms & Labs" active={activeTab === 'room'} onClick={() => setActiveTab('room')} />
          <NavItem icon={<Cpu size={16} />} label="AI Scheduler" active={activeTab === 'ai-generator'} onClick={() => setActiveTab('ai-generator')} />
          <NavItem icon={<Layers size={16} />} label="Saved Schedules" active={activeTab === 'saved-schedules'} onClick={() => setActiveTab('saved-schedules')} />
        </nav>
        <div className="p-4 mt-auto">
           <div className="bg-white/5 p-3 rounded-xl border border-white/10">
              <div className="flex items-center gap-2">
                 <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                 <p className="text-[10px] font-bold text-white/60">Cloud Sync: Active</p>
              </div>
           </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto relative">
        <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', width: '1200px' }}>
          {timetable.length > 0 && (
            <TimetableGrid targetRef={hiddenRef} config={config} timetable={timetable} uniqueTimeSlots={uniqueTimeSlots} />
          )}
        </div>

        <header className="bg-white h-20 px-10 flex items-center justify-between border-b border-slate-200 sticky top-0 z-10 no-print">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-black text-navy uppercase tracking-tight">{activeTab.replace('-', ' ')}</h2>
            <span className="px-3 py-1 bg-slate-100 rounded-full text-[9px] font-black text-slate-400 uppercase tracking-widest border border-slate-200 italic">LDCE Official</span>
          </div>
          <div className="flex items-center gap-6">
             <div className="h-10 w-10 bg-navy text-cyan rounded-xl flex items-center justify-center font-black shadow-lg shadow-navy/10 transform rotate-3 italic">LD</div>
          </div>
        </header>

        <div className="p-8 max-w-7xl mx-auto space-y-8">
          {activeTab === 'saved-schedules' ? (
             <div className="space-y-6">
                <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in duration-500">
                   <div className="p-6 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                      <div>
                        <h4 className="text-[10px] font-black text-navy uppercase tracking-widest">Institutional Archives</h4>
                        <p className="text-xs text-slate-400 mt-1 font-bold">Manage, download, and delete finalized academic grids.</p>
                      </div>
                      <FileText className="text-navy/20" size={32} />
                   </div>
                   <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-white text-[9px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100">
                        <tr>
                          <th className="p-6">Entity (Batch/Dept)</th>
                          <th className="p-6">Academic Year</th>
                          <th className="p-6">Density</th>
                          <th className="p-6">Last Finalized</th>
                          <th className="p-6 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {savedList.length > 0 ? savedList.map((item: any) => (
                          <tr key={`${item.department}-${item.semester}-${item.division}`} className="group hover:bg-slate-50 transition-all duration-200">
                             <td className="p-6">
                               <p className="font-black text-navy text-sm uppercase">{item.semester}</p>
                               <p className="text-[9px] font-bold text-slate-400 mt-0.5 uppercase tracking-tighter">{item.department}</p>
                             </td>
                             <td className="p-6">
                               <span className="px-2 py-1 bg-navy/5 text-navy text-[9px] font-black rounded-lg uppercase">{item.division}</span>
                             </td>
                             <td className="p-6 font-bold text-navy text-xs">{item.count} hourly slots</td>
                             <td className="p-6 text-slate-400 text-[10px] font-bold">
                               {item.lastUpdated ? new Date(item.lastUpdated).toLocaleString() : 'N/A'}
                             </td>
                             <td className="p-6 text-right">
                               <div className="flex items-center justify-end gap-2">
                                 <button 
                                   type="button"
                                   onClick={() => previewSavedTimetable(item.department, item.semester, item.division)} 
                                   className="inline-flex items-center gap-2 px-3 py-1.5 bg-navy text-cyan text-[9px] font-black rounded-lg hover:opacity-90 transition-all uppercase shadow-sm whitespace-nowrap"
                                 >
                                    <Eye size={12}/> Open
                                 </button>
                                 <button 
                                   type="button"
                                   disabled={isExporting}
                                   onClick={() => downloadSavedAsPDF(item.department, item.semester, item.division)} 
                                   className="inline-flex items-center gap-2 px-3 py-1.5 bg-cyan text-navy text-[9px] font-black rounded-lg hover:opacity-90 transition-all uppercase shadow-sm whitespace-nowrap"
                                 >
                                    {isExporting ? <Loader2 className="animate-spin" size={12}/> : <Download size={12}/>} Download
                                 </button>
                                 <button 
                                   type="button"
                                   disabled={isSaving}
                                   onClick={(e) => {
                                      e.stopPropagation();
                                      deleteSavedTimetable(item.department, item.semester, item.division);
                                   }} 
                                   className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-50 text-red-500 text-[9px] font-black rounded-lg hover:bg-red-100 transition-all uppercase disabled:opacity-50 whitespace-nowrap"
                                 >
                                    {isSaving ? <Loader2 className="animate-spin" size={12}/> : <Trash2 size={12}/>} Delete
                                 </button>
                               </div>
                             </td>
                          </tr>
                        )) : (
                          <tr><td colSpan={5} className="p-24 text-center opacity-20"><Layers className="mx-auto mb-3" size={48}/><p className="text-[10px] font-black uppercase tracking-widest">No Cloud Data Found</p></td></tr>
                        )}
                      </tbody>
                    </table>
                   </div>
                </div>
             </div>
          ) : activeTab !== 'ai-generator' ? (
             <div className="grid grid-cols-12 gap-8">
                <div className="col-span-12 lg:col-span-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/10 h-fit">
                  <h3 className="font-black text-navy uppercase tracking-widest text-[10px] mb-6 flex items-center gap-2 opacity-60">Master Entry</h3>
                  {activeTab === 'faculty' && <form onSubmit={(e) => handleAddResource(e, 'faculty')} className="space-y-4">
                    <Input label="Full Name" placeholder="e.g. Dr. Kamtasingh" value={facultyForm.name} onChange={e => setFacultyForm({...facultyForm, name: e.target.value})} />
                    <Input label="Short Designation" placeholder="e.g. NPD" value={facultyForm.designation} onChange={e => setFacultyForm({...facultyForm, designation: e.target.value})} />
                    <SubmitButton label="Register Faculty" />
                  </form>}
                  {activeTab === 'subject' && <form onSubmit={(e) => handleAddResource(e, 'subject')} className="space-y-4">
                    <Input label="Code" placeholder="e.g. BE03000251" value={subjectForm.code} onChange={e => setSubjectForm({...subjectForm, code: e.target.value})} />
                    <Input label="Title" placeholder="e.g. MATHS1" value={subjectForm.name} onChange={e => setSubjectForm({...subjectForm, name: e.target.value})} />
                    <Select label="Type" value={subjectForm.type} onChange={e => setSubjectForm({...subjectForm, type: e.target.value as any})} options={['Theory', 'Practical']} />
                    <SubmitButton label="Save to Master" />
                  </form>}
                  {activeTab === 'room' && <form onSubmit={(e) => handleAddResource(e, 'room')} className="space-y-4">
                    <Input label="ID/Number" placeholder="e.g. 1001" value={roomForm.number} onChange={e => setRoomForm({...roomForm, number: e.target.value})} />
                    <Select label="Category" value={roomForm.type} onChange={e => setRoomForm({...roomForm, type: e.target.value as any})} options={['Classroom', 'Lab']} />
                    <SubmitButton label="Initialize Resource" />
                  </form>}
                </div>
                <div className="col-span-12 lg:col-span-8 bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/10 overflow-hidden">
                   <div className="p-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                      <h4 className="text-[10px] font-black text-navy/40 uppercase tracking-widest">Active Database</h4>
                      <span className="text-[10px] font-bold text-green-500 uppercase flex items-center gap-1"><div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div> Cloud Sync</span>
                   </div>
                   <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-white text-[9px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100">
                        <tr><th className="p-6">Identity</th><th className="p-6 text-right">Delete</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {(activeTab === 'faculty' ? facultyList : activeTab === 'subject' ? subjectList : roomList).length > 0 ? (activeTab === 'faculty' ? facultyList : activeTab === 'subject' ? subjectList : roomList).map((item:any) => (
                          <tr key={item.id} className="group hover:bg-slate-50 transition-all duration-200">
                             <td className="p-6">
                               <p className="font-bold text-navy text-sm">
                                 {activeTab === 'subject' ? `${item.code} - ${item.name}` : (item.name || item.number)}
                               </p>
                               <p className="text-[10px] font-medium text-slate-400 mt-0.5 uppercase tracking-tighter">{item.designation || item.type || item.subject}</p>
                             </td>
                             <td className="p-6 text-right">
                               <button onClick={() => deleteDoc(doc(db, activeTab === 'faculty' ? 'faculty' : activeTab === 'subject' ? 'subjects' : 'rooms', item.id))} className="text-slate-300 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 transition-all"><Trash2 size={14}/></button>
                             </td>
                          </tr>
                        )) : (
                          <tr><td colSpan={2} className="p-16 text-center opacity-20"><Info className="mx-auto mb-2" size={32}/><p className="text-[10px] font-black uppercase tracking-widest">Database Empty</p></td></tr>
                        )}
                      </tbody>
                    </table>
                   </div>
                </div>
             </div>
          ) : (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 no-print">
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-lg">
                   <div className="flex items-center gap-2 mb-6">
                    <Layout className="text-navy" size={16}/>
                    <h3 className="font-black text-navy uppercase tracking-widest text-[10px] opacity-60">Matrix Meta Data</h3>
                   </div>
                   <div className="space-y-4">
                      <Select label="Dept." value={config.department} onChange={e => setConfig({...config, department: e.target.value})} options={['INFORMATION TECHNOLOGY', 'COMPUTER ENGINEERING', 'CIVIL ENGINEERING']} />
                      <div className="grid grid-cols-2 gap-4">
                        <Select label="Batch" value={config.semester} onChange={e => setConfig({...config, semester: e.target.value})} options={['BE3A', 'BE3B', 'BE5A', 'BE7A']} />
                        <Select label="Term" value={config.division} onChange={e => setConfig({...config, division: e.target.value})} options={['ODD 2025-26', 'EVEN 2025-26']} />
                      </div>
                   </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-lg">
                   <div className="flex items-center gap-2 mb-6">
                    <Settings2 className="text-navy" size={16}/>
                    <h3 className="font-black text-navy uppercase tracking-widest text-[10px] opacity-60">Slot Controls</h3>
                   </div>
                   <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-3">
                        <p className="text-[9px] font-black text-slate-400 uppercase text-center border-b pb-1">Hours</p>
                        <Input label="Day Start" value={config.timeConfig.startTime} onChange={e => setConfig({...config, timeConfig: {...config.timeConfig, startTime: e.target.value}})} />
                        <Input label="Day End" value={config.timeConfig.endTime} onChange={e => setConfig({...config, timeConfig: {...config.timeConfig, endTime: e.target.value}})} />
                      </div>
                      <div className="space-y-3">
                        <p className="text-[9px] font-black text-slate-400 uppercase text-center border-b pb-1">Recess</p>
                        <Input label="From" value={config.timeConfig.lunchStart} onChange={e => setConfig({...config, timeConfig: {...config.timeConfig, lunchStart: e.target.value}})} />
                        <Input label="To" value={config.timeConfig.lunchEnd} onChange={e => setConfig({...config, timeConfig: {...config.timeConfig, lunchEnd: e.target.value}})} />
                      </div>
                      <div className="space-y-3">
                        <p className="text-[9px] font-black text-slate-400 uppercase text-center border-b pb-1">Break</p>
                        <Input label="From" value={config.timeConfig.refreshStart} onChange={e => setConfig({...config, timeConfig: {...config.timeConfig, refreshStart: e.target.value}})} />
                        <Input label="To" value={config.timeConfig.refreshEnd} onChange={e => setConfig({...config, timeConfig: {...config.timeConfig, refreshEnd: e.target.value}})} />
                      </div>
                   </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-8 no-print">
                <div className="col-span-12 lg:col-span-5 bg-navy p-8 rounded-[2rem] shadow-xl text-white">
                   <h3 className="font-black text-white uppercase tracking-widest text-xs mb-8 flex items-center gap-3"><ListPlus className="text-cyan"/> Workload Mapping</h3>
                   <div className="space-y-6">
                      <SearchableSelect 
                        label="Personnel" 
                        placeholder="Search Faculty..." 
                        value={assignmentForm.facultyName} 
                        options={facultyList.map(f => f.name)} 
                        onChange={(name) => {
                          const f = facultyList.find(fac => fac.name === name);
                          setAssignmentForm({ ...assignmentForm, facultyName: name, facultyId: f?.id || '' });
                        }} 
                      />
                      <SearchableSelect 
                        label="Course" 
                        placeholder="Search Subject Code or Name..." 
                        value={assignmentForm.subjectName} 
                        options={subjectList.map(s => `${s.code} - ${s.name}`)} 
                        onChange={(name) => {
                          const s = subjectList.find(sub => `${sub.code} - ${sub.name}` === name);
                          setAssignmentForm({ ...assignmentForm, subjectName: name, subjectId: s?.id || '' });
                        }} 
                      />
                      <div className="grid grid-cols-2 gap-4 items-end">
                        <Input label="Hrs/Week" type="number" value={assignmentForm.hours} onChange={e => setAssignmentForm({...assignmentForm, hours: parseInt(e.target.value)})} />
                        <label className="flex items-center gap-3 p-3.5 bg-white/5 rounded-xl cursor-pointer hover:bg-white/10 border border-white/5 h-12 transition-all">
                             <input type="checkbox" checked={assignmentForm.isLab} onChange={e => setAssignmentForm({...assignmentForm, isLab: e.target.checked})} className="w-4 h-4 accent-cyan cursor-pointer" />
                             <span className="text-[10px] font-black uppercase text-white/60 select-none">Lab/Practical</span>
                        </label>
                      </div>
                      <button onClick={handleAddAssignment} className="w-full py-4 bg-cyan text-navy font-black rounded-xl hover:opacity-90 shadow-lg shadow-cyan/10 flex items-center justify-center gap-2 transition-all uppercase text-[10px] tracking-widest">
                        Queue Distribution <ArrowRight size={14}/>
                      </button>
                   </div>
                </div>

                <div className="col-span-12 lg:col-span-7 flex flex-col gap-6">
                  <div className="bg-white rounded-[2rem] border border-slate-200 shadow-xl overflow-hidden flex flex-col flex-1">
                     <div className="p-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                       <h3 className="text-[10px] font-black text-navy uppercase tracking-widest flex items-center gap-2"><Calendar size={14} className="text-cyan"/> Mapping Queue</h3>
                       <span className="bg-navy text-cyan px-3 py-1 rounded-full text-[9px] font-black tracking-widest">{assignments.length} BLOCKS</span>
                     </div>
                     <div className="flex-1 max-h-[350px] overflow-y-auto">
                        {assignments.length > 0 ? assignments.map(a => (
                          <div key={a.id} className="p-4 border-b border-slate-50 hover:bg-slate-50 flex justify-between items-center group">
                            <div>
                              <p className="font-black text-navy text-xs uppercase">{a.subjectName}</p>
                              <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5 tracking-tight">{a.facultyName} • {a.weeklyHours}h {a.isLab ? '• LAB' : '• THEORY'}</p>
                            </div>
                            <button onClick={() => deleteAssignment(a.id)} className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"><Trash2 size={14}/></button>
                          </div>
                        )) : (
                          <div className="py-24 text-center opacity-20"><ListPlus className="mx-auto mb-3" size={48}/><p className="text-[10px] font-black uppercase tracking-widest">Queue Empty</p></div>
                        )}
                     </div>
                  </div>
                  
                  <button onClick={triggerAIGeneration} disabled={isGenerating || assignments.length === 0} className="w-full py-6 bg-white border-4 border-cyan rounded-[2rem] shadow-xl hover:bg-cyan hover:text-navy transition-all group disabled:opacity-50">
                      <div className="flex items-center justify-center gap-4 text-cyan group-hover:text-navy">
                        {isGenerating ? <Loader2 className="animate-spin" size={28}/> : <Cpu size={28}/>}
                        <div className="text-left leading-none">
                           <p className="font-black text-lg uppercase tracking-tight italic">{isGenerating ? 'Mapping Grid...' : 'Run Optimization'}</p>
                           <p className="text-[8px] font-black uppercase tracking-[0.3em] opacity-60">Conflict-Free Hourly Distribution</p>
                        </div>
                      </div>
                  </button>
                </div>
              </div>

              {timetable.length > 0 && (
                <div className="space-y-6">
                  <div className="flex justify-between items-end no-print">
                    <div>
                      <h3 className="text-lg font-black text-navy uppercase tracking-tight italic">LDCE Matrix</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Optimized for {config.semester} ({config.department})</p>
                    </div>
                    <div className="flex gap-3">
                      <button onClick={finalizeSchedule} disabled={isSaving} className="px-6 py-3 bg-green-500 text-white font-black rounded-xl shadow-lg shadow-green-100 flex items-center gap-2 hover:bg-green-600 transition-all text-[10px] tracking-widest uppercase">
                        {isSaving ? <Loader2 className="animate-spin" size={14} /> : <Save size={14}/>} Finalize Cloud
                      </button>
                      <button onClick={() => downloadPDF()} disabled={isExporting} className="px-6 py-3 bg-navy text-white font-black rounded-xl shadow-lg shadow-navy/10 flex items-center gap-2 hover:opacity-90 transition-all text-[10px] tracking-widest uppercase">
                        {isExporting ? <Loader2 className="animate-spin" size={14} /> : <Download size={14}/>} Export PDF
                      </button>
                    </div>
                  </div>
                  
                  <TimetableGrid targetRef={timetableRef} config={config} timetable={timetable} uniqueTimeSlots={uniqueTimeSlots} />
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

const NavItem: React.FC<{ icon: React.ReactNode, label: string, active: boolean, onClick: () => void }> = ({ icon, label, active, onClick }) => (
  <button onClick={onClick} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${active ? 'bg-cyan text-navy font-black shadow-lg shadow-cyan/20 translate-x-1' : 'text-white/40 hover:bg-white/5 hover:text-white'}`}>
    <span className={active ? 'text-navy' : 'text-cyan/60'}>{icon}</span>
    <span className="text-[10px] uppercase tracking-widest font-black">{label}</span>
  </button>
);

const Input: React.FC<{ label: string, placeholder?: string, type?: string, value: string | number, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }> = ({ label, placeholder, type = 'text', value, onChange }) => (
  <div className="space-y-1.5">
    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block px-1">{label}</label>
    <input type={type} placeholder={placeholder} value={value} onChange={onChange} className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-cyan focus:bg-white outline-none transition-all font-bold text-navy text-[12px] placeholder:text-slate-300 shadow-sm" />
  </div>
);

const Select: React.FC<{ label: string, value: string, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void, options: string[] }> = ({ label, value, onChange, options }) => (
  <div className="space-y-1.5">
    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block px-1">{label}</label>
    <select value={value} onChange={onChange} className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-cyan focus:bg-white outline-none transition-all appearance-none cursor-pointer font-bold text-navy text-[12px] shadow-sm">
      <option value="" disabled>Choose {label}</option>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);

const SearchableSelect: React.FC<{ label: string, placeholder: string, value: string, options: string[], onChange: (val: string) => void }> = ({ label, placeholder, value, options, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState(value);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchTerm(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt => 
    opt.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-1.5 relative" ref={dropdownRef}>
      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block px-1">{label}</label>
      <div className="relative">
        <input 
          type="text" 
          placeholder={placeholder} 
          value={searchTerm} 
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            onChange(e.target.value);
            setIsOpen(true);
          }}
          className="w-full px-4 py-3 pr-10 rounded-xl bg-white/5 border border-white/10 focus:border-cyan focus:bg-white/10 outline-none transition-all font-bold text-white text-[12px] placeholder:text-white/20 shadow-sm"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-white/40">
           {isOpen ? <ChevronDown size={14} className="rotate-180 transition-transform" /> : <Search size={14} />}
        </div>
      </div>
      
      {isOpen && filteredOptions.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden max-h-48 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
          {filteredOptions.map((opt, i) => (
            <button
              key={i}
              type="button"
              className="w-full text-left px-4 py-2.5 text-[11px] font-bold text-navy hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0"
              onClick={() => {
                setSearchTerm(opt);
                onChange(opt);
                setIsOpen(false);
              }}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const SubmitButton: React.FC<{ label: string }> = ({ label }) => (
  <button type="submit" className="w-full py-4 bg-navy text-cyan font-black rounded-xl hover:opacity-95 shadow-xl transition-all uppercase tracking-[0.2em] text-[10px] mt-4 border border-navy/20">{label}</button>
);

export default App;