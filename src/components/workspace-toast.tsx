"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const ToastContainer = createContext<HTMLDivElement | null>(null);

export function WorkspaceToasts({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return <ToastContainer.Provider value={container}>
    {children}
    <div className="toast-stack" ref={setContainer} />
  </ToastContainer.Provider>;
}

export function WorkspaceToast({ children, className, role = "status" }: {
  children: ReactNode;
  className: string;
  role?: "status" | "alert";
}) {
  const container = useContext(ToastContainer);
  return container ? createPortal(<div className={className} role={role}>{children}</div>, container) : null;
}
