import { Calculator } from "lucide-react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";

export default async function LoginPage() {
  const [user, branding] = await Promise.all([
    getCurrentUser(),
    getBrandingSettings(),
  ]);

  if (user) {
    redirect("/");
  }

  return (
    <main
      className="flex min-h-screen items-center justify-center p-4"
      style={{
        background: `linear-gradient(135deg, ${branding.loginBgFrom}, ${branding.loginBgTo})`,
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-8 shadow-2xl">
        <div className="mb-7 flex items-center gap-3">
          {branding.logoDataUrl ? (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoDataUrl}
                alt={`Logomarca ${branding.companyName}`}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: branding.primaryColor }}
            >
              <Calculator className="h-6 w-6" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-900">
              {branding.companyName}
            </h1>
            <p className="truncate text-xs font-medium text-slate-500">
              {branding.companySubtitle}
            </p>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Acesse sua conta
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Informe suas credenciais para gerenciar produtos, plataformas e
            permissões.
          </p>
        </div>

        <LoginForm />

        {process.env.NODE_ENV !== "production" ? (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-700">
              Acesso inicial (seed de desenvolvimento):
            </p>
            <p className="mt-1 font-mono">
              admin@precificacao.local / Admin@123
            </p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
