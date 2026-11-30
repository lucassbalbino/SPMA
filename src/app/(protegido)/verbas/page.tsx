// /verbas - tela de verbas (gestao-de-verbas, AD-046).
//
// A verba deixou de nascer junto do GO: é aqui que AM/GT a criam, para
// qualquer GO, quantas forem precisas (1 GO : N verbas). GO e VO veem as do
// próprio escopo, só para leitura. VT e AL não leem verba (`podeLerVerba`).
//
// Server Component: a lista sai de `listarVerbasDoEscopo`, a mesma consulta
// de GET /api/verbas, então a tela e a API não divergem no escopo nem no
// saldo. Esconder ou mostrar partes da tela é conveniência: as rotas
// reavaliam a permissão a cada request (AD-033).
import { podeGerenciarVerba, podeLerVerba, requireSession } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { listarVerbasDoEscopo } from "@/lib/verba/consulta";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ExportarVerbas } from "./ExportarVerbas";
import { ListaVerbas, type VerbaDaTela } from "./ListaVerbas";
import { NovaVerbaForm } from "./NovaVerbaForm";

export default async function VerbasPage() {
  const { usuario } = await requireSession();

  if (!podeLerVerba(usuario.tipo)) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Recursos</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Seu perfil não tem acesso a recursos.</p>
        </CardContent>
      </Card>
    );
  }

  const verbas: VerbaDaTela[] = (await listarVerbasDoEscopo(usuario)).map((verba) => ({
    cdVerba: verba.cdVerba,
    cdOfertante: verba.cdOfertante,
    nomeOfertante: verba.nomeOfertante,
    dsVerba: verba.dsVerba,
    vlVerba: verba.vlVerba.toNumber(),
    saldoDisponivel: verba.saldoDisponivel.toNumber(),
    // `DT_Verba` é DATE: meia-noite UTC, então o recorte ISO é o dia.
    dtVerba: verba.dtVerba ? verba.dtVerba.toISOString().slice(0, 10) : null,
  }));

  // AM/GT criam verba para qualquer GO (REQ-OV-08), inclusive os que ainda
  // não concluíram o onboarding organizacional - é justamente para o GO
  // recém-criado que a primeira verba nasce (spec.md, Assumptions).
  const gerencia = podeGerenciarVerba(usuario.tipo);
  const gos = gerencia
    ? await prisma.usuario.findMany({
        where: { tipo: "GO" },
        select: { documento: true, nome: true },
        orderBy: { nome: "asc" },
      })
    : [];

  return (
    <div className="flex w-full flex-col gap-6">
      {gerencia && (
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Novo recurso</CardTitle>
          </CardHeader>
          <CardContent>
            <NovaVerbaForm gos={gos} />
          </CardContent>
        </Card>
      )}

      <Card className="w-full">
        <CardHeader>
          {/* RU-37 (doc 3): para o ofertante (GO/VO), o que chega são recursos recebidos. */}
          <CardTitle>{gerencia ? "Recursos" : "Recursos Recebidos"}</CardTitle>
          <CardAction>
            <ExportarVerbas verbas={verbas} />
          </CardAction>
        </CardHeader>
        <CardContent>
          <ListaVerbas podeEditar={gerencia} verbas={verbas} />
        </CardContent>
      </Card>
    </div>
  );
}
