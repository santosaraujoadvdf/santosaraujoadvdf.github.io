// Configuração do sistema.
// Enquanto supabaseUrl estiver vazio, o app abre em MODO DEMONSTRAÇÃO
// (dados fictícios, salvos só no navegador).
// Depois de criar o projeto no Supabase, cole aqui a "Project URL" e a
// "anon public key" (Project Settings › API). A chave anon é pública por
// natureza: quem protege os dados são o login e as regras de acesso do banco.
export const CONFIG = {
  supabaseUrl: 'https://ihwhaexstwzqheurzjvi.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imlod2hhZXhzdHd6cWhldXJ6anZpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzYxNTksImV4cCI6MjExMjg1MjE1OX0.-OAephxlhWEDJL-ez6rylYYtS50wTX2IML2_kf6kBnU',
  // Painel mensal criptografado (o atual). Abre em outra aba.
  painelUrl: 'https://santosaraujoadvdf.github.io/',
  escritorio: 'Santos & Araujo Advocacia',
};
