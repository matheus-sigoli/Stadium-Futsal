// Configuração do site. Tudo aqui é público (vai para o navegador):
// NUNCA coloque a service_role key do Supabase nem senhas neste arquivo.

export const CONFIG = {
  // Contatos do clube. Deixe vazio o que não existir; o site esconde o link.
  instagram: '',            // ex.: 'stadiumfutsal' (sem @)
  whatsapp: '',             // ex.: '5511912345678' (DDI + DDD + número, só dígitos)
  email: '',                // ex.: 'contato@stadiumfutsal.com.br'

  // Temporada da próxima peneira: define os anos de nascimento aceitos.
  temporadaPeneira: 2027,

  // Supabase: recebe as inscrições da peneira (ver supabase/peneira.sql).
  // A "anon key" é pública por desenho; a segurança vem das políticas RLS.
  supabaseUrl: '',          // ex.: 'https://abcdefgh.supabase.co'
  supabaseAnonKey: '',
};
