import type { InputHTMLAttributes } from "react";
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`kg-input min-w-0 ${props.className ?? ""}`} />;
}
