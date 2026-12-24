# 5. Fluxograma operacional

## 5.1 Fluxo macro (integração entre módulos)

```mermaid
flowchart LR
  P[Proposta/Contrato] --> O[Cadastro da obra]
  C[Cliente] --> O
  O --> PL[Planejamento / EAP / Cronograma]
  O --> EQ[Equipe vinculada]
  PL --> AT[Atividades / Kanban]
  AT --> OS[Ordem de serviço]
  OS -->|execução em campo| RDO[RDO do dia]
  AT -->|quantidades executadas| RDO
  RDO -->|avanço físico| PL
  RDO -->|materiais usados| ES[Estoque]
  OS -->|materiais e peças| ES
  RDO -->|ocorrências| OC[Ocorrências / NC]
  OC --> SEG[Segurança] & QUA[Qualidade]
  RDO -->|quantidades aprovadas| MED[Medição]
  MED -->|aprovação do cliente| FAT[Faturamento]
  ES --> FIN[Financeiro da obra]
  EQP[Equipamentos] -->|horas, combustível| RDO
  FAT --> FIN
  RDO -->|aprovação| CLI[Portal do cliente]
```

## 5.2 Rotina diária do encarregado (campo)

```mermaid
flowchart TD
  A[Abre o app — offline ou online] --> B{Tem OS do dia?}
  B -- sim --> C[Inicia OS · registra hora e local]
  C --> D[Executa · pausa/retoma · fotos antes/durante/depois]
  D --> E[Registra materiais, peças, extras]
  E --> F[Coleta assinatura do cliente · finaliza OS]
  B -- não --> G[Registra atividades no RDO]
  F --> H[RDO do dia é pré-preenchido com as OS, equipe e equipamentos]
  G --> H
  H --> I[Clima automático · horários · HH calculados]
  I --> J[Ocorrências · comentários · fotos]
  J --> K[Assina e envia para revisão]
  K --> L{Conexão?}
  L -- não --> M[Salvo no dispositivo · Aguardando sincronização]
  M --> N[Sincroniza ao reconectar]
  L -- sim --> N
```

## 5.3 Fluxo de aprovação do RDO

```mermaid
stateDiagram-v2
  [*] --> Rascunho
  Rascunho --> EmPreenchimento
  EmPreenchimento --> AguardandoRevisao
  AguardandoRevisao --> DevolvidoParaCorrecao
  DevolvidoParaCorrecao --> EmPreenchimento
  AguardandoRevisao --> AguardandoAssinatura
  AguardandoAssinatura --> AguardandoAprovacaoCliente
  AguardandoAprovacaoCliente --> Aprovado
  AguardandoAprovacaoCliente --> Reprovado
  Reprovado --> EmPreenchimento
  Aprovado --> Finalizado
  Finalizado --> NovaRevisao: correção posterior
  NovaRevisao --> EmPreenchimento: versão anterior e assinaturas preservadas
```

## 5.4 Fluxo de acesso (Fase 1)

```mermaid
flowchart TD
  A[Criar conta] --> B[Confirma e-mail]
  B --> C{Tem convite?}
  C -- sim --> D[Vinculado à empresa com o perfil do convite]
  C -- não --> E[Cria empresa → torna-se Administrador geral]
  E --> F[Configura logo, cores, categorias]
  F --> G[Cadastra clientes e obras]
  G --> H[Convida usuários · define perfis · vincula às obras]
```
