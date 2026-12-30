// Papéis das contas. O papel fica gravado na base de dados e é sempre confirmado no servidor.
// ADMIN_EMAILS (variável de ambiente, separada por vírgulas) promove essas contas a administrador ao entrarem.
// Cada entrada é um email ou o SHA-256 (em hexadecimal) de um email. O dono do jogo está sempre incluído
// só pelo hash, para o email não ficar no código.
import crypto from 'node:crypto';
const DONO = '0dfcae5f57d731dd4f93bcf9afd986f32e35fd35b5b9313a519a837b19e82620';
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
export const listaAdmins = texto => new Set([DONO, ...String(texto || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean)]);
export const papelDe = (u, admins) => { const e = String(u.email).toLowerCase(); return admins.has(e) || admins.has(sha(e)) ? 'admin' : u.role || 'jogador'; };
export const eAdmin = u => !!u && u.role === 'admin';
// quem tem o menu dos bots: os administradores que não o desligaram (semMod) e as contas a quem eles ligaram o Mod (a key é outra coisa, e também é precisa)
export const temMod = u => eAdmin(u) ? !u.semMod : !!(u && u.mod);
