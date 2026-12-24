# 10. Dependências, custos de infraestrutura e limitações técnicas

## 10.1 Dependências
| Item | Uso | Observação |
|---|---|---|
| Conta Supabase | Banco, autenticação, arquivos, API | Necessária para produção. Criar 2 projetos: homologação e produção |
| Hospedagem estática (Vercel, Netlify ou Cloudflare Pages) | Publicar o PWA | Plano gratuito atende o início |
| Domínio próprio (opcional) | Ex.: app.araujoecezar.com.br | ~R$ 40/ano (.com.br) |
| SMTP transacional (Resend, Brevo, Amazon SES) | E-mails de confirmação, convites e notificações | O SMTP padrão do Supabase tem limite baixo de envios e é só para testes |
| API de clima (Open-Meteo) | Clima automático no RDO (Fase 2) | Gratuita para uso não comercial; para uso comercial, plano pago ou alternativa |
| Provedor de IA (Fase 5) | Transcrição e texto técnico | Cobrança por uso |
| WhatsApp Business Platform (Fase 5) | Notificações oficiais | Cobrança por conversa, via provedor autorizado |
| Node.js 20+ | Desenvolvimento e build | Só no computador de desenvolvimento |

## 10.2 Custos estimados de infraestrutura (valores de referência, dez/2026 — confirmar nos sites)
| Cenário | Componentes | Custo mensal aproximado |
|---|---|---|
| Piloto (até ~10 usuários) | Supabase Free + Vercel/Netlify Free + SMTP free tier | R$ 0 (o projeto Free pausa após inatividade e não tem backup automático) |
| Produção pequena (até ~50 usuários, ~50 GB de fotos) | Supabase Pro (US$ 25) + armazenamento extra + SMTP | ≈ US$ 30–50 (≈ R$ 170–280) |
| Produção média (100+ usuários, centenas de GB de fotos) | Supabase Pro + compute maior + armazenamento + PITR | ≈ US$ 100–250 |
| IA (Fase 5) | Transcrição + geração de texto | Variável, ≈ US$ 0,01–0,05 por RDO |

Comparação: a referência cobra R$ 160/mês por empresa. A solução própria fica na mesma ordem de custo, sem limite de módulos.

## 10.3 Limitações técnicas conhecidas
1. **iOS e PWA:** no iPhone/iPad, notificações push exigem iOS 16.4+ e app instalado na tela inicial; o armazenamento offline pode ser limpo pelo sistema se o app ficar semanas sem uso. Para operação crítica em iOS, avaliar empacotamento nativo (Capacitor) em fase posterior.
2. **Sincronização em segundo plano:** navegadores não garantem sincronização com o app fechado; ela ocorre ao abrir o app ou ao voltar a conexão com o app aberto.
3. **Assinatura manuscrita** não é assinatura digital ICP-Brasil. O sistema registra evidências (hash, data/hora, IP, geolocalização), mas não substitui certificado digital quando a lei exigir.
4. **Conformidade normativa (NRs):** o sistema organiza checklists e evidências, mas não declara conformidade automaticamente. A validação é do profissional habilitado.
5. **Clima por API** depende de cobertura e pode divergir do local exato; o registro manual sempre prevalece.
6. **IA** pode errar; todo conteúdo gerado exige revisão humana e não cria dados que não foram registrados.
7. **Supabase Free** não tem backup automático; produção deve usar plano Pro ou rotina própria de `pg_dump`.
8. **Ambiente de desenvolvimento desta entrega:** os testes de banco rodaram em PostgreSQL 16 com uma emulação do esquema `auth` do Supabase. As imagens Docker do Supabase local não puderam ser baixadas no ambiente de desenvolvimento usado, então o teste ponta a ponta completo (com o serviço de autenticação real) deve ser executado no seu computador ou no projeto Supabase de homologação, conforme `docs/INSTALACAO.md`.
