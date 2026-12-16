import type { SelectHTMLAttributes } from "react";
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`kg-input min-w-0 ${props.className ?? ""}`} />;
}
