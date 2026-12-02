import React, { useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { CheckCircle2, Loader2, AlertTriangle } from 'lucide-react';
import { auth, db, isFirebaseConfigured } from './firebase';
import AuthScreen from './components/AuthScreen';
import Navbar from './components/Navbar';
import Dashboard from './components/Dashboard';
import FacialScanner from './components/FacialScanner';
import AttendanceReport from './components/AttendanceReport';
import EmployeeManager from './components/EmployeeManager';
import NewTrainingModal from './components/NewTrainingModal';

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [companyProfile, setCompanyProfile] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [employeesLoaded, setEmployeesLoaded] = useState(false);
  const [rawTrainings, setRawTrainings] = useState([]);
  const [attendances, setAttendances] = useState([]);
  const [syncError, setSyncError] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [activeTab, setActiveTab] = useState('employees');
  const [isNewTrainingOpen, setIsNewTrainingOpen] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      if (!currentUser) {
        setCompanyProfile(null);
        setEmployees([]);
        setEmployeesLoaded(false);
        setRawTrainings([]);
        setAttendances([]);
        setSyncError('');
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !db || !user) return;

    let cancelled = false;
    const userDocRef = doc(db, 'users', user.uid);

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists() && !cancelled) {
          const now = new Date().toISOString();
          const firstName = user.displayName ? user.displayName.split(' ')[0] : '';
          await setDoc(userDocRef, {
            uid: user.uid,
            companyName: (firstName ? `Empresa de ${firstName}` : 'Minha Empresa').slice(0, 120),
            ownerName: (user.displayName || 'Instrutor').slice(0, 120),
            email: (user.email || '').slice(0, 254),
            role: 'Administrador / Instrutor',
            createdAt: now,
            updatedAt: now,
          });
        }
      } catch (err) {
        console.error('Erro ao verificar perfil da empresa:', err);
      }
    };

    ensureProfile();

    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          setCompanyProfile(snap.data());
        }
      },
      (err) => {
        console.error('Erro no listener de perfil:', err);
      }
    );

    const unsubEmployees = onSnapshot(
      collection(db, 'users', user.uid, 'employees'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.registeredAt || '').localeCompare(a.registeredAt || ''));
        setEmployees(list);
        setEmployeesLoaded(true);
        setSyncError('');
      },
      (err) => {
        console.error('Erro ao sincronizar colaboradores:', err);
        setSyncError('Erro ao sincronizar colaboradores com a nuvem.');
      }
    );

    const unsubTrainings = onSnapshot(
      collection(db, 'users', user.uid, 'trainings'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setRawTrainings(list);
        setSyncError('');
      },
      (err) => {
        console.error('Erro ao sincronizar turmas:', err);
        setSyncError('Erro ao sincronizar turmas com a nuvem.');
      }
    );

    const unsubAttendances = onSnapshot(
      collection(db, 'users', user.uid, 'attendances'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.registeredAt || '').localeCompare(a.registeredAt || ''));
        setAttendances(list);
        setSyncError('');
      },
      (err) => {
        console.error('Erro ao sincronizar presenças:', err);
        setSyncError('Erro ao sincronizar presenças com a nuvem.');
      }
    );

    return () => {
      cancelled = true;
      setEmployeesLoaded(false);
      unsubProfile();
      unsubEmployees();
      unsubTrainings();
      unsubAttendances();
    };
  }, [user]);

  // Limpa presenças órfãs no Firestore caso um colaborador já tenha sido excluído
  useEffect(() => {
    if (!user || !db || !employeesLoaded || attendances.length === 0) return;
    const activeIds = new Set(employees.map((e) => e.id));
    const orphans = attendances.filter((a) => !activeIds.has(a.employeeId));
    if (orphans.length === 0) return;

    Promise.allSettled(
      orphans.map((att) => deleteDoc(doc(db, 'users', user.uid, 'attendances', att.id)))
    ).catch(() => {});
  }, [user, employees, employeesLoaded, attendances]);

  const trainings = useMemo(() => {
    const activeEmployeeMap = new Map(employees.map((e) => [e.id, e]));
    return rawTrainings.map((trn) => ({
      ...trn,
      attendees: attendances
        .filter((a) => a.trainingId === trn.id && activeEmployeeMap.has(a.employeeId))
        .map((a) => {
          const emp = activeEmployeeMap.get(a.employeeId);
          return {
            ...a,
            name: emp.name || a.name,
            matricula: emp.matricula || a.matricula,
            cpf: emp.cpf || a.cpf,
          };
        }),
    }));
  }, [rawTrainings, attendances, employees]);

  const handleRegisterAttendance = async (trainingId, record) => {
    if (!db || !user || !trainingId || !record?.employeeId) return;
    const attendanceId = `${trainingId}__${record.employeeId}`;
    const payload = {
      trainingId: String(trainingId).slice(0, 120),
      employeeId: String(record.employeeId).slice(0, 120),
      name: String(record.name || 'Colaborador').slice(0, 120),
      cpf: String(record.cpf || '000.000.000-00').slice(0, 25),
      matricula: String(record.matricula || 'SEM-MAT').slice(0, 60),
      registeredAt: String(record.registeredAt || new Date().toISOString()).slice(0, 40),
      method: String(record.method || 'Reconhecimento Facial').slice(0, 80),
      confidence: String(record.confidence || 'Validado').slice(0, 40),
      capturedPhoto: String(record.capturedPhoto || '').slice(0, 400000),
    };

    try {
      await setDoc(doc(db, 'users', user.uid, 'attendances', attendanceId), payload);
    } catch (err) {
      console.error('Erro ao salvar presença no Firestore:', err);
      alert('Não foi possível salvar a presença. Tente novamente.');
    }
  };

  const handleAddTraining = async (newTrn) => {
    if (!db || !user) return;
    const docId = String(newTrn.id || `trn_${Date.now()}`).slice(0, 120);
    const validStatuses = ['em_andamento', 'concluido', 'agendado'];
    const status = validStatuses.includes(newTrn.status) ? newTrn.status : 'em_andamento';

    const payload = {
      title: String(newTrn.title || 'Treinamento').slice(0, 160),
      code: String(newTrn.code || `TRN-${Math.floor(1000 + Math.random() * 9000)}`).slice(0, 60),
      instructor: String(newTrn.instructor || companyProfile?.ownerName || 'Instrutor').slice(0, 120),
      date: String(newTrn.date || new Date().toISOString().split('T')[0]).slice(0, 20),
      startTime: String(newTrn.startTime || '08:00').slice(0, 10),
      duration: String(newTrn.duration || '4 horas').slice(0, 40),
      location: String(newTrn.location || 'Sala 01').slice(0, 120),
      category: String(newTrn.category || 'Segurança do Trabalho (NR)').slice(0, 80),
      description: String(newTrn.description || '').slice(0, 500),
      status,
      createdAt: new Date().toISOString().slice(0, 40),
    };

    try {
      await setDoc(doc(db, 'users', user.uid, 'trainings', docId), payload);
      setActiveTab('scanner');
    } catch (err) {
      console.error('Erro ao criar turma no Firestore:', err);
      alert('Não foi possível criar a turma. Tente novamente.');
    }
  };

  const handleAddEmployee = async (newEmp) => {
    if (!db || !user) return;
    const byId = employees.find((e) => e.id === newEmp.id);
    const byMatricula = newEmp.matricula
      ? employees.find((e) => e.matricula === newEmp.matricula)
      : null;
    const existing = byId || byMatricula;
    const docId = existing ? existing.id : String(newEmp.id || `emp_${Date.now()}`).slice(0, 120);
    const now = new Date().toISOString().slice(0, 40);

    const payload = {
      name: String(newEmp.name || 'Colaborador').slice(0, 120),
      matricula: String(newEmp.matricula || `COLAB-${Date.now()}`).slice(0, 60),
      cpf: String(newEmp.cpf || '000.000.000-00').slice(0, 25),
      role: String(newEmp.role || 'Colaborador').slice(0, 80),
      department: String(newEmp.department || 'Geral').slice(0, 80),
      photo: String(newEmp.photo || '').slice(0, 400000),
      biometricStatus: String(newEmp.biometricStatus || 'VALIDATED').slice(0, 30),
      registeredAt: String(existing?.registeredAt || newEmp.registeredAt || now).slice(0, 40),
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'users', user.uid, 'employees', docId), payload);
    } catch (err) {
      console.error('Erro ao salvar colaborador no Firestore:', err);
      alert('Não foi possível salvar o colaborador na nuvem. Tente novamente.');
    }
  };

  const handleDeleteEmployee = async (empId) => {
    if (!db || !user || !empId) return;
    try {
      const relatedAttendances = attendances.filter((a) => a.employeeId === empId);
      await Promise.all([
        deleteDoc(doc(db, 'users', user.uid, 'employees', empId)),
        ...relatedAttendances.map((att) =>
          deleteDoc(doc(db, 'users', user.uid, 'attendances', att.id))
        ),
      ]);
    } catch (err) {
      console.error('Erro ao excluir colaborador:', err);
      alert('Não foi possível excluir o colaborador. Tente novamente.');
    }
  };

  const handleUpdateCompanyName = async (newCompanyName) => {
    if (!db || !user || !newCompanyName?.trim()) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        companyName: newCompanyName.trim().slice(0, 120),
        updatedAt: new Date().toISOString().slice(0, 40),
      });
    } catch (err) {
      console.error('Erro ao atualizar nome da empresa:', err);
      alert('Não foi possível atualizar o nome da empresa.');
    }
  };

  const handleLogout = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Erro ao sair:', err);
    }
  };

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-screen bg-[#161130] flex items-center justify-center p-6 text-white">
        <div className="max-w-md w-full bg-[#1f1842] border border-violet-500/40 rounded-3xl p-6 text-center space-y-3 shadow-2xl">
          <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-lg font-bold">Configuração do Firebase Pendente</h1>
          <p className="text-xs text-violet-200 leading-relaxed">
            As variáveis <code className="bg-black/40 px-1.5 py-0.5 rounded">VITE_FIREBASE_*</code> não foram
            encontradas neste ambiente. Adicione-as nas configurações para conectar autenticação e banco em nuvem.
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#161130] flex flex-col items-center justify-center p-6 text-white gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-violet-600 via-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-violet-600/40 border border-violet-400/30">
          <CheckCircle2 className="w-7 h-7 text-white stroke-[2.5]" />
        </div>
        <div className="flex items-center gap-2 text-sm font-bold text-violet-200">
          <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
          <span>Conectando ao RegisON...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenNewTraining={() => setIsNewTrainingOpen(true)}
        user={user}
        companyProfile={companyProfile}
        isOnline={isOnline}
        onLogout={handleLogout}
        onUpdateCompanyName={handleUpdateCompanyName}
      />

      {syncError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-3">
          <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium rounded-xl px-4 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{syncError}</span>
          </div>
        </div>
      )}

      <main className="flex-1 pb-24 md:pb-6">
        {activeTab === 'employees' && (
          <EmployeeManager
            employees={employees}
            onAddEmployee={handleAddEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onNavigateToScanner={() => setActiveTab('scanner')}
          />
        )}

        {activeTab === 'dashboard' && (
          <Dashboard
            trainings={trainings}
            employees={employees}
            setActiveTab={setActiveTab}
            onOpenNewTraining={() => setIsNewTrainingOpen(true)}
          />
        )}

        {activeTab === 'scanner' && (
          <FacialScanner
            trainings={trainings}
            employees={employees}
            onRegisterAttendance={handleRegisterAttendance}
            onNavigateToEmployees={() => setActiveTab('employees')}
          />
        )}

        {activeTab === 'reports' && (
          <AttendanceReport trainings={trainings} companyProfile={companyProfile} />
        )}
      </main>

      {/* Footer */}
      <footer className="print:hidden border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            <strong>RegisON</strong> • Registro Digital de Presença por Reconhecimento Facial
          </p>
          <p className="text-[11px] text-slate-400">Conforme diretrizes das NRs e LGPD</p>
        </div>
      </footer>

      {/* Modal */}
      <NewTrainingModal
        isOpen={isNewTrainingOpen}
        onClose={() => setIsNewTrainingOpen(false)}
        onAddTraining={handleAddTraining}
      />
    </div>
  );
}
