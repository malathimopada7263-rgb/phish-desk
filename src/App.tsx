import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Link2,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { seedSampleCampusData } from './lib/seedData';
import type { LinkCluster, NavSection, PublicAlert, ScamReport } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AlertBoard } from './components/AlertBoard';
import { SubmitReport } from './components/SubmitReport';
import { MyReports } from './components/MyReports';
import { LinkClusters } from './components/LinkClusters';
import { ReviewQueue } from './components/ReviewQueue';
import { TrendsDashboard } from './components/TrendsDashboard';
import { AwarenessQuiz } from './components/AwarenessQuiz';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof ShieldAlert;
  reviewerOnly?: boolean;
}> = [
  { id: 'alerts', label: 'Alert Board', icon: ShieldAlert },
  { id: 'submit', label: 'Report Message', icon: Plus },
  { id: 'my-reports', label: 'My Reports', icon: FileText },
  { id: 'clusters', label: 'Link Clusters', icon: Link2 },
  { id: 'trends', label: 'Trends', icon: BarChart3 },
  { id: 'quiz', label: 'Awareness Quiz', icon: GraduationCap },
  { id: 'review', label: 'Review Queue', icon: ClipboardCheck, reviewerOnly: true },
];

const SECTION_TITLES: Record<NavSection, string> = {
  alerts: 'Alert Board',
  submit: 'Report Message',
  'my-reports': 'My Reports',
  clusters: 'Link Clusters',
  trends: 'Trends',
  quiz: 'Awareness Quiz',
  review: 'Review Queue',
};

function PhishDeskApp() {
  const [section, setSection] = useState<NavSection>('alerts');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusClusterId, setFocusClusterId] = useState<string | null>(null);

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // Firestore data state
  const [publicAlerts, setPublicAlerts] = useState<PublicAlert[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [clusters, setClusters] = useState<LinkCluster[]>([]);
  const [myReports, setMyReports] = useState<ScamReport[]>([]);
  const [allReports, setAllReports] = useState<ScamReport[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Startup connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Auth listener + admin marker check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        if (nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
          setIsAdmin(true);
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
            setIsAdmin(adminSnap.exists());
          } catch {
            setIsAdmin(false);
          }
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe to published Public Alerts (zero PII; available to all visitors)
  useEffect(() => {
    const path = 'publicAlerts';
    const q = query(collection(db, path), where('isPublished', '==', true), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ ...(d.data() as PublicAlert), alertId: d.id }))
          .sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
        setPublicAlerts(docs);
        setAlertsLoading(false);
      },
      (err) => {
        setAlertsLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, []);

  // Subscribe to Link Clusters (public for students/visitors; full view for admins)
  useEffect(() => {
    if (!authReady) return;
    const path = 'linkClusters';
    const q = isAdmin
      ? query(collection(db, path), limit(60))
      : query(collection(db, path), where('isPublic', '==', true), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ ...(d.data() as LinkCluster), clusterId: d.id }))
          .sort((a, b) => (b.reportCount || 0) - (a.reportCount || 0));
        setClusters(docs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, isAdmin]);

  // Subscribe to current user's submitted reports
  const uid = user?.uid || null;
  useEffect(() => {
    if (!authReady || !uid) {
      setMyReports([]);
      return;
    }
    const path = 'reports';
    const q = query(collection(db, path), where('reporterId', '==', uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ ...(d.data() as Omit<ScamReport, 'id'>), id: d.id }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setMyReports(docs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Subscribe to all reports ONLY when signed in as verified reviewer/admin
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) {
      setAllReports([]);
      return;
    }
    const path = 'reports';
    const q = query(collection(db, path), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ ...(d.data() as Omit<ScamReport, 'id'>), id: d.id }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setAllReports(docs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, uid, isAdmin]);

  const pendingReviewCount = useMemo(
    () => allReports.filter((r) => r.verdict === 'pending' || r.status !== 'resolved').length,
    [allReports]
  );

  async function handleSignIn() {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was canceled or blocked.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    if (section === 'review') setSection('alerts');
  }

  async function handleDeleteReport(reportId: string) {
    try {
      await deleteDoc(doc(db, 'reports', reportId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reports/${reportId}`);
    }
  }

  async function handleSeedSample() {
    if (!user || !isAdmin) return;
    setSeeding(true);
    try {
      await seedSampleCampusData(user.uid, user.displayName || 'Campus Reviewer');
    } finally {
      setSeeding(false);
    }
  }

  function navigate(target: NavSection) {
    setSection(target);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 shrink-0">
        <div className="w-7 h-7 rounded-md bg-slate-900 flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4 text-white" />
        </div>
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          PhishDesk
        </span>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.filter((item) => !item.reviewerOnly || isAdmin).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'review' && pendingReviewCount > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    active ? 'text-slate-200' : 'text-red-700 font-semibold'
                  }`}
                >
                  {pendingReviewCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-slate-200 shrink-0 space-y-3">
        {authError && (
          <p className="text-[11px] text-red-700 leading-snug">{authError}</p>
        )}
        {user ? (
          <div className="space-y-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Student'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
              {isAdmin && (
                <div className="text-[11px] font-medium text-[#1d4ed8] mt-0.5">Campus reviewer</div>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] bg-white border-r border-slate-200 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[260px] max-w-[82vw] h-full bg-white border-r border-slate-200 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">PhishDesk</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {SECTION_TITLES[section]}
              </span>
            </div>
          </div>

          {section !== 'submit' && (
            <button
              type="button"
              onClick={() => navigate('submit')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Report message
            </button>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {section === 'alerts' && (
            <AlertBoard
              alerts={publicAlerts}
              loading={alertsLoading}
              isAdmin={isAdmin}
              onSeedSample={handleSeedSample}
              seeding={seeding}
              onStartReport={() => navigate('submit')}
              onOpenCluster={(cid) => {
                setFocusClusterId(cid);
                navigate('clusters');
              }}
            />
          )}

          {section === 'submit' && (
            <SubmitReport
              user={
                user
                  ? {
                      uid: user.uid,
                      displayName: user.displayName,
                      email: user.email,
                      emailVerified: user.emailVerified,
                    }
                  : null
              }
              onSignIn={handleSignIn}
              onSubmitted={() => {
                // Keep confirmation visible; user can navigate to My Reports directly
              }}
            />
          )}

          {section === 'my-reports' && (
            <MyReports
              reports={myReports}
              signedIn={Boolean(user)}
              onSignIn={handleSignIn}
              signingIn={signingIn}
              onDeleteReport={handleDeleteReport}
              onStartReport={() => navigate('submit')}
            />
          )}

          {section === 'clusters' && (
            <LinkClusters
              clusters={clusters}
              myReports={isAdmin ? allReports : myReports}
              isAdmin={isAdmin}
              focusClusterId={focusClusterId}
              onClearFocus={() => setFocusClusterId(null)}
              onStartReport={() => navigate('submit')}
            />
          )}

          {section === 'trends' && (
            <TrendsDashboard
              alerts={publicAlerts}
              clusters={clusters}
              onStartReport={() => navigate('submit')}
            />
          )}

          {section === 'quiz' && (
            <AwarenessQuiz
              user={user ? { uid: user.uid, emailVerified: user.emailVerified } : null}
            />
          )}

          {section === 'review' && (
            <ReviewQueue
              reports={allReports}
              isAdmin={isAdmin}
              adminUid={user?.uid || null}
              signedIn={Boolean(user)}
              onSignIn={handleSignIn}
              signingIn={signingIn}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PhishDeskApp />
    </ErrorBoundary>
  );
}
