# Controle de Viagens ZAZ

Versão para Cloudflare Workers e D1. O acesso usa CPF e senha do sistema. Os perfis de Administração e Consulta têm senhas diferentes. O projeto inclui cadastro, edição, mapa, filtros e exportação em PDF e Excel.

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
npx wrangler secret put ADMIN_CPF
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put CONSULTA_PASSWORD
```

Use duas senhas diferentes, com 14 a 128 caracteres e uma combinação de letras e números ou símbolos. O CPF configurado no primeiro comando pode entrar em ambos os perfis, com a senha correspondente. Se precisar habilitar outros CPFs apenas para Consulta, configure também `CONSULTA_CPFS` como segredo, com a lista separada por vírgulas.

```sh
npx wrangler deploy
```

Abra o endereço exibido pelo Wrangler. O endereço inicial segue o formato `https://controle-de-viagens-zaz.<subdominio-da-conta>.workers.dev`. Se ainda não houver um subdomínio Workers na conta, configure-o no painel Cloudflare. Para usar um domínio próprio, é preciso ter o domínio sob controle da conta e adicioná-lo ao Worker.

## Validação

Abra o endereço em uma janela privativa. Entre como Administrador, crie uma viagem fictícia, recarregue e confirme que ela aparece no painel. Teste os botões de PDF e Excel. Em seguida saia e entre no perfil Consulta. Confira que esse perfil só pode visualizar e exportar.

O D1 criado acima começa vazio. Registros de uma instalação anterior devem ser migrados separadamente para esse D1, vinculados ao escopo `controle-de-viagens-zaz`. O pacote contém o esquema e o código, sem dados de viagens, senhas ou sessões da instalação anterior.
