// Papéis das contas. O papel fica gravado na base de dados e é sempre confirmado no servidor.
// ADMIN_EMAILS (variável de ambiente, separada por vírgulas) promove essas contas a administrador ao entrarem.
export const listaAdmins = texto => new Set(String(texto || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean));
export const papelDe = (u, admins) => (admins.has(String(u.email).toLowerCase()) ? 'admin' : u.role || 'jogador');
export const eAdmin = u => !!u && u.role === 'admin';
