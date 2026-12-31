import "./preview.css";
export const metadata = { title: "KataGrowth Preview", robots: { index: false, follow: false } };
export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
