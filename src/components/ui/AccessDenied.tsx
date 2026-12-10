import { ShieldAlert } from "lucide-react";
import Link from "next/link";

interface AccessDeniedProps {
  title?: string;
  description?: string;
}

export function AccessDenied({
  title = "Acesso não autorizado",
  description = "Seu perfil atual não possui permissão para visualizar este módulo. Solicite ajuste ao administrador caso precise de acesso.",
}: AccessDeniedProps) {
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          Voltar ao Dashboard
        </Link>
      </div>
    </div>
  );
}
