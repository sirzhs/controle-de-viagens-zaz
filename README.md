# Controle de Viagens ZAZ

Versão para Cloudflare Workers e D1. A administração usa CNPJ e senha. Usuários da equipe entram com o CPF ou CNPJ cadastrado e têm acesso às ações liberadas pela administração. A consulta de uma viagem é feita pelo link compartilhado pela administração. O projeto inclui cadastro, edição, mapa, filtros e exportação em PDF e Excel.

## Publicar na conta Cloudflare

Use Node.js 24 ou superior. No terminal, dentro da pasta do projeto:

```sh
npm ci
npm run build
npx wrangler login
npx wrangler d1 create controle-de-viagens-zaz
```

Autorize o Wrangler no navegador. No arquivo `wrangler.jsonc`, substitua o ID composto de zeros pelo `database_id` retornado pelo comando de criação. Depois aplique o esquema:

```sh
npx wrangler d1 migrations apply controle-de-viagens-zaz --remote
```

Configure os segredos pelos prompts abaixo. Se o Wrangler perguntar se deve criar o Worker para cadastrar o primeiro segredo, confirme que o nome exibido é `controle-de-viagens-zaz` antes de aceitar.

```sh
npx wrangler secret put ADMIN_CNPJ
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put EQUIPE_PEPPER
```

Use uma senha de administração com 14 a 128 caracteres, com letras e números ou símbolos. Use um segredo aleatório exclusivo para `EQUIPE_PEPPER` (por exemplo, 32 bytes aleatórios em hexadecimal). Mantenha esse segredo entre versões para que as senhas da equipe continuem válidas.

```sh
npx wrangler deploy
```

Abra o endereço exibido pelo Wrangler. O endereço inicial segue o formato `https://controle-de-viagens-zaz.<subdominio-da-conta>.workers.dev`. Se ainda não houver um subdomínio Workers na conta, configure-o no painel Cloudflare. Para usar um domínio próprio, é preciso ter o domínio sob controle da conta e adicioná-lo ao Worker.

## Validação

Abra o endereço em uma janela privativa. Entre como Administrador, crie uma viagem fictícia, recarregue e confirme que ela aparece no painel. Teste os botões de PDF e Excel. Gere um link de compartilhamento e abra-o em uma janela sem sessão para confirmar que exibe apenas os dados da viagem escolhida. Revogue o link e verifique se a consulta fica indisponível.

O D1 criado acima começa vazio. Registros de uma instalação anterior devem ser migrados separadamente para esse D1, vinculados ao escopo `controle-de-viagens-zaz`. O pacote contém o esquema e o código, sem dados de viagens, senhas ou sessões da instalação anterior.

## Usuários da equipe

Acesse **Usuários** como administrador para cadastrar uma pessoa ou importar um CSV UTF-8 com as colunas `nome` e `documento`. Envie até 200 registros por arquivo. A importação preserva os cadastros existentes e deixa os novos acessos desativados. Abra cada cadastro para definir a senha, marcar as permissões e permitir o login.
