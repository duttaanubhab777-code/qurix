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
        className={`w-full rounded-2xl border border-line-strong bg-surface pl-4 pr-12 py-3 text-[15px] text-fg placeholder:text-subtle outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary/25 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg transition-colors"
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
