# Build do app de idiomas (estudo pessoal, gratuito)

Contexto para o Claude Code: criar um app web de estudo de idiomas por voz, de uso pessoal, sem custo. Stack: Vite + JavaScript puro, voz pelo navegador (Web Speech API), lições e correção por regras (sem IA) e conversa livre opcional via API gratuita (Gemini, com Groq como reserva) por um pequeno servidor local que guarda a chave.

Antes de executar, confirme com o usuário: idioma-alvo (ex.: inglês ou espanhol) e nível (iniciante, básico...).

## 1. Pré-requisitos

```bash
node -v      # precisa de Node 20 ou superior
npm -v
git --version
```

Se o Node estiver ausente ou antigo, instale pelo site oficial (nodejs.org) ou por nvm:

```bash
nvm install --lts
nvm use --lts
```

## 2. Criar o projeto

```bash
npm create vite@latest app-idiomas -- --template vanilla
cd app-idiomas
npm install
git init
```

## 3. Dependências

```bash
# Testes e PWA (instalável no celular)
npm install -D vitest vite-plugin-pwa

# Servidor local que guarda a chave da API
npm install express cors dotenv

# SDK do Gemini (plano gratuito). Confirme o nome atual do pacote na documentação do Google AI Studio.
npm install @google/genai

# Reserva: Groq (compatível com o formato OpenAI)
npm install groq-sdk
```

## 4. Estrutura de pastas

```bash
mkdir -p src/lessons src/dialogs src/speech src/correction src/ui server public
touch src/lessons/ingles-basico.json src/dialogs/restaurante.json
touch src/speech/recognition.js src/speech/synthesis.js
touch src/correction/compare.js
touch server/index.js
touch .env .env.example .gitignore
```

## 5. Variáveis de ambiente

Crie `.env.example` (vai para o git) e copie para `.env` (não vai):

```bash
cat > .env.example <<'EOF'
GEMINI_API_KEY=
GROQ_API_KEY=
PORT=3001
EOF

cp .env.example .env

cat > .gitignore <<'EOF'
node_modules
dist
.env
EOF
```

Gere a chave gratuita do Gemini no Google AI Studio e cole em `.env`. Os limites do plano gratuito mudam com frequência; confira lá antes de depender deles. Nunca coloque a chave em código do navegador nem faça commit dela.

## 6. Scripts do package.json

Adicione em `"scripts"`:

```json
{
  "dev": "vite",
  "server": "node server/index.js",
  "build": "vite build",
  "preview": "vite preview",
  "test": "vitest run"
}
```

## 7. O que o Claude Code deve implementar

- `src/speech/recognition.js`: reconhecimento de fala com `webkitSpeechRecognition` (Chrome), idioma configurável.
- `src/speech/synthesis.js`: leitura em voz alta com `speechSynthesis`.
- `src/correction/compare.js`: compara a frase dita com a esperada (ignorando maiúsculas e pontuação) e destaca as palavras erradas.
- `src/lessons/*.json` e `src/dialogs/*.json`: lições e diálogos roteirizados (situações como se apresentar, pedir comida, viagem).
- `src/ui/`: telas de lição, diálogo, progresso salvo em `localStorage` e conversa livre. Sem cartões de memorização, só exercícios interativos.
- `server/index.js`: rota `POST /chat` que recebe a mensagem, chama o Gemini e, em caso de erro de limite (429), tenta o Groq. A professora deve responder no idioma-alvo, em frases curtas, e corrigir erros com uma explicação em português.
- Aviso na tela: a conversa livre pode ser usada pelo Google para treinar modelos, então não digitar dados pessoais.

## 8. Rodar em desenvolvimento

Em dois terminais:

```bash
# Terminal 1: servidor da API
npm run server

# Terminal 2: app
npm run dev
```

Abra o endereço mostrado pelo Vite (normalmente http://localhost:5173) no Chrome. Permita o microfone quando o navegador pedir.

## 9. Testes

```bash
npm test
```

## 10. Build de produção

```bash
npm run build
npm run preview
```

A pasta `dist/` contém o app estático. A rota de conversa depende do servidor da etapa 8, então para uso só local basta manter os dois rodando.

## 11. Usar no celular (opcional)

```bash
# Descobre o IP do PC na rede (Linux/macOS)
hostname -I

# Sobe o Vite aberto para a rede local
npm run dev -- --host
```

No celular, na mesma rede Wi-Fi, abra `http://IP_DO_PC:5173`. O microfone no navegador exige HTTPS fora do localhost, então para voz no celular use um túnel ou hospede o app com HTTPS.

## 12. Hospedar (opcional, gratuito)

Hospede só o front-end estático (Netlify, Cloudflare Pages ou GitHub Pages). Não publique `.env`. Se quiser a conversa livre online, o servidor precisa de hospedagem própria com a chave guardada como variável de ambiente do serviço.

## 13. Reserva totalmente local (opcional)

Processadores LGA 1155 não têm AVX2. Se quiser tentar o Ollama mesmo assim:

```bash
cat /proc/cpuinfo | grep flags | head -1   # procure avx; avx2 provavelmente ausente
OLLAMA_LLM_LIBRARY="cpu_avx" ollama serve
ollama run llama3.2:3b
```

Será lento e pode travar. Para um PC desse tipo, prefira Gemini ou Groq na nuvem.

## 14. Primeiro commit

```bash
git add .
git commit -m "Estrutura inicial do app de idiomas"
```
