import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Frame — A little space for your ideas",
  description:
    "A quiet space to write in Markdown and give every idea its own frame.",
};

const themeScript = `(function(){try{var d=JSON.parse(localStorage.getItem('frame.workspace')||'null');var t=d&&d.theme;document.documentElement.dataset.theme=t==='light'||t==='dark'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}})()`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
