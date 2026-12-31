import "./theme.css";
export const metadata = { title: "KetickXGuard | ERP" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body>{children}</body>
    </html>
  );
}
