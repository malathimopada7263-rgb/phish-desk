import { ShieldCheck, LogIn } from 'lucide-react';

interface AuthGateProps {
  title: string;
  description: string;
  onSignIn: () => void;
  signingIn?: boolean;
}

export function AuthGate({ title, description, onSignIn, signingIn }: AuthGateProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
      <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 mb-3">
          <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
          Campus account required
        </div>
        <h2 className="text-2xl font-semibold text-slate-900 tracking-tight headline-balance mb-3">{title}</h2>
        <p className="text-sm text-slate-600 leading-relaxed max-w-xl mb-6">{description}</p>
        <div>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
      <div className="lg:col-span-5 relative min-h-[220px] bg-slate-100">
        <img
          src="/src/assets/images/reviewer_briefing_1797662287384.jpg"
          alt="Campus safety desk reviewing reports"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/30 via-transparent to-transparent pointer-events-none" />
      </div>
    </div>
  );
}
