# Claude Code

## Português

Você precisa do Claude Code, do Node.js 18 ou mais novo e da versão mais recente do [Clipey](https://clipey.com.br/download/).

### 1. Remova o plugin antigo

Se você tem o plugin `clipey`, remova-o antes, para os dois não responderem ao mesmo pedido:

```bash
claude plugin uninstall clipey@clipey
```

Se você tinha registrado o servidor do Clipey à mão, remova-o também:

```bash
claude mcp remove clipey
```

### 2. Instale o `clipey-agents`

```bash
claude plugin marketplace add produtoramaxvision/clipey-agents
claude plugin install clipey-agents@clipey-agents
```

### 3. Entre na sua conta

Abra uma sessão nova, digite o comando abaixo, escolha `guides` e entre pelo navegador:

```text
/mcp
```

### 4. Ligue o acesso no Clipey

No Clipey, abra **Configurações**, **Integrações**, e ligue **Ativar servidor MCP**. Depois peça o que quiser, por exemplo: "grave uma demonstração curta deste app".

O plugin acha o Clipey instalado sozinho. Se não achar, defina a variável `CLIPEY_EXECUTABLE` com o caminho completo do executável.

## English

You need Claude Code, Node.js 18 or newer and the latest [Clipey](https://clipey.com.br/download/).

### 1. Remove the old plugin

If you have the `clipey` plugin, remove it first, so that the two do not answer the same request:

```bash
claude plugin uninstall clipey@clipey
```

If you had registered Clipey's server by hand, remove it too:

```bash
claude mcp remove clipey
```

### 2. Install `clipey-agents`

```bash
claude plugin marketplace add produtoramaxvision/clipey-agents
claude plugin install clipey-agents@clipey-agents
```

### 3. Sign in

Start a new session, type the command below, choose `guides` and sign in in the browser:

```text
/mcp
```

### 4. Turn on access in Clipey

In Clipey, open **Settings**, **Integrations**, and turn on **Enable MCP server**. Then ask for what you want, for example: "record a short demo of this app".

The plugin finds the installed Clipey by itself. If it does not, set the `CLIPEY_EXECUTABLE` variable to the full path of the executable.
