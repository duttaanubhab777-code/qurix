import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "./Icons.jsx";

export default function PasswordInput({
  value,
  onChange,
  placeholder = "Enter password",
  required = false,
  minLength,
  autoComplete,
  id,
  name,
  className = "",
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={`w-full rounded-2xl border border-slate-300 bg-white pl-4 pr-12 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-[#0B1A4A] transition-colors"
      >
        {visible ? (
          <EyeOffIcon className="h-5 w-5" />
        ) : (
          <EyeIcon className="h-5 w-5" />
        )}
      </button>
    </div>
  );
}
