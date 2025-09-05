/* const { Client, LocalAuth } = require('whatsapp-web.js');
const fs = require('fs');
const readline = require('readline');

const client = new Client({
    authStrategy: new LocalAuth(),
});

// Interface para input no terminal
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

client.on('qr', qr => {
    console.log('📲 Escaneie este QR Code com seu WhatsApp:');
    const qrcode = require('qrcode-terminal');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('🤖 Bot conectado com sucesso!');

    // Pega todos os chats
    const chats = await client.getChats();
    const grupos = chats.filter(chat => chat.isGroup);

    if (grupos.length === 0) {
        console.log('⚠️ Nenhum grupo encontrado. Adicione o número do bot a um grupo primeiro!');
        process.exit();
    }

    // Salva grupos em JSON
    fs.writeFileSync('grupos.json', JSON.stringify(grupos.map(g => ({ name: g.name, id: g.id._serialized })), null, 2));
    console.log('✅ Grupos salvos em grupos.json');

    // Mostra lista de grupos no terminal
    console.log('📜 Lista de grupos disponíveis:');
    grupos.forEach((g, i) => console.log(`${i + 1} - ${g.name}`));

    // Pergunta qual grupo quer enviar mensagem
    rl.question('Digite o NOME do grupo que quer enviar mensagem: ', async (nomeGrupo) => {
        const grupoSelecionado = grupos.find(g => g.name.toLowerCase() === nomeGrupo.toLowerCase());
        if (!grupoSelecionado) {
            console.log('❌ Grupo não encontrado!');
            rl.close();
            process.exit();
        }

        // Pergunta a mensagem
        rl.question('Digite a mensagem que deseja enviar: ', async (mensagem) => {
            await client.sendMessage(grupoSelecionado.id._serialized, mensagem);
            console.log(`✅ Mensagem enviada para o grupo: ${grupoSelecionado.name}`);
            rl.close();
        });
    });
});

client.initialize();
 */

const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const { google } = require('googleapis');
const cron = require('node-cron');

// Inicializa o cliente do WhatsApp usando LocalAuth
const client = new Client({
    authStrategy: new LocalAuth({
        clientId: process.env.WA_CLIENT_ID || "bot1",
        dataPath: './sessions' // pasta para armazenar sessão
    })
});

// Fila diária de produtos
let filaItens = [];
let indiceAtual = 0;

// CONFIGURAÇÕES via Variáveis de Ambiente
const SPREADSHEET_ID = process.env.SPREADSHEET_ID; // ID da planilha
const RANGE = process.env.SPREADSHEET_RANGE || 'Pagina2!A2:I';
const CHAT_ID = process.env.CHAT_ID; // ID do grupo WhatsApp

// 🔹 Lê a planilha do Google
async function lerPlanilha() {
    const auth = new google.auth.GoogleAuth({
        credentials: JSON.parse(process.env.GOOGLE_CREDENTIALS),
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
    });

    const sheets = google.sheets({ version: 'v4', auth: await auth.getClient() });
    const res = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: RANGE
    });

    return res.data.values.map(row => ({
        itemId: row[0],
        nome: row[1],
        preco: row[2],
        vendas: row[3],
        loja: row[4],
        comissaoRate: row[5],
        comissao: row[6],
        imagem: row[7],
        link: row[8]
    }));
}

// 🔹 Cria fila aleatória diária
function criarFilaDiaria(itens) {
    const copia = [...itens];
    const fila = [];
    while (copia.length > 0) {
        const idx = Math.floor(Math.random() * copia.length);
        fila.push(copia[idx]);
        copia.splice(idx, 1);
    }
    return fila;
}

// 🔹 Envia a próxima promoção da fila
async function enviarPromocaoAleatoria() {
    if (!filaItens || filaItens.length === 0) return console.log('⚠️ Nenhum produto na fila.');

    const produto = filaItens[indiceAtual];

    const mensagem = 
`🎯 *ACHEI NA PROMOÇÃO!* 🎯

🔥 *Produto:* ${produto.nome}
💲 *Preço:* ${produto.preco}
🏪 *Loja:* ${produto.loja}

➡️ *Link para comprar:* ${produto.link}

👆🏻 Clique no link acima para garantir o seu!
⚡ Corra antes que acabe!`;

    try {
        if (produto.imagem && produto.imagem.startsWith('http')) {
            const media = await MessageMedia.fromUrl(produto.imagem, { unsafeMime: true });
            await client.sendMessage(CHAT_ID, media, { caption: mensagem });
        } else {
            await client.sendMessage(CHAT_ID, mensagem);
        }
        console.log(`✅ Enviado: ${produto.nome}`);
    } catch (err) {
        console.error(`❌ Erro ao enviar ${produto.nome}:`, err);
    }

    // Atualiza índice
    indiceAtual++;
    if (indiceAtual >= filaItens.length) {
        console.log('🔄 Fila finalizada, reiniciando...');
        filaItens = criarFilaDiaria(filaItens); // embaralha novamente
        indiceAtual = 0;
    }
}

// 🔹 Inicializa o bot
/* client.on('qr', qr => {
    const qrcode = require('qrcode-terminal');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('🤖 Bot conectado e pronto!');

    // Carrega produtos e cria fila diária
    const produtos = await lerPlanilha();
    filaItens = criarFilaDiaria(produtos);
    indiceAtual = 0;

    // ⏰ Agendamento
    cron.schedule('*1 * * * *', () => {
        console.log('⏰ Mandando uma promoção aleatória...');
        enviarPromocaoAleatoria();
    });

    console.log('📅 Agendamento configurado: a cada 1 minuto.');
});

client.initialize(); */

client.on('ready', async () => {
    console.log('🤖 Bot conectado e pronto!');

    // Inicializa fila diária
    const produtos = await lerPlanilha();
    filaItens = criarFilaDiaria(produtos);
    indiceAtual = 0;

    // ⏰ Pico: 10h-11h, 14h-15h, a cada 5 min
    cron.schedule('*/5 8-10,12-14 * * *', () => {
        console.log('⏰ Mandando promoção (pico 5min)...');
        enviarPromocaoAleatoria();
    });

    // Horário normal 8h-18h exceto pico, a cada 15 min
    cron.schedule('*/15 8-18 * * *', () => {
        const now = new Date();
        const hour = now.getHours();
        if (!((hour >= 10 && hour <= 11) || (hour >= 14 && hour <= 15))) {
            console.log('⏰ Mandando promoção (normal 15min)...');
            enviarPromocaoAleatoria();
        }
    });

    // Pós-expediente 18:30-21:00, a cada 10 min
    // De 18:30 até 18:59
    cron.schedule('*/10 18-21  * *', () => {
        console.log('⏰ Mandando promoção (18:30-21:00 10min)...');
        enviarPromocaoAleatoria();
    });
    console.log('📅 Agendamentos configurados conforme horário de pico e intervalo.');
});

