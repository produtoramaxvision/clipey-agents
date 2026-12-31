# Codex

## Português

Você precisa do Codex e da versão mais recente do [Clipey](https://clipey.com.br/download/).

### 1. Remova o plugin antigo

Se você tem o plugin `clipey`, remova-o antes, para os dois não responderem ao mesmo pedido:

```bash
codex plugin remove clipey@clipey
```

### 2. Instale o `clipey-agents`

```bash
codex plugin marketplace add produtoramaxvision/clipey-agents
codex plugin add clipey-agents@clipey-agents
```

### 3. Registre o Clipey do seu computador

No Codex, o plugin traz só os guias. Registre o Clipey instalado, trocando `<executable>` pelo caminho da tabela:

```bash
codex mcp add clipey -- "<executable>" mcp
```

| Sistema | `<executable>` |
|---|---|
| Windows, instalação para o usuário | `C:\Users\SEU_USUARIO\AppData\Local\Programs\Clipey\Clipey.exe` |
| Windows, instalação para todos | `C:\Program Files\Clipey\Clipey.exe` |
| macOS | `/Applications/Clipey.app/Contents/MacOS/Clipey` |
| Linux, AppImage | o caminho completo do arquivo `.AppImage`, com permissão de execução |
| Linux, pacote | o executável dentro de `/opt/Clipey/` |

### 4. Entre na sua conta

```bash
codex mcp login guides
```

### 5. Ligue o acesso no Clipey

No Clipey, abra **Configurações**, **Integrações**, e ligue **Ativar servidor MCP**.

## English

You need Codex and the latest [Clipey](https://clipey.com.br/download/).

### 1. Remove the old plugin

If you have the `clipey` plugin, remove it first, so that the two do not answer the same request:

```bash
codex plugin remove clipey@clipey
```

### 2. Install `clipey-agents`

```bash
codex plugin marketplace add produtoramaxvision/clipey-agents
codex plugin add clipey-agents@clipey-agents
```

### 3. Register the Clipey on your computer

In Codex the plugin brings only the guides. Register the installed Clipey, replacing `<executable>` with the path from the table:

```bash
codex mcp add clipey -- "<executable>" mcp
```

| System | `<executable>` |
|---|---|
| Windows, installed for the user | `C:\Users\YOUR_USER\AppData\Local\Programs\Clipey\Clipey.exe` |
| Windows, installed for everyone | `C:\Program Files\Clipey\Clipey.exe` |
| macOS | `/Applications/Clipey.app/Contents/MacOS/Clipey` |
| Linux, AppImage | the full path of the `.AppImage` file, made executable |
| Linux, package | the executable inside `/opt/Clipey/` |

### 4. Sign in

```bash
codex mcp login guides
```

### 5. Turn on access in Clipey

In Clipey, open **Settings**, **Integrations**, and turn on **Enable MCP server**.
