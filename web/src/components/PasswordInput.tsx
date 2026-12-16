import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { INPUT_CLASS } from "./ui";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

/**
 * Champ mot de passe avec bascule afficher/masquer.
 * Le bouton est de type `button` : il ne soumet jamais le formulaire, et il est
 * placé hors du `<label>` par `PasswordField` pour rester un contrôle valide.
 */
export function PasswordInput({ className = "", ...props }: InputProps) {
  const [visible, setVisible] = useState(false);
  const label = visible ? "Masquer le mot de passe" : "Afficher le mot de passe";

  return (
    <span className="relative block">
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`${INPUT_CLASS} pr-12 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={label}
        aria-pressed={visible}
        aria-controls={props.id}
        title={label}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-2xl text-ink-400 transition hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
  );
}

export function PasswordField({
  id,
  label,
  hint,
  error,
  required,
  ...props
}: InputProps & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-center gap-1 text-sm font-medium text-ink-700">
        {label}
        {required ? <span className="text-rose-600">*</span> : null}
      </label>
      <PasswordInput id={id} required={required} {...props} />
      {error ? (
        <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-ink-500">{hint}</span>
      ) : null}
    </div>
  );
}
