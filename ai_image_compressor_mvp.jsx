import React, { useMemo, useRef, useState } from "react";
import {
  Upload,
  Download,
  Sparkles,
  Image as ImageIcon,
  Zap,
  ShieldCheck,
  CheckCircle2,
  BarChart3,
  Layers3,
  Star,
  Menu,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";

function formatBytes(bytes: number) {
  if (!bytes && bytes !== 0) return "-";
  const sizes = ["B", "KB", "MB", "GB"];
  if (bytes === 0) return "0 B";
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${sizes[i]}`;
}

function getCompressionProfile(file: File, width: number, height: number) {
  const hasAlpha = file.type === "image/png" || file.type === "image/webp";
  const megapixels = (width * height) / 1_000_000;
  const largeFile = file.size > 4 * 1024 * 1024;

  if (hasAlpha) {
    return {
      format: "image/webp",
      quality: largeFile ? 0.72 : 0.82,
      maxWidth: megapixels > 6 ? 2200 : width,
      reason: "A IA detectou transparência e priorizou WebP para manter contornos e reduzir peso.",
    };
  }

  if (megapixels > 8) {
    return {
      format: "image/webp",
      quality: 0.68,
      maxWidth: 2400,
      reason: "A IA identificou alta resolução e aplicou redimensionamento com compressão visual equilibrada.",
    };
  }

  if (file.size > 8 * 1024 * 1024) {
    return {
      format: "image/webp",
      quality: 0.7,
      maxWidth: 2200,
      reason: "A IA detectou arquivo pesado e escolheu uma compressão mais agressiva sem perder a aparência geral.",
    };
  }

  return {
    format: "image/webp",
    quality: 0.82,
    maxWidth: width,
    reason: "A IA entendeu que a imagem já está equilibrada e manteve maior fidelidade visual.",
  };
}

async function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

async function compressImage(file: File) {
  const img = await loadImage(file);
  const profile = getCompressionProfile(file, img.width, img.height);

  const scale = Math.min(1, profile.maxWidth / img.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível criar o canvas.");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, profile.format, profile.quality);
  });

  if (!blob) throw new Error("Falha ao comprimir a imagem.");

  const fileNameBase = file.name.replace(/\.[^.]+$/, "");
  const outputFile = new File([blob], `${fileNameBase}-compressed.webp`, {
    type: blob.type,
  });

  return {
    originalWidth: img.width,
    originalHeight: img.height,
    compressedWidth: canvas.width,
    compressedHeight: canvas.height,
    profile,
    file: outputFile,
    blob,
  };
}

function Feature({ icon: Icon, title, text }: { icon: any; title: string; text: string }) {
  return (
    <Card className="rounded-3xl border-0 shadow-lg">
      <CardContent className="p-6">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
          <Icon className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
      </CardContent>
    </Card>
  );
}

function PricingCard({
  title,
  price,
  items,
  featured = false,
}: {
  title: string;
  price: string;
  items: string[];
  featured?: boolean;
}) {
  return (
    <Card className={`rounded-3xl border-0 shadow-xl ${featured ? "ring-2 ring-slate-900" : ""}`}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-semibold">{title}</h3>
          {featured && <Badge className="rounded-full">Mais popular</Badge>}
        </div>
        <div className="mt-4 text-4xl font-bold">{price}</div>
        <div className="mt-6 space-y-3">
          {items.map((item) => (
            <div key={item} className="flex items-start gap-2 text-sm text-slate-600">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
        <Button className="mt-6 w-full rounded-2xl">Começar</Button>
      </CardContent>
    </Card>
  );
}

export default function AIImageCompressorSite() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string>("");
  const [meta, setMeta] = useState<{
    originalWidth: number;
    originalHeight: number;
    compressedWidth: number;
    compressedHeight: number;
  } | null>(null);

  const savings = useMemo(() => {
    if (!sourceFile || !resultFile) return 0;
    return Math.max(0, ((sourceFile.size - resultFile.size) / sourceFile.size) * 100);
  }, [sourceFile, resultFile]);

  const handleFile = async (file: File) => {
    setError(null);
    setLoading(true);
    setReason("");
    setMeta(null);

    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);

    const localSourceUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setSourceUrl(localSourceUrl);
    setResultFile(null);
    setResultUrl(null);

    try {
      const result = await compressImage(file);
      const localResultUrl = URL.createObjectURL(result.blob);
      setResultFile(result.file);
      setResultUrl(localResultUrl);
      setReason(result.profile.reason);
      setMeta({
        originalWidth: result.originalWidth,
        originalHeight: result.originalHeight,
        compressedWidth: result.compressedWidth,
        compressedHeight: result.compressedHeight,
      });
    } catch (e) {
      setError("Não consegui comprimir essa imagem.");
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleFile(file);
  };

  const onDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await handleFile(file);
  };

  const onDownload = () => {
    if (!resultUrl || !resultFile) return;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = resultFile.name;
    a.click();
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg font-bold">CompressAI</div>
              <div className="text-xs text-slate-500">Compressão inteligente de imagens</div>
            </div>
          </div>
          <nav className="hidden items-center gap-8 text-sm text-slate-600 md:flex">
            <a href="#demo">Demo</a>
            <a href="#features">Recursos</a>
            <a href="#pricing">Planos</a>
            <a href="#backend">Backend</a>
          </nav>
          <div className="flex items-center gap-3">
            <Button variant="outline" className="hidden rounded-2xl md:inline-flex">Entrar</Button>
            <Button className="rounded-2xl">Testar grátis</Button>
            <Button variant="ghost" size="icon" className="md:hidden">
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <Badge className="mb-5 rounded-full px-4 py-1 text-sm">IA para reduzir peso sem destruir qualidade</Badge>
            <h1 className="text-5xl font-bold tracking-tight md:text-7xl">
              Comprima imagens com IA e deixe seu site mais rápido.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-8 text-slate-600 md:text-lg">
              Faça upload, deixe a IA escolher o melhor formato e baixe uma versão otimizada em segundos.
              Ideal para e-commerce, blogs, thumbnails, portfólios e apps.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button className="rounded-2xl px-6 py-6 text-base">Começar agora</Button>
              <Button variant="outline" className="rounded-2xl px-6 py-6 text-base">Ver demo</Button>
            </div>
            <div className="mt-8 flex flex-wrap gap-4 text-sm text-slate-600">
              <div className="flex items-center gap-2 rounded-2xl border px-4 py-2 shadow-sm">
                <ShieldCheck className="h-4 w-4" /> Seguro
              </div>
              <div className="flex items-center gap-2 rounded-2xl border px-4 py-2 shadow-sm">
                <Zap className="h-4 w-4" /> Rápido
              </div>
              <div className="flex items-center gap-2 rounded-2xl border px-4 py-2 shadow-sm">
                <BarChart3 className="h-4 w-4" /> Mais leve
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.05 }}
          >
            <Card className="rounded-[28px] border-0 shadow-2xl">
              <CardContent className="p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <div className="text-sm text-slate-500">Preview do produto</div>
                    <div className="text-xl font-semibold">Painel inteligente</div>
                  </div>
                  <Badge className="rounded-full">Beta</Badge>
                </div>
                <div className="grid gap-4">
                  <div className="rounded-3xl border p-4">
                    <div className="mb-2 text-sm text-slate-500">Hoje</div>
                    <div className="text-3xl font-bold">1.248</div>
                    <div className="text-sm text-slate-500">imagens processadas</div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-3xl border p-4">
                      <div className="text-sm text-slate-500">Economia média</div>
                      <div className="mt-2 text-2xl font-bold">63%</div>
                    </div>
                    <div className="rounded-3xl border p-4">
                      <div className="text-sm text-slate-500">Tempo médio</div>
                      <div className="mt-2 text-2xl font-bold">1.4s</div>
                    </div>
                  </div>
                  <div className="rounded-3xl border p-4">
                    <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                      <Layers3 className="h-4 w-4" /> Lote automático
                    </div>
                    <Progress value={78} />
                    <div className="mt-2 text-sm text-slate-500">78 imagens processadas de 100</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </section>

      <section id="demo" className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-8 max-w-2xl">
          <h2 className="text-3xl font-bold md:text-4xl">Teste o compressor agora</h2>
          <p className="mt-3 text-slate-600">
            Este demo já funciona no navegador e simula a tomada de decisão da IA para formato, qualidade e tamanho final.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <Card className="rounded-3xl border-0 shadow-xl">
            <CardContent className="p-6">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                onClick={() => inputRef.current?.click()}
                className="flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center transition hover:border-slate-500 hover:bg-slate-100"
              >
                <Upload className="mb-4 h-10 w-10" />
                <h2 className="text-2xl font-semibold">Envie sua imagem</h2>
                <p className="mt-2 max-w-md text-sm text-slate-500">
                  Arraste uma imagem para cá ou clique para selecionar. A IA escolhe a melhor compressão automaticamente.
                </p>
                <Input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleInputChange}
                  className="hidden"
                />
                <Button className="mt-6 rounded-2xl">Selecionar imagem</Button>
              </div>

              {loading && (
                <div className="mt-6 space-y-3">
                  <div className="flex items-center justify-between text-sm text-slate-600">
                    <span>Analisando e comprimindo</span>
                    <span>Processando...</span>
                  </div>
                  <Progress value={75} />
                </div>
              )}

              {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

              {sourceFile && resultFile && !loading && (
                <div className="mt-6 rounded-3xl border bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <Sparkles className="h-4 w-4" /> Decisão da IA
                  </div>
                  <p className="text-sm leading-6 text-slate-600">{reason}</p>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                    <div className="rounded-2xl border p-3">
                      <div className="text-slate-500">Original</div>
                      <div className="mt-1 font-semibold">{formatBytes(sourceFile.size)}</div>
                    </div>
                    <div className="rounded-2xl border p-3">
                      <div className="text-slate-500">Comprimida</div>
                      <div className="mt-1 font-semibold">{formatBytes(resultFile.size)}</div>
                    </div>
                    <div className="rounded-2xl border p-3">
                      <div className="text-slate-500">Economia</div>
                      <div className="mt-1 font-semibold">{savings.toFixed(1)}%</div>
                    </div>
                    <div className="rounded-2xl border p-3">
                      <div className="text-slate-500">Saída</div>
                      <div className="mt-1 font-semibold">WebP</div>
                    </div>
                  </div>

                  {meta && (
                    <div className="mt-4 text-sm text-slate-500">
                      {meta.originalWidth}×{meta.originalHeight} → {meta.compressedWidth}×{meta.compressedHeight}
                    </div>
                  )}

                  <Button onClick={onDownload} className="mt-5 rounded-2xl">
                    <Download className="mr-2 h-4 w-4" /> Baixar imagem comprimida
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6">
            <Card className="rounded-3xl border-0 shadow-xl">
              <CardHeader>
                <CardTitle>Comparação visual</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-600">
                      <ImageIcon className="h-4 w-4" /> Original
                    </div>
                    <div className="overflow-hidden rounded-3xl border bg-slate-50">
                      {sourceUrl ? (
                        <img src={sourceUrl} alt="Original" className="h-[260px] w-full object-contain" />
                      ) : (
                        <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">
                          Nenhuma imagem enviada
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-600">
                      <Sparkles className="h-4 w-4" /> Comprimida
                    </div>
                    <div className="overflow-hidden rounded-3xl border bg-slate-50">
                      {resultUrl ? (
                        <img src={resultUrl} alt="Comprimida" className="h-[260px] w-full object-contain" />
                      ) : (
                        <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">
                          A prévia vai aparecer aqui
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-0 shadow-xl">
              <CardHeader>
                <CardTitle>Como a IA pode evoluir</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm leading-6 text-slate-600">
                <p><strong>Versão atual:</strong> heurísticas inteligentes no navegador.</p>
                <p><strong>Versão avançada:</strong> modelo perceptual para prever a melhor compressão por tipo de imagem.</p>
                <p><strong>Versão SaaS:</strong> compressão em lote, login, cobrança, API e histórico.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section id="features" className="bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-8 max-w-2xl">
            <h2 className="text-3xl font-bold md:text-4xl">Recursos pensados para virar produto</h2>
            <p className="mt-3 text-slate-600">
              O visual já foi montado para parecer um SaaS moderno, com blocos que você pode ligar ao backend depois.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            <Feature icon={Sparkles} title="Compressão inteligente" text="Escolhe automaticamente formato, qualidade e dimensões." />
            <Feature icon={Layers3} title="Lotes" text="Estrutura pronta para processar várias imagens em sequência." />
            <Feature icon={ShieldCheck} title="Seguro" text="Pode operar localmente ou com backend privado em nuvem." />
            <Feature icon={BarChart3} title="Analytics" text="Ideal para mostrar economia de banda e performance do site." />
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-8 max-w-2xl">
          <h2 className="text-3xl font-bold md:text-4xl">Planos para monetizar</h2>
          <p className="mt-3 text-slate-600">Aqui já está a estrutura da landing page para vender a ferramenta.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <PricingCard
            title="Free"
            price="R$ 0"
            items={["20 imagens por dia", "Compressão manual", "Download individual"]}
          />
          <PricingCard
            title="Pro"
            price="R$ 39/mês"
            featured
            items={["5.000 imagens por mês", "Lotes automáticos", "Histórico e dashboard", "Prioridade no processamento"]}
          />
          <PricingCard
            title="Business"
            price="R$ 149/mês"
            items={["50.000 imagens por mês", "API", "Times e usuários", "Processamento em background"]}
          />
        </div>
      </section>

      <section id="backend" className="bg-slate-900 py-16 text-white">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-8 max-w-3xl">
            <h2 className="text-3xl font-bold md:text-4xl">Backend sugerido para a compressão por IA</h2>
            <p className="mt-3 text-slate-300">
              O front acima já vende a ideia. Para virar produto real, esta é a arquitetura recomendada.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="rounded-3xl border border-white/10 bg-white/5 text-white shadow-xl">
              <CardContent className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                  <Upload className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold">1. Upload API</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Recebe a imagem, valida tipo e tamanho e envia para storage temporário.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border border-white/10 bg-white/5 text-white shadow-xl">
              <CardContent className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold">2. Worker de IA</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Um worker analisa a imagem, prevê parâmetros ideais e executa a compressão.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border border-white/10 bg-white/5 text-white shadow-xl">
              <CardContent className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                  <Download className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold">3. Entrega</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  O usuário recebe a versão final, métricas de economia e histórico do arquivo.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Card className="rounded-3xl border border-white/10 bg-white/5 text-white shadow-xl">
              <CardHeader>
                <CardTitle>Tecnologias</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm leading-6 text-slate-300">
                <p>Frontend: Next.js + Tailwind</p>
                <p>API: Node.js ou rotas server do Next.js</p>
                <p>Compressão: Sharp</p>
                <p>Fila: BullMQ + Redis</p>
                <p>Storage: S3, Cloudflare R2 ou Supabase Storage</p>
                <p>Banco: PostgreSQL</p>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border border-white/10 bg-white/5 text-white shadow-xl">
              <CardHeader>
                <CardTitle>IA real no produto</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm leading-6 text-slate-300">
                <p>Treinar um modelo para prever formato ideal, qualidade e downscale conforme conteúdo visual.</p>
                <p>Usar score perceptual para comparar perda visual antes de aceitar a compressão.</p>
                <p>Salvar decisões anteriores para aprender quais perfis funcionam melhor por categoria.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-16">
        <Card className="rounded-[32px] border-0 bg-slate-950 text-white shadow-2xl">
          <CardContent className="flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center">
            <div>
              <div className="mb-3 flex items-center gap-2 text-sm text-slate-300">
                <Star className="h-4 w-4" /> Pronto para evoluir
              </div>
              <h2 className="text-3xl font-bold">Você já tem a base do produto, da landing e da monetização.</h2>
              <p className="mt-3 max-w-2xl text-slate-300">
                Agora é só conectar autenticação, pagamentos e o backend real de compressão.
              </p>
            </div>
            <Button className="rounded-2xl bg-white px-6 py-6 text-slate-950 hover:bg-slate-100">
              Publicar MVP
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
