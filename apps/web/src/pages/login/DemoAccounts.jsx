import Button from '../../components/ui/Button.jsx';

const PASSWORD = 'demo123';

const ACCOUNTS = [
  { login: 'contractor1', label: 'Contractor' },
  { login: 'engineer1', label: 'Engineer 1' },
  { login: 'engineer2', label: 'Engineer 2' },
  { login: 'pm', label: 'Project manager' },
  { login: 'admin', label: 'Admin' },
];

/**
 * One-click logins of the demo data.
 * @param {{ disabled: boolean, onLogin: (email: string, password: string) => void }} props
 */
export default function DemoAccounts({ disabled, onLogin }) {
  return (
    <section
      aria-labelledby="demo-accounts"
      className="mt-6 rounded-lg border border-slate-200 bg-white p-5"
    >
      <h2 id="demo-accounts" className="text-sm font-semibold">
        Demo accounts
      </h2>
      <p className="mt-1 text-sm text-slate-600">Log in with one click to look around.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ACCOUNTS.map(({ login, label }) => (
          <Button
            key={login}
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => onLogin(`${login}@demo.com`, PASSWORD)}
          >
            {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
