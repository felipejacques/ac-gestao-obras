// GERADO AUTOMATICAMENTE por app/scripts-servidor.mjs a partir de app/src/servidor. Não edite à mão.
var Nucleo = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// \0@oxc-project+runtime@0.163.0/helpers/esm/typeof.js
	function _typeof(o) {
		"@babel/helpers - typeof";
		return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
			return typeof o;
		} : function(o) {
			return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
		}, _typeof(o);
	}
	// \0@oxc-project+runtime@0.163.0/helpers/esm/toPrimitive.js
	function toPrimitive(t, e) {
		if ("object" != _typeof(t) || !t) return t;
		var r;
		if ("undefined" != typeof Symbol && void 0 !== (r = t[Symbol.toPrimitive])) {
			var i = r.call(t, e || "default");
			if ("object" != _typeof(i)) return i;
			throw new TypeError("@@toPrimitive must return a primitive value.");
		}
		return ("string" === e ? String : Number)(t);
	}
	// \0@oxc-project+runtime@0.163.0/helpers/esm/toPropertyKey.js
	function toPropertyKey(t) {
		var i = toPrimitive(t, "string");
		return "symbol" == _typeof(i) ? i : i + "";
	}
	// \0@oxc-project+runtime@0.163.0/helpers/esm/defineProperty.js
	function _defineProperty(e, r, t) {
		return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
			value: t,
			enumerable: !0,
			configurable: !0,
			writable: !0
		}) : e[r] = t, e;
	}
	// src/servidor/esquema.ts
	const C = (texto, tipos = {}) => {
		var _tipos$c;
		const r = {};
		for (const c of texto.split(/\s+/).filter(Boolean)) r[c] = (_tipos$c = tipos[c]) !== null && _tipos$c !== void 0 ? _tipos$c : "texto";
		return r;
	};
	const CARIMBO = "criado_em criado_por atualizado_em atualizado_por versao";
	const ARQ = "arquivado_em arquivado_por motivo_arquivamento";
	const N = (s, t) => Object.fromEntries(s.split(" ").map((k) => [k, t]));
	const ESQUEMA = {
		usuarios: C("id email nome criado_em"),
		sessoes: C("id usuario_id email criado_em expira_em"),
		empresas: C(`id razao_social nome_fantasia cnpj email telefone endereco cidade estado logo_path cor_primaria cor_secundaria
    prefixo_obra prefixo_cliente demonstracao ${CARIMBO}`, {
			demonstracao: "bool",
			versao: "int"
		}),
		membros: C(`id empresa_id user_id perfil_id cliente_id nome email telefone cargo ativo ${CARIMBO}`, {
			ativo: "bool",
			versao: "int"
		}),
		clientes: C(`id empresa_id codigo tipo_pessoa nome nome_fantasia documento email telefone contato endereco cidade estado observacoes
    ${ARQ} ${CARIMBO}`, { versao: "int" }),
		categorias_obra: C(`id empresa_id nome ativo ordem ${CARIMBO}`, {
			ativo: "bool",
			ordem: "int",
			versao: "int"
		}),
		obras: C(`id empresa_id codigo nome cliente_id categoria_id numero_contrato numero_pedido numero_proposta endereco cidade estado
    latitude longitude responsavel_tecnico crea art_rrt gestor_id supervisor_id data_inicio_prevista data_inicio_real
    data_conclusao_prevista data_conclusao_real escopo observacoes status percentual_conclusao capa_caminho ${ARQ} ${CARIMBO}`, {
			...N("latitude longitude percentual_conclusao", "num"),
			versao: "int"
		}),
		obra_financeiro: C(`obra_id empresa_id valor_contratado orcamento_previsto ${CARIMBO}`, {
			valor_contratado: "num",
			orcamento_previsto: "num",
			versao: "int"
		}),
		rdos: C(`id empresa_id obra_id numero revisao rdo_origem_id substituido_por motivo_revisao data status motivo_status
    status_alterado_em status_alterado_por aprovado_em aprovado_por hora_inicio hora_fim intervalo_min clima mao_obra equipamentos
    atividades materiais ocorrencias observacoes capa_id ${ARQ} ${CARIMBO}`, {
			...N("numero revisao intervalo_min versao", "int"),
			...N("clima mao_obra equipamentos atividades materiais ocorrencias", "json")
		}),
		arquivos: C(`id empresa_id obra_id entidade entidade_id tipo caminho nome mime tamanho sha256 legenda latitude longitude capturado_em
    largura altura etapa album marcado ${ARQ} ${CARIMBO}`, {
			...N("tamanho largura altura versao", "int"),
			...N("latitude longitude", "num"),
			marcado: "bool"
		}),
		assinaturas: C(`id empresa_id obra_id entidade entidade_id papel nome documento user_id imagem declaracao_aceita hash_conteudo ip
    user_agent latitude longitude precisao_m assinado_no_dispositivo_em registrado_em criado_em criado_por`, {
			...N("latitude longitude precisao_m", "num"),
			declaracao_aceita: "bool"
		}),
		ocorrencias: C(`id empresa_id obra_id numero titulo descricao tipo gravidade ocorrida_em local rdo_id os_id atividade_id inspecao_id
    responsavel_id acao_imediata causa acao_corretiva prazo_tratativa visivel_cliente status motivo_status historico resolvida_em
    encerrada_em encerrada_por latitude longitude ${ARQ} ${CARIMBO}`, {
			...N("numero versao", "int"),
			...N("latitude longitude", "num"),
			visivel_cliente: "bool",
			historico: "json"
		}),
		documentos: C(`id empresa_id obra_id titulo categoria descricao revisao versao_doc documento_origem_id substituido_por validade
    visivel_cliente arquivo_id ${ARQ} ${CARIMBO}`, {
			versao_doc: "int",
			versao: "int",
			visivel_cliente: "bool"
		}),
		auditoria: C("id empresa_id tabela registro_id acao usuario_id dados_anteriores dados_novos campos_alterados criado_em", N("dados_anteriores dados_novos campos_alterados", "json")),
		sequencias: C("id empresa_id tipo ano ultimo", {
			ano: "int",
			ultimo: "int"
		})
	};
	/** Chave de cada aba (padrão: id). */
	const CHAVE = { obra_financeiro: "obra_id" };
	const chaveDe = (t) => {
		var _CHAVE$t;
		return (_CHAVE$t = CHAVE[t]) !== null && _CHAVE$t !== void 0 ? _CHAVE$t : "id";
	};
	/** Valor do aplicativo → texto da célula. */
	function codificar(tabela, l) {
		const esq = ESQUEMA[tabela];
		const r = {};
		for (const c of Object.keys(esq)) {
			const v = l[c];
			if (v === null || v === void 0) {
				r[c] = "";
				continue;
			}
			const t = esq[c];
			if (t === "json") r[c] = JSON.stringify(v);
			else if (t === "bool") r[c] = v ? "true" : "false";
			else r[c] = String(v);
		}
		return r;
	}
	/** Texto da célula → valor do aplicativo. */
	function decodificar(tabela, l) {
		const esq = ESQUEMA[tabela];
		const r = {};
		for (const c of Object.keys(esq)) {
			const s = l[c];
			if (s === void 0 || s === null || s === "") {
				r[c] = null;
				continue;
			}
			const t = esq[c];
			if (t === "json") try {
				r[c] = JSON.parse(s);
			} catch {
				r[c] = null;
			}
			else if (t === "bool") r[c] = s === "true" || s === "TRUE" || s === "1";
			else if (t === "int" || t === "num") {
				const n = Number(s);
				r[c] = Number.isFinite(n) ? n : null;
			} else r[c] = String(s);
		}
		return r;
	}
	/**
	* Converte o que veio do aplicativo para o tipo da coluna (ignora colunas desconhecidas).
	* Lança erro com o nome do campo quando o valor não tem o tipo certo.
	*/
	function normalizarEntrada(tabela, dados) {
		const esq = ESQUEMA[tabela];
		const r = {};
		for (const [c, v] of Object.entries(dados !== null && dados !== void 0 ? dados : {})) {
			const t = esq[c];
			if (!t) continue;
			if (v === null || v === void 0 || v === "") {
				r[c] = null;
				continue;
			}
			if (t === "int" || t === "num") {
				const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
				if (!Number.isFinite(n)) throw new ErroCampo(c);
				r[c] = t === "int" ? Math.trunc(n) : n;
			} else if (t === "bool") r[c] = v === true || v === "true" || v === 1;
			else if (t === "json") {
				if (typeof v !== "object") throw new ErroCampo(c);
				r[c] = v;
			} else {
				if (typeof v === "object") throw new ErroCampo(c);
				r[c] = String(v);
			}
		}
		return r;
	}
	var ErroCampo = class extends Error {
		constructor(campo) {
			super(`Valor inválido no campo ${campo}`);
			_defineProperty(this, "campo", void 0);
			this.campo = campo;
		}
	};
	/** Comparação "is distinct from" com JSON em ordem canônica. */
	function canonico(v) {
		if (v === void 0) return "null";
		if (v === null || typeof v !== "object") return JSON.stringify(v);
		if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
		const o = v;
		return `{${Object.keys(o).filter((k) => o[k] !== void 0).sort().map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(",")}}`;
	}
	const diferente = (a, b) => canonico(a !== null && a !== void 0 ? a : null) !== canonico(b !== null && b !== void 0 ? b : null);
	// src/servidor/banco.ts
	var Banco = class {
		constructor(armazem) {
			_defineProperty(this, "cache", /* @__PURE__ */ new Map());
			_defineProperty(this, "indice", /* @__PURE__ */ new Map());
			_defineProperty(this, "novas", /* @__PURE__ */ new Map());
			_defineProperty(this, "alteradas", /* @__PURE__ */ new Map());
			_defineProperty(this, "anexos", /* @__PURE__ */ new Map());
			_defineProperty(this, "armazem", void 0);
			this.armazem = armazem;
		}
		todas(t) {
			let l = this.cache.get(t);
			if (!l) {
				l = this.armazem.ler(t).map((x) => decodificar(t, x));
				this.cache.set(t, l);
				const ch = chaveDe(t);
				this.indice.set(t, new Map(l.map((x, i) => [String(x[ch]), i])));
			}
			return l;
		}
		achar(t, id) {
			if (id === null || id === void 0 || id === "") return null;
			this.todas(t);
			const i = this.indice.get(t).get(String(id));
			return i === void 0 ? null : { ...this.cache.get(t)[i] };
		}
		onde(t, f) {
			return this.todas(t).filter(f).map((l) => ({ ...l }));
		}
		inserir(t, linha) {
			const l = this.todas(t);
			const id = String(linha[chaveDe(t)]);
			if (this.indice.get(t).has(id)) throw new Error(`chave duplicada em ${t}`);
			this.indice.get(t).set(id, l.length);
			l.push({ ...linha });
			this.marcar(this.novas, t, id);
		}
		/** Acrescenta sem ler a aba (registros só de inclusão, como a auditoria). */
		anexar(t, linha) {
			if (!this.anexos.has(t)) this.anexos.set(t, []);
			this.anexos.get(t).push({ ...linha });
			if (this.cache.has(t)) {
				this.indice.get(t).set(String(linha[chaveDe(t)]), this.cache.get(t).length);
				this.cache.get(t).push({ ...linha });
			}
		}
		atualizar(t, linha) {
			var _this$novas$get;
			const l = this.todas(t);
			const id = String(linha[chaveDe(t)]);
			const i = this.indice.get(t).get(id);
			if (i === void 0) throw new Error(`registro inexistente em ${t}`);
			l[i] = { ...linha };
			if (!((_this$novas$get = this.novas.get(t)) === null || _this$novas$get === void 0 ? void 0 : _this$novas$get.has(id))) this.marcar(this.alteradas, t, id);
		}
		marcar(m, t, id) {
			if (!m.has(t)) m.set(t, /* @__PURE__ */ new Set());
			m.get(t).add(id);
		}
		/** Grava tudo o que mudou nesta operação. */
		confirmar() {
			const tabelas = /* @__PURE__ */ new Set([
				...this.novas.keys(),
				...this.alteradas.keys(),
				...this.anexos.keys()
			]);
			for (const t of tabelas) {
				var _this$anexos$get;
				const ch = chaveDe(t);
				const pega = (ids) => [...ids !== null && ids !== void 0 ? ids : []].map((id) => codificar(t, this.achar(t, id)));
				const novas = [...pega(this.novas.get(t)), ...((_this$anexos$get = this.anexos.get(t)) !== null && _this$anexos$get !== void 0 ? _this$anexos$get : []).map((l) => codificar(t, l))];
				this.armazem.gravar(t, ch, novas, pega(this.alteradas.get(t)));
			}
			this.novas.clear();
			this.alteradas.clear();
			this.anexos.clear();
		}
		descartar() {
			this.cache.clear();
			this.indice.clear();
			this.novas.clear();
			this.alteradas.clear();
			this.anexos.clear();
		}
	};
	// src/servidor/perfis.ts
	const LETRAS = {
		V: "ver",
		C: "criar",
		E: "editar",
		A: "aprovar",
		S: "assinar",
		X: "exportar",
		K: "cancelar",
		R: "arquivar"
	};
	/** Módulos que existem na V1. Os demais ficam fora do menu e do servidor até as próximas versões. */
	const MODULOS_V1 = [
		"dashboard",
		"obras",
		"rdo",
		"ocorrencias",
		"galeria",
		"documentos",
		"clientes",
		"financeiro",
		"usuarios",
		"configuracoes",
		"auditoria"
	];
	/** Entram no curinga '*' (os administrativos e o financeiro não). */
	const OPERACIONAIS = [
		"dashboard",
		"obras",
		"rdo",
		"ocorrencias",
		"galeria",
		"documentos",
		"clientes"
	];
	const PERFIS = [
		{
			id: "administrador",
			nome: "Administrador",
			descricao: "Acesso total, inclusive usuários e configurações",
			tipo: "interno",
			administrador: true,
			todas_obras: true,
			sistema: true,
			versao: 1,
			matriz: []
		},
		{
			id: "socio",
			nome: "Sócio",
			descricao: "Opera todas as obras: RDO, ocorrências, fotos e documentos",
			tipo: "interno",
			administrador: false,
			todas_obras: true,
			sistema: true,
			versao: 1,
			matriz: [
				"*=VCEASKRX",
				"financeiro=VCEX",
				"usuarios=V",
				"configuracoes=V",
				"auditoria=V"
			]
		},
		{
			id: "cliente",
			nome: "Cliente",
			descricao: "Acompanha só as obras do próprio cliente e aprova ou devolve o RDO",
			tipo: "cliente",
			administrador: false,
			todas_obras: false,
			sistema: true,
			versao: 1,
			matriz: [
				"obras=V",
				"rdo=VASX",
				"galeria=V",
				"documentos=VX",
				"ocorrencias=V"
			]
		}
	];
	const perfilPorId = (id) => {
		var _PERFIS$find;
		return (_PERFIS$find = PERFIS.find((p) => p.id === id)) !== null && _PERFIS$find !== void 0 ? _PERFIS$find : null;
	};
	function expandir(matriz) {
		const itens = matriz.map((i) => i.split("="));
		const explicitos = new Set(itens.map(([m]) => m).filter((m) => m !== "*"));
		const r = /* @__PURE__ */ new Set();
		for (const [mod, letras] of itens) {
			const mods = mod === "*" ? OPERACIONAIS.filter((m) => !explicitos.has(m)) : [mod];
			for (const m of mods) for (const l of letras) if (LETRAS[l]) r.add(`${m}:${LETRAS[l]}`);
		}
		return r;
	}
	const CACHE = /* @__PURE__ */ new Map();
	/** Permissões efetivas de um perfil ("modulo:acao"). Administrador = todas as ações dos módulos da V1. */
	function permissoesDoPerfil(perfilId) {
		const p = perfilPorId(perfilId);
		if (!p) return /* @__PURE__ */ new Set();
		let s = CACHE.get(p.id);
		if (!s) {
			s = p.administrador ? new Set(MODULOS_V1.flatMap((m) => Object.values(LETRAS).map((a) => `${m}:${a}`))) : expandir(p.matriz);
			CACHE.set(p.id, s);
		}
		return s;
	}
	/** Perfil como o aplicativo espera (sem a matriz interna). */
	function perfilPublico(p, empresaId) {
		const { matriz: _m, ...resto } = p;
		return {
			...resto,
			empresa_id: empresaId
		};
	}
	// src/servidor/contexto.ts
	function membroDe(ctx, empresaId) {
		var _ctx$banco$onde$;
		if (!ctx.usuario || !empresaId) return null;
		return (_ctx$banco$onde$ = ctx.banco.onde("membros", (m) => m.empresa_id === empresaId && m.user_id === ctx.usuario.id && m.ativo === true)[0]) !== null && _ctx$banco$onde$ !== void 0 ? _ctx$banco$onde$ : null;
	}
	function tem(ctx, empresaId, modulo, acao) {
		const m = membroDe(ctx, empresaId);
		return !!m && permissoesDoPerfil(m.perfil_id).has(`${modulo}:${acao}`);
	}
	function tipoPerfil(ctx, empresaId) {
		var _perfilPorId$tipo, _perfilPorId;
		const m = membroDe(ctx, empresaId);
		return m ? (_perfilPorId$tipo = (_perfilPorId = perfilPorId(m.perfil_id)) === null || _perfilPorId === void 0 ? void 0 : _perfilPorId.tipo) !== null && _perfilPorId$tipo !== void 0 ? _perfilPorId$tipo : null : null;
	}
	const ehCliente = (ctx, empresaId) => tipoPerfil(ctx, empresaId) === "cliente";
	function podeVerObra(ctx, obra) {
		if (!obra) return false;
		const m = membroDe(ctx, obra.empresa_id);
		if (!m) return false;
		if (!tem(ctx, obra.empresa_id, "obras", "ver")) return false;
		const p = perfilPorId(m.perfil_id);
		if (!p) return false;
		if (p.tipo === "cliente") return !!m.cliente_id && m.cliente_id === obra.cliente_id;
		return p.administrador || p.todas_obras;
	}
	const podeVerObraId = (ctx, obraId) => podeVerObra(ctx, ctx.banco.achar("obras", obraId));
	const uid = (ctx) => {
		var _ctx$usuario$id, _ctx$usuario;
		return (_ctx$usuario$id = (_ctx$usuario = ctx.usuario) === null || _ctx$usuario === void 0 ? void 0 : _ctx$usuario.id) !== null && _ctx$usuario$id !== void 0 ? _ctx$usuario$id : null;
	};
	/** Data de hoje em Brasília (sem horário de verão desde 2019: UTC−3). */
	function hojeBrasilia(agora) {
		return (/* @__PURE__ */ new Date(Date.parse(agora) - 108e5)).toISOString().slice(0, 10);
	}
	// src/servidor/sha256.ts
	const K = new Uint32Array([
		0x428a2f98,
		0x71374491,
		0xb5c0fbcf,
		0xe9b5dba5,
		961987163,
		0x59f111f1,
		0x923f82a4,
		0xab1c5ed5,
		0xd807aa98,
		310598401,
		607225278,
		0x550c7dc3,
		0x72be5d74,
		0x80deb1fe,
		0x9bdc06a7,
		0xc19bf174,
		0xe49b69c1,
		0xefbe4786,
		0xfc19dc6,
		604807628,
		770255983,
		0x4a7484aa,
		0x5cb0a9dc,
		0x76f988da,
		0x983e5152,
		0xa831c66d,
		0xb00327c8,
		0xbf597fc7,
		0xc6e00bf3,
		0xd5a79147,
		0x6ca6351,
		338241895,
		666307205,
		773529912,
		0x4d2c6dfc,
		0x53380d13,
		0x650a7354,
		0x766a0abb,
		0x81c2c92e,
		0x92722c85,
		0xa2bfe8a1,
		0xa81a664b,
		0xc24b8b70,
		0xc76c51a3,
		0xd192e819,
		0xd6990624,
		0xf40e3585,
		275423344,
		430227734,
		506948616,
		659060556,
		883997877,
		958139571,
		0x4ed8aa4a,
		0x5b9cca4f,
		0x682e6ff3,
		0x748f82ee,
		0x78a5636f,
		0x84c87814,
		0x8cc70208,
		0x90befffa,
		0xa4506ceb,
		0xbef9a3f7,
		0xc67178f2
	]);
	function utf8(s) {
		const out = [];
		for (let i = 0; i < s.length; i++) {
			let c = s.charCodeAt(i);
			if (c >= 55296 && c <= 56319 && i + 1 < s.length) {
				const d = s.charCodeAt(i + 1);
				if (d >= 56320 && d <= 57343) {
					c = 65536 + (c - 55296 << 10) + (d - 56320);
					i++;
				}
			}
			if (c < 128) out.push(c);
			else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
			else if (c < 65536) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
			else out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
		}
		return out;
	}
	/** Resumo SHA-256 (hexadecimal) do texto em UTF-8. */
	function sha256Hex(texto) {
		const bytes = utf8(texto);
		const bits = bytes.length * 8;
		bytes.push(128);
		while (bytes.length % 64 !== 56) bytes.push(0);
		const alto = Math.floor(bits / 4294967296);
		for (const v of [alto, bits >>> 0]) bytes.push(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255);
		const h = new Uint32Array([
			0x6a09e667,
			0xbb67ae85,
			0x3c6ef372,
			0xa54ff53a,
			0x510e527f,
			0x9b05688c,
			528734635,
			0x5be0cd19
		]);
		const w = /* @__PURE__ */ new Uint32Array(64);
		const rot = (x, n) => x >>> n | x << 32 - n;
		for (let i = 0; i < bytes.length; i += 64) {
			for (let t = 0; t < 16; t++) w[t] = bytes[i + t * 4] << 24 | bytes[i + t * 4 + 1] << 16 | bytes[i + t * 4 + 2] << 8 | bytes[i + t * 4 + 3];
			for (let t = 16; t < 64; t++) {
				const s0 = rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ w[t - 15] >>> 3;
				const s1 = rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ w[t - 2] >>> 10;
				w[t] = w[t - 16] + s0 + w[t - 7] + s1 >>> 0;
			}
			let [a, b, c, d, e, f, g, hh] = h;
			for (let t = 0; t < 64; t++) {
				const S1 = rot(e, 6) ^ rot(e, 11) ^ rot(e, 25);
				const ch = e & f ^ ~e & g;
				const t1 = hh + S1 + ch + K[t] + w[t] >>> 0;
				const t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & b ^ a & c ^ b & c) >>> 0;
				hh = g;
				g = f;
				f = e;
				e = d + t1 >>> 0;
				d = c;
				c = b;
				b = a;
				a = t1 + t2 >>> 0;
			}
			h[0] += a;
			h[1] += b;
			h[2] += c;
			h[3] += d;
			h[4] += e;
			h[5] += f;
			h[6] += g;
			h[7] += hh;
		}
		return Array.from(h).map((x) => x.toString(16).padStart(8, "0")).join("");
	}
	// src/servidor/tipos.ts
	/** Erro com código no padrão usado pelo aplicativo (o mesmo do PostgreSQL, para reaproveitar as mensagens). */
	var ErroApi = class extends Error {
		constructor(code, message) {
			super(message);
			_defineProperty(this, "code", void 0);
			this.code = code;
		}
	};
	/** 42501 = sem permissão; 23514 = dado inválido; 23503 = referência inválida; 23505 = duplicado; P0002 = não encontrado. */
	const negar = (msg) => {
		throw new ErroApi("42501", msg);
	};
	const invalido = (msg) => {
		throw new ErroApi("23514", msg);
	};
	const referencia = (msg) => {
		throw new ErroApi("23503", msg);
	};
	const duplicado = (msg) => {
		throw new ErroApi("23505", msg);
	};
	const naoEncontrado = (msg) => {
		throw new ErroApi("P0002", msg);
	};
	const RDO_EDITAVEIS = [
		"rascunho",
		"em_preenchimento",
		"devolvido",
		"reprovado"
	];
	const RDO_STATUS = [
		"rascunho",
		"em_preenchimento",
		"aguardando_revisao",
		"devolvido",
		"aguardando_assinatura",
		"aguardando_aprovacao_cliente",
		"aprovado",
		"reprovado",
		"finalizado"
	];
	const RDO_VISIVEL_CLIENTE = [
		"aguardando_aprovacao_cliente",
		"aprovado",
		"reprovado",
		"finalizado"
	];
	const tam = (v) => v === null || v === void 0 ? 0 : String(v).trim().length;
	const ehData = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
	const ehHora = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);
	const ehDataHora = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));
	const um = (v, lista, msg) => {
		if (!lista.includes(String(v))) invalido(msg);
	};
	const max = (v, n, campo) => {
		if (v !== null && v !== void 0 && String(v).length > n) invalido(`${campo}: máximo de ${n} caracteres`);
	};
	const entre = (v, a, b, msg) => {
		if (v !== null && v !== void 0 && !(Number(v) >= a && Number(v) <= b)) invalido(msg);
	};
	const dataOpc = (v, campo) => {
		if (v !== null && v !== void 0 && !ehData(v)) invalido(`${campo}: data inválida`);
	};
	const coordenadas = (n) => {
		entre(n.latitude, -90, 90, "Latitude inválida");
		entre(n.longitude, -180, 180, "Longitude inválida");
	};
	/** Arquivamento com justificativa (tg_arquivamento). */
	function arquivamento(ctx, a, n, modulo, extraPermite = false) {
		var _a$arquivado_em, _n$arquivado_em;
		if (((_a$arquivado_em = a.arquivado_em) !== null && _a$arquivado_em !== void 0 ? _a$arquivado_em : null) === ((_n$arquivado_em = n.arquivado_em) !== null && _n$arquivado_em !== void 0 ? _n$arquivado_em : null)) return;
		if (!tem(ctx, n.empresa_id, modulo, "arquivar") && !extraPermite) negar("Sem permissão para arquivar/desarquivar");
		if (n.arquivado_em) {
			if (tam(n.motivo_arquivamento) < 5) invalido("Informe a justificativa do arquivamento (mínimo 5 caracteres)");
			n.arquivado_em = ctx.agora;
			n.arquivado_por = uid(ctx);
		} else n.arquivado_por = null;
	}
	function sequencia(ctx, empresa, tipo, ano) {
		const id = `${empresa}|${tipo}|${ano}`;
		const s = ctx.banco.achar("sequencias", id);
		if (s) {
			s.ultimo = Number(s.ultimo) + 1;
			ctx.banco.atualizar("sequencias", s);
			return Number(s.ultimo);
		}
		ctx.banco.inserir("sequencias", {
			id,
			empresa_id: empresa,
			tipo,
			ano,
			ultimo: 1
		});
		return 1;
	}
	/** Número sequencial dentro da obra (RDO nº 1, 2, 3…). */
	const proximoNumeroObra = (ctx, empresa, obra, tipo) => sequencia(ctx, empresa, `${tipo}:${obra}`, 0);
	/** Código PREFIXO-ANO-0001 por empresa e ano (tg_codigo). */
	function codigo(ctx, n, tipo, a) {
		var _ref;
		if (a) {
			if (diferente(a.codigo, n.codigo)) negar("O código não pode ser alterado");
			return;
		}
		if (tam(n.codigo) > 0) return;
		const emp = ctx.banco.achar("empresas", n.empresa_id);
		const prefixo = String((_ref = tipo === "obra" ? emp === null || emp === void 0 ? void 0 : emp.prefixo_obra : emp === null || emp === void 0 ? void 0 : emp.prefixo_cliente) !== null && _ref !== void 0 ? _ref : tipo === "obra" ? "OB" : "CL");
		const ano = Number(hojeBrasilia(ctx.agora).slice(0, 4));
		n.codigo = `${prefixo}-${ano}-${String(sequencia(ctx, n.empresa_id, tipo, ano)).padStart(4, "0")}`;
	}
	const membroDaEmpresa = (ctx, id, empresa) => {
		const m = ctx.banco.achar("membros", id);
		return !!m && m.empresa_id === empresa;
	};
	function validarCliente(ctx, n) {
		var _n$tipo_pessoa;
		if (tam(n.nome) < 2) invalido("Informe o nome do cliente");
		n.tipo_pessoa = (_n$tipo_pessoa = n.tipo_pessoa) !== null && _n$tipo_pessoa !== void 0 ? _n$tipo_pessoa : "PJ";
		um(n.tipo_pessoa, ["PF", "PJ"], "Tipo de pessoa inválido");
		if (n.documento !== null && n.documento !== void 0) {
			n.documento = String(n.documento).replace(/\D/g, "") || null;
			if (n.documento && !(String(n.documento).length === (n.tipo_pessoa === "PF" ? 11 : 14))) invalido("CPF/CNPJ inválido para o tipo de pessoa (documento)");
			if (n.documento && ctx.banco.onde("clientes", (c) => c.empresa_id === n.empresa_id && c.documento === n.documento && c.id !== n.id).length) duplicado("duplicate key value violates unique constraint \"clientes_documento_unico\"");
		}
		max(n.estado, 2, "UF");
	}
	const clientes = {
		ver: (ctx, l) => {
			var _membroDe;
			return tem(ctx, l.empresa_id, "clientes", "ver") || ((_membroDe = membroDe(ctx, l.empresa_id)) === null || _membroDe === void 0 ? void 0 : _membroDe.cliente_id) === l.id;
		},
		inserir(ctx, n) {
			if (!tem(ctx, n.empresa_id, "clientes", "criar")) negar("Sem permissão para cadastrar clientes");
			codigo(ctx, n, "cliente");
			validarCliente(ctx, n);
		},
		podeAtualizar: (ctx, a) => tem(ctx, a.empresa_id, "clientes", "editar") || tem(ctx, a.empresa_id, "clientes", "arquivar"),
		atualizar(ctx, a, n) {
			codigo(ctx, n, "cliente", a);
			arquivamento(ctx, a, n, "clientes");
			validarCliente(ctx, n);
		}
	};
	const categorias_obra = {
		ver: (ctx, l) => !!membroDe(ctx, l.empresa_id),
		inserir(ctx, n) {
			var _n$ativo, _n$ordem;
			if (!tem(ctx, n.empresa_id, "configuracoes", "editar")) negar("Sem permissão para alterar as configurações");
			if (tam(n.nome) < 2) invalido("Informe o nome da categoria");
			n.ativo = (_n$ativo = n.ativo) !== null && _n$ativo !== void 0 ? _n$ativo : true;
			n.ordem = (_n$ordem = n.ordem) !== null && _n$ordem !== void 0 ? _n$ordem : 0;
			if (ctx.banco.onde("categorias_obra", (c) => c.empresa_id === n.empresa_id && String(c.nome).trim().toLowerCase() === String(n.nome).trim().toLowerCase()).length) duplicado("Já existe um registro com este nome");
		},
		podeAtualizar: (ctx, a) => tem(ctx, a.empresa_id, "configuracoes", "editar"),
		atualizar(ctx, _a, n) {
			if (tam(n.nome) < 2) invalido("Informe o nome da categoria");
			if (ctx.banco.onde("categorias_obra", (c) => c.empresa_id === n.empresa_id && c.id !== n.id && String(c.nome).trim().toLowerCase() === String(n.nome).trim().toLowerCase()).length) duplicado("Já existe um registro com este nome");
		}
	};
	const STATUS_OBRA = [
		"prevista",
		"em_andamento",
		"paralisada",
		"concluida",
		"cancelada"
	];
	function validarObra(ctx, n) {
		var _n$status, _n$percentual_conclus;
		if (tam(n.nome) < 2) invalido("Informe o nome da obra");
		n.status = (_n$status = n.status) !== null && _n$status !== void 0 ? _n$status : "prevista";
		um(n.status, STATUS_OBRA, "Status da obra inválido");
		n.percentual_conclusao = (_n$percentual_conclus = n.percentual_conclusao) !== null && _n$percentual_conclus !== void 0 ? _n$percentual_conclus : 0;
		entre(n.percentual_conclusao, 0, 100, "O percentual de conclusão deve estar entre 0 e 100");
		for (const c of [
			"data_inicio_prevista",
			"data_inicio_real",
			"data_conclusao_prevista",
			"data_conclusao_real"
		]) dataOpc(n[c], c);
		if (n.data_conclusao_prevista && n.data_inicio_prevista && String(n.data_conclusao_prevista) < String(n.data_inicio_prevista)) invalido("violates check data_conclusao_prevista");
		if (n.data_conclusao_real && n.data_inicio_real && String(n.data_conclusao_real) < String(n.data_inicio_real)) invalido("A conclusão real deve ser posterior ao início real.");
		if (n.status === "concluida" && !n.data_conclusao_real) invalido("violates check data_conclusao_real");
		if (n.status === "em_andamento" && !n.data_inicio_real) invalido("violates check data_inicio_real");
		coordenadas(n);
		max(n.estado, 2, "UF");
		if (n.capa_caminho && !new RegExp(`^${n.empresa_id}/obras/${n.id}/capa/[A-Za-z0-9._-]{1,120}$`).test(String(n.capa_caminho))) invalido("Foto de capa inválida");
		const cli = ctx.banco.achar("clientes", n.cliente_id);
		if (!cli || cli.empresa_id !== n.empresa_id) referencia("Cliente não pertence à empresa");
		if (n.categoria_id) {
			const c = ctx.banco.achar("categorias_obra", n.categoria_id);
			if (!c || c.empresa_id !== n.empresa_id) referencia("Categoria não pertence à empresa");
		}
		if (n.gestor_id && !membroDaEmpresa(ctx, n.gestor_id, n.empresa_id)) referencia("Gestor não pertence à empresa");
		if (n.supervisor_id && !membroDaEmpresa(ctx, n.supervisor_id, n.empresa_id)) referencia("Supervisor não pertence à empresa");
	}
	const obras = {
		ver: (ctx, l) => podeVerObra(ctx, l),
		leitura(ctx, l) {
			var _cli$nome, _cat$nome;
			const cli = ctx.banco.achar("clientes", l.cliente_id);
			const cat = ctx.banco.achar("categorias_obra", l.categoria_id);
			const atrasada = !l.arquivado_em && [
				"prevista",
				"em_andamento",
				"paralisada"
			].includes(String(l.status)) && !!l.data_conclusao_prevista && String(l.data_conclusao_prevista) < hojeBrasilia(ctx.agora);
			return {
				...l,
				cliente_nome: (_cli$nome = cli === null || cli === void 0 ? void 0 : cli.nome) !== null && _cli$nome !== void 0 ? _cli$nome : null,
				categoria_nome: (_cat$nome = cat === null || cat === void 0 ? void 0 : cat.nome) !== null && _cat$nome !== void 0 ? _cat$nome : null,
				atrasada
			};
		},
		inserir(ctx, n) {
			if (!tem(ctx, n.empresa_id, "obras", "criar")) negar("Sem permissão para cadastrar obras");
			codigo(ctx, n, "obra");
			validarObra(ctx, n);
		},
		podeAtualizar: (ctx, a) => podeVerObra(ctx, a) && (tem(ctx, a.empresa_id, "obras", "editar") || tem(ctx, a.empresa_id, "obras", "arquivar")),
		atualizar(ctx, a, n) {
			codigo(ctx, n, "obra", a);
			arquivamento(ctx, a, n, "obras");
			validarObra(ctx, n);
		}
	};
	const podeFin = (ctx, l) => tem(ctx, l.empresa_id, "financeiro", "editar") && podeVerObraId(ctx, l.obra_id);
	function validarFin(ctx, n) {
		const o = ctx.banco.achar("obras", n.obra_id);
		if (!o || o.empresa_id !== n.empresa_id) referencia("Obra não pertence à empresa");
		for (const c of ["valor_contratado", "orcamento_previsto"]) if (n[c] !== null && n[c] !== void 0 && Number(n[c]) < 0) invalido("Valores não podem ser negativos");
	}
	const obra_financeiro = {
		ver: (ctx, l) => tem(ctx, l.empresa_id, "financeiro", "ver") && podeVerObraId(ctx, l.obra_id),
		inserir(ctx, n) {
			if (!podeFin(ctx, n)) negar("Sem permissão para alterar valores da obra");
			validarFin(ctx, n);
		},
		podeAtualizar: podeFin,
		atualizar(ctx, _a, n) {
			validarFin(ctx, n);
		}
	};
	function conteudoRdo(r) {
		var _r$hora_inicio, _r$hora_fim, _r$intervalo_min, _r$clima, _r$mao_obra, _r$equipamentos, _r$atividades, _r$materiais, _r$ocorrencias, _r$observacoes;
		return {
			id: r.id,
			obra_id: r.obra_id,
			numero: r.numero,
			revisao: r.revisao,
			data: r.data,
			hora_inicio: (_r$hora_inicio = r.hora_inicio) !== null && _r$hora_inicio !== void 0 ? _r$hora_inicio : null,
			hora_fim: (_r$hora_fim = r.hora_fim) !== null && _r$hora_fim !== void 0 ? _r$hora_fim : null,
			intervalo_min: (_r$intervalo_min = r.intervalo_min) !== null && _r$intervalo_min !== void 0 ? _r$intervalo_min : null,
			clima: (_r$clima = r.clima) !== null && _r$clima !== void 0 ? _r$clima : {},
			mao_obra: (_r$mao_obra = r.mao_obra) !== null && _r$mao_obra !== void 0 ? _r$mao_obra : [],
			equipamentos: (_r$equipamentos = r.equipamentos) !== null && _r$equipamentos !== void 0 ? _r$equipamentos : [],
			atividades: (_r$atividades = r.atividades) !== null && _r$atividades !== void 0 ? _r$atividades : [],
			materiais: (_r$materiais = r.materiais) !== null && _r$materiais !== void 0 ? _r$materiais : [],
			ocorrencias: (_r$ocorrencias = r.ocorrencias) !== null && _r$ocorrencias !== void 0 ? _r$ocorrencias : [],
			observacoes: (_r$observacoes = r.observacoes) !== null && _r$observacoes !== void 0 ? _r$observacoes : null
		};
	}
	const hashRdo = (r) => sha256Hex(canonico(conteudoRdo(r)));
	function validarCapa(ctx, n) {
		const f = ctx.banco.achar("arquivos", n.capa_id);
		if (f && (f.entidade !== "rdo" || f.entidade_id !== n.id || f.arquivado_em || f.tipo !== "foto")) referencia("A foto de capa precisa ser uma foto deste RDO");
	}
	const num = (v) => v === null || v === void 0 || v === "" ? null : Number(v);
	function validarRdo(n) {
		var _n$clima, _n$c;
		n.clima = (_n$clima = n.clima) !== null && _n$clima !== void 0 ? _n$clima : {};
		for (const c of [
			"mao_obra",
			"equipamentos",
			"atividades",
			"materiais",
			"ocorrencias"
		]) n[c] = (_n$c = n[c]) !== null && _n$c !== void 0 ? _n$c : [];
		if (typeof n.clima !== "object" || Array.isArray(n.clima)) invalido("Clima inválido");
		for (const c of [
			"mao_obra",
			"equipamentos",
			"atividades",
			"materiais",
			"ocorrencias"
		]) {
			if (!Array.isArray(n[c])) invalido(`Lista ${c} inválida`);
			if (n[c].length > 200) invalido(`Lista ${c}: máximo de 200 linhas`);
		}
		if (!ehData(n.data) || String(n.data) < "2000-01-01" || String(n.data) > "2100-12-31") invalido("Data do RDO inválida");
		for (const c of ["hora_inicio", "hora_fim"]) if (n[c] !== null && n[c] !== void 0 && !ehHora(n[c])) invalido("Horário inválido");
		if (n.hora_inicio && n.hora_fim && String(n.hora_fim) <= String(n.hora_inicio)) invalido("O horário de término deve ser depois do início");
		entre(n.intervalo_min, 0, 600, "Intervalo deve estar entre 0 e 600 minutos");
		max(n.observacoes, 2e4, "Observações");
		const obj = (it) => typeof it === "object" && it !== null && !Array.isArray(it);
		const t = (it, k) => {
			var _it$k;
			return String((_it$k = it[k]) !== null && _it$k !== void 0 ? _it$k : "").trim() !== "";
		};
		for (const it of n.mao_obra) {
			if (!obj(it) || !t(it, "funcao")) invalido("Mão de obra: informe a função em todas as linhas");
			const q = num(it.quantidade);
			if (q === null || !(q >= 0 && q <= 1e4)) invalido("Mão de obra: quantidade inválida");
			const h = num(it.horas);
			if (h !== null && !(h >= 0 && h <= 24)) invalido("Mão de obra: horas devem estar entre 0 e 24");
			for (const c of [
				"entrada",
				"saida",
				"intervalo"
			]) if (it[c] !== null && it[c] !== void 0 && it[c] !== "" && !ehHora(it[c])) invalido("Mão de obra: horário inválido");
			if (it.entrada && it.saida && String(it.saida) <= String(it.entrada)) invalido("Mão de obra: a saída deve ser depois da entrada");
			max(it.nome, 120, "Nome na mão de obra");
		}
		for (const it of n.equipamentos) {
			if (!obj(it) || !t(it, "descricao")) invalido("Equipamentos: informe a descrição em todas as linhas");
			const q = num(it.quantidade);
			if (q === null || !(q >= 0 && q <= 1e4)) invalido("Equipamentos: quantidade inválida");
			const h = num(it.horas);
			if (h !== null && !(h >= 0 && h <= 24)) invalido("Equipamentos: horas devem estar entre 0 e 24");
		}
		for (const it of n.atividades) {
			if (!obj(it) || !t(it, "descricao")) invalido("Atividades: informe a descrição em todas as linhas");
			const p = num(it.percentual);
			if (p !== null && !(p >= 0 && p <= 100)) invalido("Atividades: percentual deve estar entre 0 e 100");
		}
		for (const it of n.materiais) {
			if (!obj(it) || !t(it, "descricao")) invalido("Materiais: informe a descrição em todas as linhas");
			const q = num(it.quantidade);
			if (q === null || !(q >= 0)) invalido("Materiais: quantidade inválida");
			if (it.movimento !== void 0 && it.movimento !== null) um(it.movimento, ["recebido", "utilizado"], "Materiais: movimento inválido");
		}
		for (const it of n.ocorrencias) {
			if (!obj(it) || !t(it, "descricao")) invalido("Ocorrências: informe a descrição em todas as linhas");
			const et = it.etiquetas;
			if (et !== void 0 && et !== null && (!Array.isArray(et) || et.length > 12 || et.some((e) => typeof e !== "string" || e.length > 60))) invalido("Ocorrências: etiquetas inválidas");
		}
	}
	function unicoPorData(ctx, n) {
		if (n.substituido_por || n.arquivado_em) return;
		if (ctx.banco.onde("rdos", (r) => r.obra_id === n.obra_id && r.data === n.data && r.id !== n.id && !r.substituido_por && !r.arquivado_em).length) duplicado("duplicate key value violates unique constraint \"rdos_obra_data_vigente\"");
	}
	const editorRdo = (ctx, n, a) => !ehCliente(ctx, n.empresa_id) && (tem(ctx, n.empresa_id, "rdo", "editar") || tem(ctx, n.empresa_id, "rdo", "criar") && a.criado_por === uid(ctx));
	const podeVerRdo = (ctx, l) => tem(ctx, l.empresa_id, "rdo", "ver") && podeVerObraId(ctx, l.obra_id) && (!ehCliente(ctx, l.empresa_id) || RDO_VISIVEL_CLIENTE.includes(String(l.status)));
	const rdos = {
		ver: podeVerRdo,
		inserir(ctx, n) {
			var _n$status2;
			if (!tem(ctx, n.empresa_id, "rdo", "criar") || !podeVerObraId(ctx, n.obra_id) || ehCliente(ctx, n.empresa_id)) negar("Sem permissão para registrar RDO nesta obra");
			validarRdo(n);
			const o = ctx.banco.achar("obras", n.obra_id);
			if (!o || o.empresa_id !== n.empresa_id) referencia("Obra não pertence à empresa");
			if (o.arquivado_em) invalido("Não é possível registrar RDO em obra arquivada");
			n.status = (_n$status2 = n.status) !== null && _n$status2 !== void 0 ? _n$status2 : "rascunho";
			if (!["rascunho", "em_preenchimento"].includes(String(n.status))) invalido("Um RDO novo começa como rascunho ou em preenchimento");
			n.numero = proximoNumeroObra(ctx, n.empresa_id, n.obra_id, "rdo");
			Object.assign(n, {
				revisao: 0,
				rdo_origem_id: null,
				substituido_por: null,
				motivo_revisao: null,
				motivo_status: null,
				aprovado_em: null,
				aprovado_por: null,
				status_alterado_em: ctx.agora,
				status_alterado_por: uid(ctx),
				arquivado_em: null,
				arquivado_por: null
			});
			unicoPorData(ctx, n);
		},
		podeAtualizar: podeVerRdo,
		atualizar(ctx, a, n) {
			var _a$arquivado_em2, _n$arquivado_em2;
			validarRdo(n);
			for (const c of [
				"obra_id",
				"numero",
				"revisao",
				"rdo_origem_id",
				"substituido_por",
				"motivo_revisao",
				"aprovado_em",
				"aprovado_por"
			]) if (diferente(a[c], n[c])) negar("Campos de controle do RDO não podem ser alterados");
			if (a.substituido_por) negar("Esta revisão do RDO foi substituída por uma nova e não pode ser alterada");
			const editor = editorRdo(ctx, n, a);
			const cliente = ehCliente(ctx, n.empresa_id);
			const aprovar = tem(ctx, n.empresa_id, "rdo", "aprovar");
			const assinar = tem(ctx, n.empresa_id, "rdo", "assinar");
			if (diferente(conteudoRdo(a), conteudoRdo(n))) {
				if (!RDO_EDITAVEIS.includes(String(a.status)) && !(a.status === "aguardando_revisao" && tem(ctx, a.empresa_id, "rdo", "editar"))) negar("RDO bloqueado para edição neste status. Para corrigir, gere uma nova revisão.");
				if (!editor) negar("Sem permissão para editar este RDO");
			}
			if (((_a$arquivado_em2 = a.arquivado_em) !== null && _a$arquivado_em2 !== void 0 ? _a$arquivado_em2 : null) !== ((_n$arquivado_em2 = n.arquivado_em) !== null && _n$arquivado_em2 !== void 0 ? _n$arquivado_em2 : null) && !RDO_EDITAVEIS.includes(String(a.status))) negar("Somente RDO em elaboração pode ser arquivado");
			if (diferente(a.capa_id, n.capa_id)) {
				if (!RDO_EDITAVEIS.includes(String(a.status)) && !(a.status === "aguardando_revisao" && tem(ctx, a.empresa_id, "rdo", "editar"))) negar("A foto de capa só pode ser trocada com o RDO em elaboração ou em revisão");
				if (!editor) negar("Sem permissão para editar este RDO");
				if (n.capa_id) validarCapa(ctx, n);
			}
			if (n.status !== a.status) {
				const de = String(a.status), para = String(n.status);
				um(para, RDO_STATUS, "Status inválido");
				let ok = null;
				if (RDO_EDITAVEIS.includes(de) && [
					"rascunho",
					"em_preenchimento",
					"aguardando_revisao"
				].includes(para)) ok = editor;
				else if (de === "aguardando_revisao" && para === "em_preenchimento") ok = editor;
				else if (de === "aguardando_revisao" && ["devolvido", "aguardando_assinatura"].includes(para)) ok = aprovar && !cliente;
				else if (de === "aguardando_assinatura" && para === "devolvido") ok = aprovar && !cliente;
				else if (de === "aguardando_assinatura" && para === "aguardando_aprovacao_cliente") ok = (aprovar || assinar) && !cliente;
				else if (de === "aguardando_assinatura" && para === "aprovado") ok = aprovar && !cliente;
				else if (de === "aguardando_aprovacao_cliente" && ["aprovado", "reprovado"].includes(para)) ok = aprovar;
				else if (de === "aprovado" && para === "finalizado") ok = aprovar && !cliente;
				if (ok === null) invalido(`Mudança de status não permitida: ${de} → ${para}`);
				if (!ok) negar(`Sem permissão para mudar o RDO de ${de} para ${para}`);
				const ass = ctx.banco.onde("assinaturas", (s) => s.entidade === "rdo" && s.entidade_id === a.id).length;
				if (de === "aguardando_assinatura" && ["aguardando_aprovacao_cliente", "aprovado"].includes(para) && ass === 0) invalido("O RDO precisa de pelo menos uma assinatura antes de seguir");
				if (["devolvido", "reprovado"].includes(para)) {
					if (tam(n.motivo_status) < 5) invalido("Informe o motivo (mínimo 5 caracteres)");
				} else if (!diferente(n.motivo_status, a.motivo_status)) n.motivo_status = null;
				if (para === "aprovado") {
					n.aprovado_em = ctx.agora;
					n.aprovado_por = uid(ctx);
				}
				n.status_alterado_em = ctx.agora;
				n.status_alterado_por = uid(ctx);
			} else if (diferente(n.motivo_status, a.motivo_status)) invalido("O motivo só pode ser informado junto com a mudança de status");
			arquivamento(ctx, a, n, "rdo");
			if (!podeVerObraId(ctx, n.obra_id)) negar("Sem acesso a esta obra");
			unicoPorData(ctx, n);
		}
	};
	const TIPOS_OC = [
		"seguranca",
		"acidente",
		"quase_acidente",
		"qualidade",
		"nao_conformidade",
		"ambiental",
		"atraso",
		"clima",
		"material",
		"equipamento",
		"projeto",
		"cliente",
		"outro"
	];
	const podeVerOcorrencia = (ctx, l) => tem(ctx, l.empresa_id, "ocorrencias", "ver") && podeVerObraId(ctx, l.obra_id) && (!ehCliente(ctx, l.empresa_id) || l.visivel_cliente === true && l.status !== "cancelada");
	function validarOcorrencia(ctx, n) {
		var _n$tipo, _n$gravidade, _n$visivel_cliente, _n$ocorrida_em;
		if (tam(n.titulo) < 3 || tam(n.titulo) > 200) invalido("O título deve ter entre 3 e 200 caracteres");
		if (tam(n.descricao) < 5 || tam(n.descricao) > 1e4) invalido("A descrição deve ter entre 5 e 10.000 caracteres");
		n.tipo = (_n$tipo = n.tipo) !== null && _n$tipo !== void 0 ? _n$tipo : "outro";
		um(n.tipo, TIPOS_OC, "Tipo de ocorrência inválido");
		n.gravidade = (_n$gravidade = n.gravidade) !== null && _n$gravidade !== void 0 ? _n$gravidade : "media";
		um(n.gravidade, [
			"baixa",
			"media",
			"alta",
			"critica"
		], "Gravidade inválida");
		n.visivel_cliente = (_n$visivel_cliente = n.visivel_cliente) !== null && _n$visivel_cliente !== void 0 ? _n$visivel_cliente : false;
		n.ocorrida_em = (_n$ocorrida_em = n.ocorrida_em) !== null && _n$ocorrida_em !== void 0 ? _n$ocorrida_em : ctx.agora;
		if (!ehDataHora(n.ocorrida_em)) invalido("Data da ocorrência inválida");
		if (Date.parse(String(n.ocorrida_em)) > Date.parse(ctx.agora) + 3e5) invalido("A data da ocorrência não pode estar no futuro");
		dataOpc(n.prazo_tratativa, "Prazo");
		max(n.local, 200, "Local");
		for (const c of [
			"acao_imediata",
			"causa",
			"acao_corretiva"
		]) max(n[c], 5e3, c);
		coordenadas(n);
		if (n.os_id || n.atividade_id || n.inspecao_id) invalido("Vínculo com OS, atividade ou inspeção ainda não está disponível nesta versão");
		if (n.responsavel_id && !membroDaEmpresa(ctx, n.responsavel_id, n.empresa_id)) referencia("Responsável não pertence à empresa");
		if (n.rdo_id) {
			const r = ctx.banco.achar("rdos", n.rdo_id);
			if (!r || r.obra_id !== n.obra_id) referencia("RDO vinculado não pertence a esta obra");
		}
	}
	const evento = (ctx, n, de, para, motivo) => {
		var _membroDe$id, _membroDe2;
		const e = {
			de,
			para,
			em: ctx.agora,
			por: uid(ctx),
			membro: (_membroDe$id = (_membroDe2 = membroDe(ctx, n.empresa_id)) === null || _membroDe2 === void 0 ? void 0 : _membroDe2.id) !== null && _membroDe$id !== void 0 ? _membroDe$id : null
		};
		if (motivo) e.motivo = motivo;
		return Object.fromEntries(Object.entries(e).filter(([k, v]) => v !== null || k === "de"));
	};
	const ocorrencias = {
		ver: podeVerOcorrencia,
		inserir(ctx, n) {
			var _n$status3, _membroDe$id2, _membroDe3;
			if (!tem(ctx, n.empresa_id, "ocorrencias", "criar") || !podeVerObraId(ctx, n.obra_id)) negar("Sem permissão para registrar ocorrências nesta obra");
			if (ehCliente(ctx, n.empresa_id)) negar("Usuários do tipo cliente não registram ocorrências");
			validarOcorrencia(ctx, n);
			const o = ctx.banco.achar("obras", n.obra_id);
			if (!o || o.empresa_id !== n.empresa_id || o.arquivado_em) referencia("Obra não encontrada ou arquivada");
			n.status = (_n$status3 = n.status) !== null && _n$status3 !== void 0 ? _n$status3 : "aberta";
			if (n.status !== "aberta") invalido("Uma ocorrência nova começa como aberta");
			if (!tem(ctx, n.empresa_id, "ocorrencias", "editar")) Object.assign(n, {
				responsavel_id: null,
				causa: null,
				acao_corretiva: null,
				prazo_tratativa: null,
				visivel_cliente: false
			});
			n.numero = proximoNumeroObra(ctx, n.empresa_id, n.obra_id, "ocorrencia");
			n.historico = [{
				de: null,
				para: "aberta",
				em: ctx.agora,
				por: uid(ctx),
				membro: (_membroDe$id2 = (_membroDe3 = membroDe(ctx, n.empresa_id)) === null || _membroDe3 === void 0 ? void 0 : _membroDe3.id) !== null && _membroDe$id2 !== void 0 ? _membroDe$id2 : null
			}];
			Object.assign(n, {
				resolvida_em: null,
				encerrada_em: null,
				encerrada_por: null,
				motivo_status: null,
				arquivado_em: null,
				arquivado_por: null
			});
		},
		podeAtualizar: podeVerOcorrencia,
		atualizar(ctx, a, n) {
			var _a$arquivado_em3, _n$arquivado_em3;
			const cliente = ehCliente(ctx, n.empresa_id);
			const editar = tem(ctx, n.empresa_id, "ocorrencias", "editar") && !cliente;
			const aprovar = tem(ctx, n.empresa_id, "ocorrencias", "aprovar") && !cliente;
			const cancelar = tem(ctx, n.empresa_id, "ocorrencias", "cancelar") && !cliente;
			const autor = a.criado_por === uid(ctx);
			validarOcorrencia(ctx, n);
			for (const c of [
				"obra_id",
				"numero",
				"historico",
				"resolvida_em",
				"encerrada_em",
				"encerrada_por"
			]) if (diferente(a[c], n[c])) negar("Campos de controle da ocorrência não podem ser alterados");
			const conteudo = [
				"titulo",
				"descricao",
				"tipo",
				"gravidade",
				"ocorrida_em",
				"local",
				"rdo_id",
				"os_id",
				"atividade_id",
				"acao_imediata",
				"latitude",
				"longitude"
			];
			const tratativa = [
				"responsavel_id",
				"causa",
				"acao_corretiva",
				"prazo_tratativa",
				"visivel_cliente"
			];
			const mudou = (cs) => cs.some((c) => diferente(c === "ocorrida_em" ? Date.parse(String(a[c])) : a[c], c === "ocorrida_em" ? Date.parse(String(n[c])) : n[c]));
			const conteudoMudou = mudou(conteudo), tratMudou = mudou(tratativa);
			if (conteudoMudou && !(editar || autor && a.status === "aberta")) negar("Sem permissão para alterar esta ocorrência");
			if (tratMudou && !editar) negar("Somente quem gerencia ocorrências registra a tratativa");
			if ((conteudoMudou || tratMudou) && ["encerrada", "cancelada"].includes(String(a.status))) negar("Ocorrência encerrada ou cancelada não pode ser alterada");
			if (n.status !== a.status) {
				var _n$motivo_status, _ref2;
				const de = String(a.status), para = String(n.status);
				let ok = null;
				if (de === "aberta" && para === "em_tratativa") ok = editar;
				else if (["aberta", "em_tratativa"].includes(de) && para === "resolvida") ok = editar;
				else if (de === "resolvida" && para === "encerrada") ok = aprovar;
				else if (de === "resolvida" && para === "em_tratativa") ok = aprovar;
				else if (de === "encerrada" && para === "em_tratativa") ok = aprovar;
				else if (["aberta", "em_tratativa"].includes(de) && para === "cancelada") ok = cancelar;
				if (ok === null) invalido(`Mudança de status não permitida: ${de} → ${para}`);
				if (!ok) negar(`Sem permissão para mudar a ocorrência de ${de} para ${para}`);
				const motivoNovo = diferente(n.motivo_status, a.motivo_status) ? String((_n$motivo_status = n.motivo_status) !== null && _n$motivo_status !== void 0 ? _n$motivo_status : "").trim() || null : null;
				if (para === "cancelada" || para === "em_tratativa" && ["resolvida", "encerrada"].includes(de)) {
					if (tam(n.motivo_status) < 5) invalido("Informe o motivo (mínimo 5 caracteres)");
				} else if (!diferente(n.motivo_status, a.motivo_status)) n.motivo_status = null;
				if (para === "resolvida") {
					if (tam(n.acao_corretiva) < 5) invalido("Para resolver, descreva a ação corretiva");
					n.resolvida_em = ctx.agora;
				}
				if (para === "encerrada") {
					n.encerrada_em = ctx.agora;
					n.encerrada_por = uid(ctx);
				}
				if (para === "em_tratativa") {
					n.resolvida_em = null;
					n.encerrada_em = null;
					n.encerrada_por = null;
				}
				n.historico = [...(_ref2 = a.historico) !== null && _ref2 !== void 0 ? _ref2 : [], evento(ctx, n, de, para, motivoNovo)];
			} else if (diferente(n.motivo_status, a.motivo_status)) invalido("O motivo só pode ser informado junto com a mudança de status");
			if (((_a$arquivado_em3 = a.arquivado_em) !== null && _a$arquivado_em3 !== void 0 ? _a$arquivado_em3 : null) !== ((_n$arquivado_em3 = n.arquivado_em) !== null && _n$arquivado_em3 !== void 0 ? _n$arquivado_em3 : null) && !["encerrada", "cancelada"].includes(String(a.status))) negar("Somente ocorrência encerrada ou cancelada pode ser arquivada");
			arquivamento(ctx, a, n, "ocorrencias");
		}
	};
	const CAT_DOC = [
		"projeto",
		"contrato",
		"aditivo",
		"art_rrt",
		"alvara_licenca",
		"memorial",
		"orcamento",
		"cronograma",
		"laudo",
		"manual",
		"seguranca",
		"nota_fiscal",
		"outro"
	];
	const podeVerDocumento = (ctx, l) => tem(ctx, l.empresa_id, "documentos", "ver") && podeVerObraId(ctx, l.obra_id) && (!ehCliente(ctx, l.empresa_id) || l.visivel_cliente === true);
	function validarDocumento(n) {
		var _n$categoria, _n$visivel_cliente2;
		if (tam(n.titulo) < 3 || tam(n.titulo) > 200) invalido("O título deve ter entre 3 e 200 caracteres");
		n.categoria = (_n$categoria = n.categoria) !== null && _n$categoria !== void 0 ? _n$categoria : "outro";
		um(n.categoria, CAT_DOC, "Categoria de documento inválida");
		max(n.descricao, 5e3, "Descrição");
		max(n.revisao, 20, "Revisão");
		dataOpc(n.validade, "Validade");
		n.visivel_cliente = (_n$visivel_cliente2 = n.visivel_cliente) !== null && _n$visivel_cliente2 !== void 0 ? _n$visivel_cliente2 : false;
		if (!n.arquivo_id) invalido("Selecione o arquivo do documento");
	}
	function arquivoVisivel(ctx, l) {
		if (!podeVerObraId(ctx, l.obra_id)) return false;
		switch (l.entidade) {
			case "rdo": {
				const r = ctx.banco.achar("rdos", l.entidade_id);
				return !!r && podeVerRdo(ctx, r);
			}
			case "ocorrencia": {
				const o = ctx.banco.achar("ocorrencias", l.entidade_id);
				return !!o && podeVerOcorrencia(ctx, o);
			}
			case "documento": return ctx.banco.onde("documentos", (d) => d.arquivo_id === l.id).some((d) => podeVerDocumento(ctx, d)) || l.criado_por === uid(ctx) && tem(ctx, l.empresa_id, "documentos", "criar");
			case "obra": return tem(ctx, l.empresa_id, "galeria", "ver");
			default: return false;
		}
	}
	function regrasArquivo(ctx, n, a) {
		var _n$marcado;
		const o = ctx.banco.achar("obras", n.obra_id);
		if (!o || o.empresa_id !== n.empresa_id) referencia("Obra não pertence à empresa");
		if (ehCliente(ctx, n.empresa_id)) negar("Usuários do tipo cliente não enviam arquivos");
		um(n.entidade, [
			"rdo",
			"obra",
			"ocorrencia",
			"documento",
			"os",
			"atividade"
		], "Origem do arquivo inválida");
		if (["os", "atividade"].includes(String(n.entidade))) invalido("Fotos de OS e atividades ficam para a próxima versão");
		um(n.tipo, [
			"foto",
			"video",
			"documento"
		], "Tipo de arquivo inválido");
		if (!(Number(n.tamanho) >= 1 && Number(n.tamanho) <= 26214400)) invalido("Arquivo acima de 25 MB");
		if (n.sha256 !== null && n.sha256 !== void 0 && !/^[0-9a-f]{64}$/.test(String(n.sha256))) invalido("Resumo SHA-256 inválido");
		if (tam(n.mime) === 0) invalido("Tipo do arquivo (mime) ausente");
		max(n.legenda, 500, "Legenda");
		max(n.album, 80, "Álbum");
		max(n.nome, 255, "Nome");
		if (n.etapa !== null && n.etapa !== void 0) um(n.etapa, [
			"antes",
			"durante",
			"depois"
		], "Etapa inválida");
		n.marcado = (_n$marcado = n.marcado) !== null && _n$marcado !== void 0 ? _n$marcado : false;
		coordenadas(n);
		if (!a) {
			var _n$caminho;
			if (!String((_n$caminho = n.caminho) !== null && _n$caminho !== void 0 ? _n$caminho : "").startsWith(`${n.empresa_id}/obras/${n.obra_id}/`)) invalido("Caminho do arquivo inválido");
		} else if ([
			"caminho",
			"entidade",
			"entidade_id",
			"obra_id",
			"sha256",
			"tamanho",
			"marcado"
		].some((c) => diferente(a[c], n[c]))) negar("O arquivo não pode ser trocado; envie um novo");
		const op = a ? "editar" : "criar";
		if (n.entidade === "rdo") {
			const r = ctx.banco.achar("rdos", n.entidade_id);
			if (!r || r.obra_id !== n.obra_id) referencia("RDO do arquivo não encontrado nesta obra");
			const emRevisao = r.status === "aguardando_revisao" && tem(ctx, n.empresa_id, "rdo", "editar");
			if (r.substituido_por || !(RDO_EDITAVEIS.includes(String(r.status)) || emRevisao)) negar("RDO bloqueado: fotos só podem ser alteradas com o RDO em elaboração ou em revisão. Depois disso, gere uma nova revisão.");
			if (!(tem(ctx, n.empresa_id, "rdo", "editar") || tem(ctx, n.empresa_id, "rdo", "criar") && r.criado_por === uid(ctx))) negar("Sem permissão para anexar arquivos a este RDO");
		} else if (n.entidade === "ocorrencia") {
			const oc = ctx.banco.achar("ocorrencias", n.entidade_id);
			if (!oc || oc.obra_id !== n.obra_id) referencia("Ocorrência do arquivo não encontrada nesta obra");
			if (["encerrada", "cancelada"].includes(String(oc.status))) negar("Ocorrência encerrada: fotos não podem ser alteradas");
			if (!(tem(ctx, n.empresa_id, "ocorrencias", "editar") || tem(ctx, n.empresa_id, "ocorrencias", "criar") && oc.criado_por === uid(ctx))) negar("Sem permissão para anexar fotos a esta ocorrência");
		} else if (n.entidade === "documento") {
			if (n.tipo !== "documento") invalido("Arquivo de documento deve ser do tipo documento");
			if (!tem(ctx, n.empresa_id, "documentos", op)) negar(a ? "Sem permissão para alterar documentos" : "Sem permissão para enviar documentos");
		} else if (!tem(ctx, n.empresa_id, "galeria", op) && !(a && a.criado_por === uid(ctx))) negar("Sem permissão para enviar fotos à galeria");
		if (!a && ctx.banco.onde("arquivos", (x) => x.entidade_id === n.entidade_id && x.caminho === n.caminho).length) duplicado("duplicate key value violates unique constraint \"arquivos_entidade_id_caminho_key\"");
	}
	const REGRAS = {
		clientes,
		categorias_obra,
		obras,
		obra_financeiro,
		rdos,
		ocorrencias,
		documentos: {
			ver: podeVerDocumento,
			inserir(ctx, n) {
				var _documento_origem_id;
				if (ehCliente(ctx, n.empresa_id)) negar("Usuários do tipo cliente não alteram documentos");
				if (!tem(ctx, n.empresa_id, "documentos", "criar") || !podeVerObraId(ctx, n.obra_id)) negar("Sem permissão para enviar documentos");
				validarDocumento(n);
				const o = ctx.banco.achar("obras", n.obra_id);
				if (!o || o.empresa_id !== n.empresa_id || o.arquivado_em) referencia("Obra não encontrada ou arquivada");
				n.substituido_por = null;
				n.arquivado_em = null;
				n.arquivado_por = null;
				if (!n.documento_origem_id) {
					n.versao_doc = 1;
					return;
				}
				const ant = ctx.banco.onde("documentos", (d) => {
					var _d$documento_origem_i;
					return ((_d$documento_origem_i = d.documento_origem_id) !== null && _d$documento_origem_i !== void 0 ? _d$documento_origem_i : d.id) === n.documento_origem_id && !d.substituido_por;
				})[0];
				if (!ant || ant.obra_id !== n.obra_id) referencia("Documento original não encontrado nesta obra");
				if (!tem(ctx, n.empresa_id, "documentos", "editar")) negar("Sem permissão para enviar nova versão");
				n.documento_origem_id = (_documento_origem_id = ant.documento_origem_id) !== null && _documento_origem_id !== void 0 ? _documento_origem_id : ant.id;
				n.versao_doc = Number(ant.versao_doc) + 1;
			},
			depoisInserir(ctx, n) {
				if (!n.documento_origem_id) return;
				const ant = ctx.banco.onde("documentos", (d) => {
					var _d$documento_origem_i2;
					return ((_d$documento_origem_i2 = d.documento_origem_id) !== null && _d$documento_origem_i2 !== void 0 ? _d$documento_origem_i2 : d.id) === n.documento_origem_id && !d.substituido_por && d.id !== n.id;
				})[0];
				if (ant) atualizarInterno(ctx, "documentos", ant, { substituido_por: n.id });
			},
			podeAtualizar: podeVerDocumento,
			atualizar(ctx, a, n) {
				if (ehCliente(ctx, n.empresa_id)) negar("Usuários do tipo cliente não alteram documentos");
				for (const c of [
					"obra_id",
					"arquivo_id",
					"versao_doc",
					"documento_origem_id",
					"substituido_por"
				]) if (diferente(a[c], n[c])) negar("O arquivo do documento não pode ser trocado: envie uma nova versão");
				validarDocumento(n);
				if ([
					"titulo",
					"categoria",
					"descricao",
					"revisao",
					"validade",
					"visivel_cliente"
				].some((c) => diferente(a[c], n[c]))) {
					if (!tem(ctx, n.empresa_id, "documentos", "editar")) negar("Sem permissão para alterar documentos");
					if (a.substituido_por) negar("Versão substituída não pode ser alterada");
				}
				arquivamento(ctx, a, n, "documentos");
			}
		},
		arquivos: {
			ver: arquivoVisivel,
			inserir(ctx, n) {
				if (!podeVerObraId(ctx, n.obra_id)) negar("Sem acesso a esta obra");
				regrasArquivo(ctx, n, null);
			},
			podeAtualizar: (ctx, a) => podeVerObraId(ctx, a.obra_id) && arquivoVisivel(ctx, a),
			atualizar(ctx, a, n) {
				var _a$arquivado_em4, _n$arquivado_em4, _String;
				regrasArquivo(ctx, n, a);
				if (((_a$arquivado_em4 = a.arquivado_em) !== null && _a$arquivado_em4 !== void 0 ? _a$arquivado_em4 : null) === ((_n$arquivado_em4 = n.arquivado_em) !== null && _n$arquivado_em4 !== void 0 ? _n$arquivado_em4 : null)) return;
				const modulo = (_String = {
					rdo: "rdo",
					ocorrencia: "ocorrencias",
					documento: "documentos"
				}[String(n.entidade)]) !== null && _String !== void 0 ? _String : "galeria";
				if (!(tem(ctx, n.empresa_id, modulo, "arquivar") || ["rdo", "ocorrencia"].includes(String(n.entidade)) && tem(ctx, n.empresa_id, modulo, "editar") || a.criado_por === uid(ctx))) negar("Sem permissão para retirar este arquivo");
				if (n.arquivado_em) {
					if (tam(n.motivo_arquivamento) < 5) invalido("Informe a justificativa (mínimo 5 caracteres)");
					n.arquivado_em = ctx.agora;
					n.arquivado_por = uid(ctx);
				} else {
					n.arquivado_por = null;
					n.motivo_arquivamento = null;
				}
			}
		},
		assinaturas: {
			ver(ctx, l) {
				if (l.entidade !== "rdo") return false;
				const r = ctx.banco.achar("rdos", l.entidade_id);
				return !!r && podeVerRdo(ctx, r);
			},
			inserir(ctx, n) {
				var _n$imagem;
				if (!podeVerObraId(ctx, n.obra_id)) negar("Sem acesso a esta obra");
				um(n.entidade, ["rdo", "os"], "Documento a assinar inválido");
				if (n.entidade !== "rdo") invalido("Assinatura de OS fica para a próxima versão");
				if (!tem(ctx, n.empresa_id, "rdo", "assinar")) negar("Sem permissão para assinar");
				if (tam(n.papel) < 2 || tam(n.papel) > 60) invalido("Informe o papel de quem assina");
				if (tam(n.nome) < 3 || tam(n.nome) > 120) invalido("Informe o nome de quem assina");
				max(n.documento, 30, "Documento");
				const img = String((_n$imagem = n.imagem) !== null && _n$imagem !== void 0 ? _n$imagem : "");
				if (!img.startsWith("data:image/png;base64,") || img.length < 200 || img.length > 4e5) invalido("Assinatura inválida: desenhe novamente");
				if (n.declaracao_aceita !== true) invalido("É preciso aceitar a declaração para assinar");
				coordenadas(n);
				const r = ctx.banco.achar("rdos", n.entidade_id);
				if (!r || r.empresa_id !== n.empresa_id || r.obra_id !== n.obra_id) referencia("RDO não encontrado");
				if (!podeVerObraId(ctx, r.obra_id)) negar("Sem acesso a esta obra");
				if (r.substituido_por || !["aguardando_assinatura", "aguardando_aprovacao_cliente"].includes(String(r.status))) invalido("Este RDO não está aguardando assinaturas");
				const ja = ctx.banco.onde("assinaturas", (s) => s.entidade === "rdo" && s.entidade_id === r.id);
				if (ja.length >= 6) invalido("O RDO já possui o máximo de 6 assinaturas");
				if (ja.some((s) => s.user_id === uid(ctx))) duplicado("duplicate key value violates unique constraint \"assinaturas_entidade_entidade_id_user_id_key\"");
				n.hash_conteudo = hashRdo(r);
				n.ip = null;
				n.user_agent = ctx.userAgent ? ctx.userAgent.slice(0, 400) : null;
				n.user_id = uid(ctx);
				n.registrado_em = ctx.agora;
				n.criado_em = ctx.agora;
				n.criado_por = uid(ctx);
				if (n.assinado_no_dispositivo_em !== null && n.assinado_no_dispositivo_em !== void 0 && !ehDataHora(n.assinado_no_dispositivo_em)) n.assinado_no_dispositivo_em = null;
			},
			podeAtualizar: () => true,
			atualizar() {
				negar("Assinaturas não podem ser alteradas nem excluídas");
			}
		}
	};
	/** Tabelas que o aplicativo lê e grava pela sincronização. */
	const TABELAS_SYNC = /* @__PURE__ */ new Set([
		"obras",
		"clientes",
		"obra_financeiro",
		"rdos",
		"arquivos",
		"assinaturas",
		"ocorrencias",
		"documentos"
	]);
	const SEM_CARIMBO = /* @__PURE__ */ new Set([
		"assinaturas",
		"sequencias",
		"auditoria",
		"sessoes",
		"usuarios"
	]);
	function carimboInsercao(ctx, t, n) {
		if (SEM_CARIMBO.has(t)) return;
		n.criado_em = ctx.agora;
		n.criado_por = uid(ctx);
		n.atualizado_em = ctx.agora;
		n.atualizado_por = uid(ctx);
		n.versao = 1;
	}
	function carimboAlteracao(ctx, t, a, n) {
		var _a$versao;
		if (SEM_CARIMBO.has(t)) return;
		if (diferente(a.empresa_id, n.empresa_id)) negar("A empresa de um registro não pode ser alterada");
		n.criado_em = a.criado_em;
		n.criado_por = a.criado_por;
		n.atualizado_em = ctx.agora;
		n.atualizado_por = uid(ctx);
		n.versao = Number((_a$versao = a.versao) !== null && _a$versao !== void 0 ? _a$versao : 0) + 1;
	}
	const IGNORAR_AUDITORIA = /* @__PURE__ */ new Set([
		"atualizado_em",
		"atualizado_por",
		"versao"
	]);
	const resumir = (t, l) => {
		if (!l) return null;
		const r = { ...l };
		if (t === "assinaturas" && r.imagem) r.imagem = "[imagem da assinatura]";
		return r;
	};
	/** Registro imutável de quem alterou o quê (tg_auditoria). Em alterações guarda só os campos alterados. */
	function auditar(ctx, t, a, n) {
		var _ref3, _n$id;
		let acao = a ? "UPDATE" : "INSERT";
		let campos = null;
		let antes = resumir(t, a), depois = resumir(t, n);
		if (a) {
			campos = Object.keys(n).filter((k) => !IGNORAR_AUDITORIA.has(k) && diferente(a[k], n[k]));
			if (!campos.length) return;
			if (campos.includes("arquivado_em")) acao = n.arquivado_em ? "ARQUIVAR" : "DESARQUIVAR";
			const so = (l) => l && Object.fromEntries([
				...campos,
				"id",
				"nome",
				"titulo"
			].filter((k) => k in l).map((k) => [k, l[k]]));
			antes = so(antes);
			depois = so(depois);
		}
		const id = String((_ref3 = (_n$id = n.id) !== null && _n$id !== void 0 ? _n$id : n.obra_id) !== null && _ref3 !== void 0 ? _ref3 : "");
		const empresa = t === "empresas" ? n.id : n.empresa_id;
		ctx.banco.anexar("auditoria", {
			id: ctx.amb.uuid(),
			empresa_id: empresa !== null && empresa !== void 0 ? empresa : null,
			tabela: t,
			registro_id: id,
			acao,
			usuario_id: uid(ctx),
			dados_anteriores: antes,
			dados_novos: depois,
			campos_alterados: campos,
			criado_em: ctx.agora
		});
	}
	/** Alteração feita pelo próprio servidor (sem as regras de permissão do usuário). */
	function atualizarInterno(ctx, t, a, patch) {
		const n = {
			...a,
			...patch
		};
		carimboAlteracao(ctx, t, a, n);
		ctx.banco.atualizar(t, n);
		auditar(ctx, t, a, n);
		return n;
	}
	function inserirInterno(ctx, t, n) {
		carimboInsercao(ctx, t, n);
		ctx.banco.inserir(t, n);
		auditar(ctx, t, null, n);
		return n;
	}
	// src/servidor/nucleo.ts
	const VERSAO_SERVIDOR = "1.0.6";
	const DIAS_SESSAO = 30;
	const CATEGORIAS_PADRAO = [
		"Construção civil",
		"Reforma",
		"Ampliação",
		"Acabamento",
		"Instalação elétrica",
		"Instalação hidráulica",
		"Fundação e estrutura",
		"Cobertura",
		"Pintura",
		"Manutenção predial",
		"Serviços de engenharia",
		"Outros"
	];
	/** Ações que só leem (no Apps Script rodam sem a trava de gravação). */
	const SOMENTE_LEITURA = /* @__PURE__ */ new Set([
		"sessao",
		"listar",
		"buscar",
		"baixarArquivo",
		"dashboard",
		"categorias",
		"diretorio",
		"usuarios.listar",
		"auditoria.listar",
		"ping",
		"lote"
	]);
	const LIMITE_LOTE = 40;
	function executar(armazem, amb, req) {
		var _req$userAgent;
		const banco = new Banco(armazem);
		const ctx = {
			banco,
			amb,
			usuario: null,
			agora: amb.agora().toISOString(),
			userAgent: (_req$userAgent = req.userAgent) !== null && _req$userAgent !== void 0 ? _req$userAgent : null
		};
		try {
			var _req$dados, _dados$idToken, _r;
			const dados = (_req$dados = req.dados) !== null && _req$dados !== void 0 ? _req$dados : {};
			let r;
			if (req.acao === "ping") r = {
				versao: VERSAO_SERVIDOR,
				agora: ctx.agora
			};
			else if (req.acao === "login") r = login(ctx, String((_dados$idToken = dados.idToken) !== null && _dados$idToken !== void 0 ? _dados$idToken : ""));
			else {
				ctx.usuario = autenticar(ctx, req.token);
				if (req.acao === "sair") {
					sair(ctx, String(req.token));
					banco.confirmar();
					return {
						ok: true,
						dados: null
					};
				}
				if (req.acao === "lote") return {
					ok: true,
					dados: lote(ctx, dados.chamadas)
				};
				const f = ACOES[req.acao];
				if (!f) invalido("Ação desconhecida");
				r = f(ctx, dados);
			}
			banco.confirmar();
			return {
				ok: true,
				dados: (_r = r) !== null && _r !== void 0 ? _r : null
			};
		} catch (e) {
			var _message;
			banco.descartar();
			if (e instanceof ErroApi) return {
				ok: false,
				erro: {
					code: e.code,
					message: e.message
				}
			};
			if (e instanceof ErroCampo) return {
				ok: false,
				erro: {
					code: "23514",
					message: e.message
				}
			};
			return {
				ok: false,
				erro: {
					code: "XX000",
					message: `Erro interno do servidor: ${(_message = e === null || e === void 0 ? void 0 : e.message) !== null && _message !== void 0 ? _message : e}`
				}
			};
		}
	}
	function lote(ctx, chamadas) {
		if (!Array.isArray(chamadas) || chamadas.length > LIMITE_LOTE) invalido(`Lote inválido (até ${LIMITE_LOTE} leituras)`);
		return chamadas.map((c) => {
			try {
				var _c$acao, _ACOES$acao, _c$dados;
				const acao = String((_c$acao = c === null || c === void 0 ? void 0 : c.acao) !== null && _c$acao !== void 0 ? _c$acao : "");
				if (!SOMENTE_LEITURA.has(acao) || acao === "lote" || acao === "ping") invalido("Só leituras podem ir em lote");
				return {
					ok: true,
					dados: (_ACOES$acao = ACOES[acao](ctx, (_c$dados = c.dados) !== null && _c$dados !== void 0 ? _c$dados : {})) !== null && _ACOES$acao !== void 0 ? _ACOES$acao : null
				};
			} catch (e) {
				var _message2;
				if (e instanceof ErroApi) return {
					ok: false,
					erro: {
						code: e.code,
						message: e.message
					}
				};
				if (e instanceof ErroCampo) return {
					ok: false,
					erro: {
						code: "23514",
						message: e.message
					}
				};
				return {
					ok: false,
					erro: {
						code: "XX000",
						message: `Erro interno do servidor: ${(_message2 = e === null || e === void 0 ? void 0 : e.message) !== null && _message2 !== void 0 ? _message2 : e}`
					}
				};
			}
		});
	}
	function login(ctx, idToken) {
		var _ctx$banco$onde$, _ref;
		if (!idToken) invalido("Token do Google ausente");
		let g;
		try {
			g = ctx.amb.verificarTokenGoogle(idToken);
		} catch (e) {
			negar(`Não foi possível confirmar o login com o Google: ${e.message}`);
		}
		if (!g.email_verificado) negar("O e-mail desta conta Google não está verificado");
		const email = g.email.trim().toLowerCase();
		let usuario = (_ctx$banco$onde$ = ctx.banco.onde("usuarios", (u) => u.email === email)[0]) !== null && _ctx$banco$onde$ !== void 0 ? _ctx$banco$onde$ : null;
		if (!(ctx.banco.todas("membros").length > 0)) {
			var _usuario;
			if (email !== ctx.amb.emailAdministrador.trim().toLowerCase()) negar("Este aplicativo ainda não foi configurado pelo administrador.");
			usuario = (_usuario = usuario) !== null && _usuario !== void 0 ? _usuario : criarUsuario(ctx, email, g.nome);
			ctx.usuario = usuario;
			criarEmpresaInicial(ctx, usuario, g.nome);
		}
		if (!usuario) negar("Seu e-mail não tem acesso. Peça ao administrador para liberar.");
		if (!ctx.banco.onde("membros", (m) => m.user_id === usuario.id && m.ativo === true).length) negar("Seu acesso está desativado. Fale com o administrador.");
		if (g.nome && !usuario.nome) {
			usuario.nome = g.nome;
			ctx.banco.atualizar("usuarios", usuario);
		}
		const token = ctx.amb.segredo();
		const expira = new Date(Date.parse(ctx.agora) + DIAS_SESSAO * 864e5).toISOString();
		ctx.banco.inserir("sessoes", {
			id: sha256Hex(token),
			usuario_id: usuario.id,
			email,
			criado_em: ctx.agora,
			expira_em: expira
		});
		ctx.usuario = {
			id: String(usuario.id),
			email,
			nome: (_ref = usuario.nome) !== null && _ref !== void 0 ? _ref : null
		};
		return {
			token,
			expira_em: expira,
			...sessao(ctx)
		};
	}
	function criarUsuario(ctx, email, nome) {
		const u = {
			id: ctx.amb.uuid(),
			email,
			nome: nome !== null && nome !== void 0 ? nome : null,
			criado_em: ctx.agora
		};
		ctx.banco.inserir("usuarios", u);
		return u;
	}
	function criarEmpresaInicial(ctx, usuario, nome) {
		const empresa = {
			id: ctx.amb.uuid(),
			razao_social: "Araújo & Cézar Construções",
			nome_fantasia: "A&C Construções",
			cnpj: null,
			email: null,
			telefone: null,
			endereco: null,
			cidade: null,
			estado: null,
			logo_path: null,
			cor_primaria: "#C9A44C",
			cor_secundaria: "#1F1F1F",
			prefixo_obra: "OB",
			prefixo_cliente: "CL",
			demonstracao: false
		};
		inserirInterno(ctx, "empresas", empresa);
		CATEGORIAS_PADRAO.forEach((n, i) => inserirInterno(ctx, "categorias_obra", {
			id: ctx.amb.uuid(),
			empresa_id: empresa.id,
			nome: n,
			ativo: true,
			ordem: i + 1
		}));
		inserirInterno(ctx, "membros", {
			id: ctx.amb.uuid(),
			empresa_id: empresa.id,
			user_id: usuario.id,
			perfil_id: "administrador",
			cliente_id: null,
			nome: nome || String(usuario.email).split("@")[0],
			email: usuario.email,
			telefone: null,
			cargo: "Administrador",
			ativo: true
		});
	}
	function autenticar(ctx, token) {
		var _ref2;
		if (!token) throw new ErroApi("PGRST301", "Sua sessão expirou. Entre novamente.");
		const s = ctx.banco.achar("sessoes", sha256Hex(token));
		if (!s || Date.parse(String(s.expira_em)) <= Date.parse(ctx.agora)) throw new ErroApi("PGRST301", "Sua sessão expirou. Entre novamente.");
		const u = ctx.banco.achar("usuarios", s.usuario_id);
		if (!u) throw new ErroApi("PGRST301", "Sua sessão expirou. Entre novamente.");
		if (!ctx.banco.onde("membros", (m) => m.user_id === u.id && m.ativo === true).length) throw new ErroApi("PGRST301", "Seu acesso está desativado. Fale com o administrador.");
		return {
			id: String(u.id),
			email: String(u.email),
			nome: (_ref2 = u.nome) !== null && _ref2 !== void 0 ? _ref2 : null
		};
	}
	function sessao(ctx) {
		const u = ctx.usuario;
		return {
			usuario: u,
			membros: ctx.banco.onde("membros", (m) => m.user_id === u.id && m.ativo === true).map((m) => {
				const p = perfilPorId(m.perfil_id);
				const e = ctx.banco.achar("empresas", m.empresa_id);
				return {
					...m,
					empresas: e,
					perfis: p ? perfilPublico(p, String(m.empresa_id)) : null,
					permissoes: [...permissoesDoPerfil(m.perfil_id)]
				};
			})
		};
	}
	function sair(ctx, token) {
		const s = ctx.banco.achar("sessoes", sha256Hex(token));
		if (s) {
			s.expira_em = ctx.agora;
			ctx.banco.atualizar("sessoes", s);
		}
		return null;
	}
	function regra(t) {
		const r = REGRAS[t];
		if (!r) invalido("Tabela não disponível nesta versão");
		return r;
	}
	const exigirMembro = (ctx, empresa) => {
		if (!membroDe(ctx, empresa)) negar("Você não tem acesso a esta empresa");
	};
	const leitura = (ctx, t, l) => {
		var _REGRAS$t$leitura, _REGRAS$t$leitura2, _REGRAS$t;
		return (_REGRAS$t$leitura = (_REGRAS$t$leitura2 = (_REGRAS$t = REGRAS[t]).leitura) === null || _REGRAS$t$leitura2 === void 0 ? void 0 : _REGRAS$t$leitura2.call(_REGRAS$t, ctx, l)) !== null && _REGRAS$t$leitura !== void 0 ? _REGRAS$t$leitura : l;
	};
	function listar(ctx, d) {
		var _d$desde, _d$desde2;
		const t = String(d.tabela);
		if (!TABELAS_SYNC.has(t) && t !== "categorias_obra") invalido("Tabela não disponível nesta versão");
		const r = regra(t);
		exigirMembro(ctx, d.empresa_id);
		const campo = ((_d$desde = d.desde) === null || _d$desde === void 0 ? void 0 : _d$desde.campo) ? String(d.desde.campo) : null;
		const desde = ((_d$desde2 = d.desde) === null || _d$desde2 === void 0 ? void 0 : _d$desde2.valor) ? Date.parse(String(d.desde.valor)) : null;
		return ctx.banco.todas(t).filter((l) => l.empresa_id === d.empresa_id && r.ver(ctx, l)).filter((l) => {
			var _l$campo;
			return !campo || desde === null || Date.parse(String((_l$campo = l[campo]) !== null && _l$campo !== void 0 ? _l$campo : "")) >= desde;
		}).map((l) => leitura(ctx, t, { ...l }));
	}
	function buscar(ctx, d) {
		const t = String(d.tabela);
		const r = regra(t);
		const l = ctx.banco.achar(t, d.id);
		if (!l || !membroDe(ctx, l.empresa_id) || !r.ver(ctx, l)) return null;
		return leitura(ctx, t, l);
	}
	function inserir(ctx, d) {
		var _d$dados, _n$ch, _r$depoisInserir;
		const t = String(d.tabela);
		if (!TABELAS_SYNC.has(t) && t !== "categorias_obra") invalido("Tabela não disponível nesta versão");
		const r = regra(t);
		const n = normalizarEntrada(t, (_d$dados = d.dados) !== null && _d$dados !== void 0 ? _d$dados : {});
		exigirMembro(ctx, n.empresa_id);
		const ch = chaveDe(t);
		if (ch === "id" && !n.id) n.id = ctx.amb.uuid();
		if (!/^[0-9a-f-]{36}$/i.test(String((_n$ch = n[ch]) !== null && _n$ch !== void 0 ? _n$ch : ""))) invalido("Identificador inválido");
		if (ctx.banco.achar(t, n[ch])) throw new ErroApi("23505", `duplicate key value violates unique constraint "${t}_pkey"`);
		carimboInsercao(ctx, t, n);
		r.inserir(ctx, n);
		ctx.banco.inserir(t, n);
		auditar(ctx, t, null, n);
		(_r$depoisInserir = r.depoisInserir) === null || _r$depoisInserir === void 0 || _r$depoisInserir.call(r, ctx, n);
		return { id: n[ch] };
	}
	function atualizar(ctx, d) {
		var _d$patch;
		const t = String(d.tabela);
		if (!TABELAS_SYNC.has(t) && t !== "categorias_obra") invalido("Tabela não disponível nesta versão");
		const r = regra(t);
		const a = ctx.banco.achar(t, d.id);
		if (!a || !membroDe(ctx, a.empresa_id) || !r.ver(ctx, a)) return [];
		if (r.podeAtualizar && !r.podeAtualizar(ctx, a)) return [];
		if (d.base_versao !== void 0 && d.base_versao !== null && Number(a.versao) !== Number(d.base_versao)) return [];
		const patch = normalizarEntrada(t, (_d$patch = d.patch) !== null && _d$patch !== void 0 ? _d$patch : {});
		delete patch[chaveDe(t)];
		if ("empresa_id" in patch && patch.empresa_id !== a.empresa_id) negar("A empresa de um registro não pode ser alterada");
		const n = {
			...a,
			...patch
		};
		carimboAlteracao(ctx, t, a, n);
		r.atualizar(ctx, a, n);
		ctx.banco.atualizar(t, n);
		auditar(ctx, t, a, n);
		return [leitura(ctx, t, n)];
	}
	const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
	const RE_OBRA = new RegExp(`^(${UUID})/obras/(${UUID})/[a-z]+(?:/[A-Za-z0-9._-]{1,120}){1,3}$`, "i");
	const RE_LOGO = new RegExp(`^(${UUID})/logo/[A-Za-z0-9._-]{1,120}$`, "i");
	const ehCapaObra = (caminho) => /^[^/]+\/obras\/[^/]+\/capa\/[^/]+$/.test(caminho);
	function enviarArquivo(ctx, d) {
		var _d$caminho, _d$base, _d$mime;
		const caminho = String((_d$caminho = d.caminho) !== null && _d$caminho !== void 0 ? _d$caminho : "");
		const base64 = String((_d$base = d.base64) !== null && _d$base !== void 0 ? _d$base : "");
		const mime = String((_d$mime = d.mime) !== null && _d$mime !== void 0 ? _d$mime : "application/octet-stream").slice(0, 120);
		if (caminho.includes("..")) invalido("Caminho do arquivo inválido");
		const mo = RE_OBRA.exec(caminho), ml = RE_LOGO.exec(caminho);
		if (mo) {
			const [, empresa, obra] = mo;
			exigirMembro(ctx, empresa);
			if (tipoPerfil(ctx, empresa) === "cliente") negar("Usuários do tipo cliente não enviam arquivos");
			const o = ctx.banco.achar("obras", obra);
			if (!o || o.empresa_id !== empresa || !podeVerObra(ctx, o)) negar("Sem acesso a esta obra");
			if (ehCapaObra(caminho)) {
				if (!tem(ctx, empresa, "obras", "editar") && !tem(ctx, empresa, "obras", "criar")) negar("Sem permissão para trocar a foto da obra");
			} else if (![
				"rdo:criar",
				"rdo:editar",
				"galeria:criar",
				"ocorrencias:criar",
				"ocorrencias:editar",
				"documentos:criar"
			].some((p) => {
				const [m, a] = p.split(":");
				return tem(ctx, empresa, m, a);
			})) negar("Sem permissão para enviar arquivos");
		} else if (ml) {
			if (!tem(ctx, ml[1], "configuracoes", "editar")) negar("Sem permissão para alterar a logo");
		} else invalido("Caminho do arquivo inválido");
		if (!/^[A-Za-z0-9+/=]*$/.test(base64) || base64.length === 0) invalido("Conteúdo do arquivo inválido");
		if (Math.floor(base64.length * 3 / 4) > 26214400) invalido("Arquivo acima de 25 MB");
		if (ctx.banco.armazem.existeArquivo(caminho)) return {
			caminho,
			existente: true
		};
		ctx.banco.armazem.salvarArquivo(caminho, base64, mime);
		return { caminho };
	}
	function baixarArquivo(ctx, d) {
		var _d$caminho2;
		const caminho = String((_d$caminho2 = d.caminho) !== null && _d$caminho2 !== void 0 ? _d$caminho2 : "");
		const mo = RE_OBRA.exec(caminho), ml = RE_LOGO.exec(caminho);
		if (ml) exigirMembro(ctx, ml[1]);
		else if (mo) {
			exigirMembro(ctx, mo[1]);
			const o = ehCapaObra(caminho) ? ctx.banco.achar("obras", mo[2]) : null;
			if (!(o ? o.capa_caminho === caminho && podeVerObra(ctx, o) : ctx.banco.onde("arquivos", (a) => a.caminho === caminho).some((a) => REGRAS.arquivos.ver(ctx, a)))) naoEncontrado("Arquivo não encontrado ou sem permissão de acesso");
		} else invalido("Caminho do arquivo inválido");
		const f = ctx.banco.armazem.lerArquivo(caminho);
		if (!f) naoEncontrado("Arquivo não encontrado");
		return f;
	}
	function rdoNovaRevisao(ctx, d) {
		var _d$motivo;
		const v = ctx.banco.achar("rdos", d.rdo_id);
		if (!v || !podeVerObraId(ctx, v.obra_id) || !tem(ctx, v.empresa_id, "rdo", "ver")) naoEncontrado("RDO não encontrado");
		if (tipoPerfil(ctx, v.empresa_id) === "cliente" || !(tem(ctx, v.empresa_id, "rdo", "editar") || tem(ctx, v.empresa_id, "rdo", "aprovar"))) negar("Sem permissão para gerar revisão do RDO");
		if (v.substituido_por) invalido("Este RDO já possui uma revisão mais recente");
		if (![
			"aprovado",
			"finalizado",
			"aguardando_aprovacao_cliente",
			"aguardando_assinatura"
		].includes(String(v.status))) invalido("Revisão só é necessária depois que o RDO foi enviado para assinatura; antes disso edite normalmente");
		const motivo = String((_d$motivo = d.motivo) !== null && _d$motivo !== void 0 ? _d$motivo : "").trim();
		if (motivo.length < 5) invalido("Informe o motivo da revisão (mínimo 5 caracteres)");
		const novo = ctx.amb.uuid();
		atualizarInterno(ctx, "rdos", v, { substituido_por: novo });
		inserirInterno(ctx, "rdos", {
			id: novo,
			empresa_id: v.empresa_id,
			obra_id: v.obra_id,
			numero: v.numero,
			revisao: Number(v.revisao) + 1,
			rdo_origem_id: v.id,
			substituido_por: null,
			motivo_revisao: motivo,
			data: v.data,
			status: "em_preenchimento",
			motivo_status: null,
			status_alterado_em: ctx.agora,
			status_alterado_por: ctx.usuario.id,
			aprovado_em: null,
			aprovado_por: null,
			hora_inicio: v.hora_inicio,
			hora_fim: v.hora_fim,
			intervalo_min: v.intervalo_min,
			clima: v.clima,
			mao_obra: v.mao_obra,
			equipamentos: v.equipamentos,
			atividades: v.atividades,
			materiais: v.materiais,
			ocorrencias: v.ocorrencias,
			observacoes: v.observacoes,
			arquivado_em: null,
			arquivado_por: null,
			motivo_arquivamento: null
		});
		let capa = null;
		for (const a of ctx.banco.onde("arquivos", (x) => x.entidade === "rdo" && x.entidade_id === v.id && !x.arquivado_em)) {
			const nid = ctx.amb.uuid();
			if (a.id === v.capa_id) capa = nid;
			inserirInterno(ctx, "arquivos", {
				...a,
				id: nid,
				entidade_id: novo,
				arquivado_em: null,
				arquivado_por: null,
				motivo_arquivamento: null
			});
		}
		if (capa) atualizarInterno(ctx, "rdos", ctx.banco.achar("rdos", novo), { capa_id: capa });
		return { id: novo };
	}
	function dashboard(ctx, d) {
		var _d$filtros;
		exigirMembro(ctx, d.empresa_id);
		if (!tem(ctx, d.empresa_id, "dashboard", "ver")) negar("Sem permissão para ver o dashboard");
		const f = (_d$filtros = d.filtros) !== null && _d$filtros !== void 0 ? _d$filtros : {};
		const hoje = hojeBrasilia(ctx.agora);
		const base = ctx.banco.todas("obras").filter((o) => o.empresa_id === d.empresa_id && !o.arquivado_em && podeVerObra(ctx, o)).map((o) => REGRAS.obras.leitura(ctx, { ...o })).filter((o) => {
			var _ref3, _o$data_conclusao_rea, _ref4, _o$data_inicio_real;
			return (!f.cliente || o.cliente_id === f.cliente) && (!f.categoria || o.categoria_id === f.categoria) && (!f.status || o.status === f.status) && (!f.gestor || o.gestor_id === f.gestor || o.supervisor_id === f.gestor) && (!f.inicio || String((_ref3 = (_o$data_conclusao_rea = o.data_conclusao_real) !== null && _o$data_conclusao_rea !== void 0 ? _o$data_conclusao_rea : o.data_conclusao_prevista) !== null && _ref3 !== void 0 ? _ref3 : "9999-12-31") >= f.inicio) && (!f.fim || String((_ref4 = (_o$data_inicio_real = o.data_inicio_real) !== null && _o$data_inicio_real !== void 0 ? _o$data_inicio_real : o.data_inicio_prevista) !== null && _ref4 !== void 0 ? _ref4 : "0000-01-01") <= f.fim);
		});
		const ids = new Set(base.map((o) => o.id));
		const finVisivel = tem(ctx, d.empresa_id, "financeiro", "ver");
		const fin = finVisivel ? ctx.banco.todas("obra_financeiro").filter((x) => ids.has(x.obra_id)) : [];
		const conta = (s) => base.filter((o) => o.status === s).length;
		const naoCanc = base.filter((o) => o.status !== "cancelada");
		const ativos = [
			"prevista",
			"em_andamento",
			"paralisada"
		];
		const agrupa = (chave) => {
			const m = /* @__PURE__ */ new Map();
			base.forEach((o) => {
				var _m$get;
				const k = chave(o);
				m.set(k, [...(_m$get = m.get(k)) !== null && _m$get !== void 0 ? _m$get : [], o]);
			});
			return m;
		};
		const diasEntre = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
		const porCat = [...agrupa((o) => {
			var _o$categoria_id;
			return String((_o$categoria_id = o.categoria_id) !== null && _o$categoria_id !== void 0 ? _o$categoria_id : "");
		}).entries()].map(([k, l]) => {
			var _ref5;
			return {
				categoria_id: k || null,
				categoria: (_ref5 = l[0].categoria_nome) !== null && _ref5 !== void 0 ? _ref5 : "Sem categoria",
				qtd: l.length
			};
		}).sort((a, b) => b.qtd - a.qtd);
		const obraPorId = new Map(base.map((o) => [o.id, o]));
		return {
			total: base.length,
			em_andamento: conta("em_andamento"),
			concluidas: conta("concluida"),
			paralisadas: conta("paralisada"),
			previstas: conta("prevista"),
			canceladas: conta("cancelada"),
			atrasadas: base.filter((o) => o.atrasada).length,
			percentual_medio: naoCanc.length ? Math.round(10 * naoCanc.reduce((s, o) => {
				var _o$percentual_conclus;
				return s + Number((_o$percentual_conclus = o.percentual_conclusao) !== null && _o$percentual_conclus !== void 0 ? _o$percentual_conclus : 0);
			}, 0) / naoCanc.length) / 10 : 0,
			clientes_ativos: new Set(base.filter((o) => ativos.includes(String(o.status))).map((o) => o.cliente_id)).size,
			financeiro_visivel: finVisivel,
			valor_contratado: fin.reduce((s, x) => {
				var _x$valor_contratado;
				return s + Number((_x$valor_contratado = x.valor_contratado) !== null && _x$valor_contratado !== void 0 ? _x$valor_contratado : 0);
			}, 0),
			orcamento_previsto: fin.reduce((s, x) => {
				var _x$orcamento_previsto;
				return s + Number((_x$orcamento_previsto = x.orcamento_previsto) !== null && _x$orcamento_previsto !== void 0 ? _x$orcamento_previsto : 0);
			}, 0),
			por_status: [...agrupa((o) => String(o.status)).entries()].map(([status, l]) => ({
				status,
				qtd: l.length
			})),
			por_categoria: porCat,
			execucao: base.filter((o) => ativos.includes(String(o.status))).slice(0, 15).map((o) => ({
				id: o.id,
				codigo: o.codigo,
				nome: o.nome,
				percentual: o.percentual_conclusao,
				previsto: !o.data_inicio_prevista || !o.data_conclusao_prevista ? null : String(o.data_conclusao_prevista) <= String(o.data_inicio_prevista) ? 100 : Math.min(100, Math.max(0, Math.round(1e3 * diasEntre(String(o.data_inicio_prevista), hoje) / diasEntre(String(o.data_inicio_prevista), String(o.data_conclusao_prevista))) / 10)),
				atrasada: o.atrasada
			})).sort((a, b) => {
				var _b$percentual, _a$percentual;
				return Number((_b$percentual = b.percentual) !== null && _b$percentual !== void 0 ? _b$percentual : 0) - Number((_a$percentual = a.percentual) !== null && _a$percentual !== void 0 ? _a$percentual : 0);
			}),
			valor_por_obra: fin.filter((x) => x.valor_contratado !== null || x.orcamento_previsto !== null).map((x) => {
				const o = obraPorId.get(x.obra_id);
				return {
					id: o.id,
					codigo: o.codigo,
					nome: o.nome,
					valor_contratado: x.valor_contratado,
					orcamento_previsto: x.orcamento_previsto
				};
			}).sort((a, b) => {
				var _b$valor_contratado, _a$valor_contratado;
				return Number((_b$valor_contratado = b.valor_contratado) !== null && _b$valor_contratado !== void 0 ? _b$valor_contratado : -1) - Number((_a$valor_contratado = a.valor_contratado) !== null && _a$valor_contratado !== void 0 ? _a$valor_contratado : -1);
			}),
			proximas_entregas: base.filter((o) => ativos.includes(String(o.status)) && o.data_conclusao_prevista).sort((a, b) => String(a.data_conclusao_prevista).localeCompare(String(b.data_conclusao_prevista))).slice(0, 8).map((o) => ({
				id: o.id,
				codigo: o.codigo,
				nome: o.nome,
				data: o.data_conclusao_prevista,
				atrasada: o.atrasada
			}))
		};
	}
	function categorias(ctx, d) {
		exigirMembro(ctx, d.empresa_id);
		return ctx.banco.onde("categorias_obra", (c) => c.empresa_id === d.empresa_id).sort((a, b) => Number(a.ordem) - Number(b.ordem));
	}
	function diretorio(ctx, d) {
		exigirMembro(ctx, d.empresa_id);
		return ctx.banco.onde("membros", (m) => m.empresa_id === d.empresa_id).map((m) => ({
			id: m.id,
			empresa_id: m.empresa_id,
			nome: m.nome,
			cargo: m.cargo,
			ativo: m.ativo,
			user_id: m.user_id
		}));
	}
	function usuariosListar(ctx, d) {
		if (!tem(ctx, d.empresa_id, "usuarios", "ver")) negar("Sem permissão para ver os usuários");
		return {
			perfis: PERFIS.map((p) => perfilPublico(p, String(d.empresa_id))),
			membros: ctx.banco.onde("membros", (m) => m.empresa_id === d.empresa_id).map((m) => {
				var _perfilPorId;
				return {
					...m,
					perfis: perfilPublico((_perfilPorId = perfilPorId(m.perfil_id)) !== null && _perfilPorId !== void 0 ? _perfilPorId : PERFIS[2], String(d.empresa_id))
				};
			}).sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"))
		};
	}
	/** Cadastra ou altera um usuário (equivale a convites + tg_membros_regras). O acesso vale assim que é salvo. */
	function usuariosSalvar(ctx, d) {
		var _d$email, _d$nome;
		const empresa = d.empresa_id;
		if (!tem(ctx, empresa, "usuarios", d.id ? "editar" : "criar")) negar("Sem permissão para cadastrar ou alterar usuários");
		const email = String((_d$email = d.email) !== null && _d$email !== void 0 ? _d$email : "").trim().toLowerCase();
		const nome = String((_d$nome = d.nome) !== null && _d$nome !== void 0 ? _d$nome : "").trim();
		const perfil = perfilPorId(d.perfil_id);
		if (!perfil) invalido("Perfil inválido");
		const clienteId = perfil.tipo === "cliente" ? d.cliente_id || null : null;
		if (perfil.tipo === "cliente" && !clienteId) invalido("Usuário do tipo cliente deve estar vinculado a um cliente");
		if (clienteId) {
			const c = ctx.banco.achar("clientes", clienteId);
			if (!c || c.empresa_id !== empresa) invalido("Cliente não pertence à empresa");
		}
		if (nome.length < 2) invalido("Informe o nome");
		const campos = {
			nome,
			perfil_id: perfil.id,
			cliente_id: clienteId,
			cargo: d.cargo ? String(d.cargo).slice(0, 80) : null,
			telefone: d.telefone ? String(d.telefone).slice(0, 30) : null,
			ativo: d.ativo !== false
		};
		if (d.id) {
			if (!tem(ctx, empresa, "usuarios", "editar")) negar("Sem permissão para alterar usuários");
			const a = ctx.banco.achar("membros", d.id);
			if (!a || a.empresa_id !== empresa) naoEncontrado("Usuário não encontrado");
			if (d.versao !== void 0 && Number(d.versao) !== Number(a.versao)) throw new ErroApi("40001", "O usuário foi alterado por outra pessoa. Recarregue a lista.");
			if (a.user_id === ctx.usuario.id && (campos.perfil_id !== a.perfil_id || campos.ativo !== a.ativo)) negar("Você não pode alterar o próprio perfil ou desativar a si mesmo");
			if (ctx.banco.onde("membros", (m) => {
				var _perfilPorId2;
				return m.empresa_id === empresa && m.ativo === true && m.id !== a.id && !!((_perfilPorId2 = perfilPorId(m.perfil_id)) === null || _perfilPorId2 === void 0 ? void 0 : _perfilPorId2.administrador);
			}).length === 0 && !(campos.ativo && perfil.administrador)) invalido("A empresa precisa de ao menos um administrador ativo");
			return atualizarInterno(ctx, "membros", a, campos);
		}
		if (!tem(ctx, empresa, "usuarios", "criar")) negar("Sem permissão para cadastrar usuários");
		if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) invalido("E-mail inválido");
		let u = ctx.banco.onde("usuarios", (x) => x.email === email)[0];
		if (u && ctx.banco.onde("membros", (m) => m.empresa_id === empresa && m.user_id === u.id).length) throw new ErroApi("23505", "Este e-mail já está cadastrado. Edite o usuário existente.");
		if (!u) u = criarUsuario(ctx, email, null);
		return inserirInterno(ctx, "membros", {
			id: ctx.amb.uuid(),
			empresa_id: empresa,
			user_id: u.id,
			email,
			...campos
		});
	}
	const CAMPOS_EMPRESA = [
		"razao_social",
		"nome_fantasia",
		"cnpj",
		"email",
		"telefone",
		"endereco",
		"cidade",
		"estado",
		"logo_path",
		"cor_primaria",
		"cor_secundaria",
		"prefixo_obra",
		"prefixo_cliente"
	];
	function empresaAtualizar(ctx, d) {
		var _d$patch2, _n$razao_social;
		if (!tem(ctx, d.empresa_id, "configuracoes", "editar")) negar("Sem permissão para alterar as configurações");
		const a = ctx.banco.achar("empresas", d.empresa_id);
		if (!a) naoEncontrado("Empresa não encontrada");
		if (d.base_versao !== void 0 && Number(d.base_versao) !== Number(a.versao)) return [];
		const p = normalizarEntrada("empresas", Object.fromEntries(Object.entries((_d$patch2 = d.patch) !== null && _d$patch2 !== void 0 ? _d$patch2 : {}).filter(([k]) => CAMPOS_EMPRESA.includes(k))));
		const n = {
			...a,
			...p
		};
		if (String((_n$razao_social = n.razao_social) !== null && _n$razao_social !== void 0 ? _n$razao_social : "").trim().length < 2) invalido("Informe a razão social");
		if (n.cnpj) {
			n.cnpj = String(n.cnpj).replace(/\D/g, "");
			if (String(n.cnpj).length !== 14) invalido("CNPJ deve ter 14 dígitos");
		}
		for (const c of ["cor_primaria", "cor_secundaria"]) if (!/^#[0-9A-Fa-f]{6}$/.test(String(n[c]))) invalido("Cor inválida (use o formato #RRGGBB)");
		for (const c of ["prefixo_obra", "prefixo_cliente"]) if (!/^[A-Z0-9]{1,6}$/.test(String(n[c]))) invalido("Prefixo inválido (até 6 letras maiúsculas ou números)");
		carimboAlteracao(ctx, "empresas", a, n);
		ctx.banco.atualizar("empresas", n);
		auditar(ctx, "empresas", a, n);
		return [n];
	}
	function auditoriaListar(ctx, d) {
		var _d$por, _d$pagina;
		if (!tem(ctx, d.empresa_id, "auditoria", "ver")) negar("Sem permissão para ver a auditoria");
		const tabelas = Array.isArray(d.tabelas) && d.tabelas.length ? d.tabelas.map(String) : null;
		const registro = d.registro ? String(d.registro) : null;
		const de = d.de ? Date.parse(String(d.de)) : null;
		const ate = d.ate ? Date.parse(String(d.ate)) : null;
		const por = Math.min(200, Math.max(1, Number((_d$por = d.por) !== null && _d$por !== void 0 ? _d$por : 50)));
		const pagina = Math.max(0, Number((_d$pagina = d.pagina) !== null && _d$pagina !== void 0 ? _d$pagina : 0));
		return ctx.banco.todas("auditoria").filter((a) => a.empresa_id === d.empresa_id && (!tabelas || tabelas.includes(String(a.tabela))) && (!registro || a.registro_id === registro || String(a.registro_id).startsWith(`${registro}:`)) && (de === null || Date.parse(String(a.criado_em)) >= de) && (ate === null || Date.parse(String(a.criado_em)) <= ate)).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em))).slice(pagina * por, pagina * por + por);
	}
	const ACOES = {
		sessao: (ctx) => sessao(ctx),
		listar,
		buscar,
		inserir,
		atualizar,
		enviarArquivo,
		baixarArquivo,
		rdoNovaRevisao,
		dashboard,
		categorias,
		diretorio,
		"usuarios.listar": usuariosListar,
		"usuarios.salvar": usuariosSalvar,
		"empresa.atualizar": empresaAtualizar,
		"auditoria.listar": auditoriaListar
	};
	exports.ESQUEMA = ESQUEMA;
	exports.SOMENTE_LEITURA = SOMENTE_LEITURA;
	exports.VERSAO_SERVIDOR = VERSAO_SERVIDOR;
	exports.chaveDe = chaveDe;
	exports.executar = executar;
	return exports;
})({});
