// Teste manual da API ao vivo (dev local, loopback 127.0.0.1:4181).
// GENESIS G02: NENHUMA credencial em claro neste arquivo. As credenciais vêm de
// variáveis de ambiente e nunca são impressas (nem o token — só a existência dele).
// Uso:
//   BGO_TEST_OWNER_EMAIL=owner@bgo.local BGO_TEST_OWNER_PASSWORD='<senha>' node scripts/test-live-api.mjs
// A senha deve ser a definida em BGO_ADMIN_PASSWORD (PrismaStore) ou
// BGO_SEED_OWNER_PASSWORD (modo memória). Sem as variáveis, o script falha
// imediatamente sem tentar login.

const email = process.env.BGO_TEST_OWNER_EMAIL;
const password = process.env.BGO_TEST_OWNER_PASSWORD;
if (!email || !password) {
  console.error(
    "BGO_TEST_OWNER_EMAIL e BGO_TEST_OWNER_PASSWORD são obrigatórias " +
      "(nenhuma credencial padrão; ver .env.example).",
  );
  process.exit(2);
}

async function test() {
  const loginRes = await fetch("http://127.0.0.1:4181/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const loginData = await loginRes.json();
  const token = loginData.token;
  console.log("Logged in as:", loginData.user?.email, "token:", Boolean(token));

  // Teste de conexão Ollama
  const testRes = await fetch("http://127.0.0.1:4181/api/ai/providers/ollama/test", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const testData = await testRes.json();
  console.log("Teste Provedor Ollama:", JSON.stringify(testData, null, 2));

  // Teste Meridian Diagnose com Ollama Real
  const diagRes = await fetch("http://127.0.0.1:4181/api/ai/meridian-diagnose", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      lead: {
        name: "Transportes Rodoviários Brasil S.A.",
        company: "Transportes Rodoviários Brasil",
        interest: "Esteira comercial e qualificação automática de frota",
        synthetic: true,
      },
      preferredProvider: "ollama",
      forceReal: true,
    }),
  });
  const diagData = await diagRes.json();
  console.log("Diagnóstico Meridian Real via API:", JSON.stringify(diagData, null, 2));
}

test().catch(console.error);
